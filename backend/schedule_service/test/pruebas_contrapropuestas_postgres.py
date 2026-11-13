"""Rechazo y contrapropuestas, autorización y carreras con PostgreSQL aislado."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.citas import reloj_aceptacion, reloj_solicitud
from app.contrapropuestas import reloj_contrapropuestas
from app.horarios import instante_actual
from app.solicitudes_expiracion import ejecutar_pasada


def verificar_contrapropuestas(test, client, config, headers, test_app):
    ahora = datetime(2039, 3, 1, tzinfo=timezone.utc)
    clocks = (reloj_aceptacion, reloj_solicitud, reloj_contrapropuestas, instante_actual)
    previos = {clock: test_app.dependency_overrides.get(clock) for clock in clocks}
    for clock in clocks[:-1]:
        test_app.dependency_overrides[clock] = lambda: lambda: ahora
    test_app.dependency_overrides[instante_actual] = lambda: ahora
    paciente, otra = headers(8, "Paciente"), headers(10, "Paciente")
    profesional, ajena = headers(7, "Nutrióloga"), headers(9, "Psicóloga")
    try:
        franja = {"tipo": "fecha", "fecha": "2039-03-05", "zona_horaria": "UTC",
                  "franjas": [{"hora_inicio": "09:00", "hora_fin": "12:00", "duracion_minutos": 60}]}
        test.assertEqual(client.post("/api/agenda/franjas", headers=profesional, json=franja).json()["guardadas"], 1)

        def solicitar(hora, modalidad):
            r = client.post("/api/agenda/citas", headers=paciente, json={
                "id_especialista": 31, "inicio_utc": f"2039-03-05T{hora}:00:00Z",
                "modalidad": modalidad, "zona_horaria": "UTC"})
            test.assertEqual(r.status_code, 201, r.text)
            return r.json()["id_cita"]

        def rechazar(cita, tipo, inicio, auth=profesional, motivo="Horario no conveniente"):
            return client.post(f"/api/agenda/citas/{cita}/rechazar", headers=auth,
                               json={"tipo": tipo, "inicio_utc": inicio, "motivo": motivo})

        original = solicitar("09", "presencial")
        params = {"fecha_inicio": "2039-03-05", "fecha_fin": "2039-03-05", "zona_horaria": "UTC"}
        ruta_horarios = f"/api/agenda/citas/{original}/horarios-propuesta"
        test.assertEqual(client.get(ruta_horarios, params=params).status_code, 401)
        test.assertEqual(client.get(ruta_horarios, params=params, headers=otra).status_code, 403)
        test.assertEqual(client.get(ruta_horarios, params=params, headers=ajena).status_code, 404)
        horarios = client.get(ruta_horarios, params=params, headers=profesional)
        test.assertEqual(horarios.status_code, 200, horarios.text)
        test.assertEqual([datetime.fromisoformat(h["inicio_utc"]).hour for h in horarios.json()["horarios"]],
                         [9, 10, 11])
        test.assertNotIn("id_paciente", horarios.text)
        test.assertEqual(rechazar(original, "bloque", "2039-03-05T10:00:00Z", auth=otra).status_code, 403)
        test.assertEqual(rechazar(original, "bloque", "2039-03-05T10:00:00Z", auth=ajena).status_code, 404)
        test.assertEqual(rechazar(original, "bloque", "2039-03-05T10:00:00Z", motivo="  ").status_code, 422)
        respuesta = rechazar(original, "bloque", "2039-03-05T10:00:00Z")
        test.assertEqual(respuesta.status_code, 201, respuesta.text)
        propuesta = respuesta.json()["id_cita_propuesta"]
        test.assertEqual(datetime.fromisoformat(respuesta.json()["solicitud_vence"]), ahora + timedelta(hours=2))
        test.assertEqual(client.post(f"/api/agenda/citas/{propuesta}/aceptar", headers=profesional).status_code, 409)
        test.assertEqual(client.post(f"/api/agenda/contrapropuestas/{propuesta}/aceptar", headers=otra).status_code, 404)
        listado = client.get("/api/agenda/contrapropuestas", headers=paciente)
        test.assertEqual(listado.status_code, 200, listado.text)
        test.assertEqual(listado.json()["contrapropuestas"][0]["motivo"], "Horario no conveniente")
        test.assertEqual(client.get("/api/agenda/contrapropuestas", headers=otra).json()["contrapropuestas"], [])
        test.assertEqual(client.get("/api/agenda/contrapropuestas", headers=ajena).json()["contrapropuestas"], [])
        decision = client.post(f"/api/agenda/contrapropuestas/{propuesta}/aceptar", headers=paciente)
        test.assertEqual(decision.status_code, 200, decision.text)
        test.assertEqual(decision.json()["estado"], "confirmada")

        # Una contrapropuesta manual usa la duración original; rechazarla libera el horario.
        original_virtual = solicitar("11", "virtual")
        manual = rechazar(original_virtual, "manual", "2039-03-06T13:00:00Z")
        test.assertEqual(manual.status_code, 201, manual.text)
        manual_id = manual.json()["id_cita_propuesta"]
        franja_manual = {"tipo": "fecha", "fecha": "2039-03-06", "zona_horaria": "UTC",
                         "franjas": [{"hora_inicio": "13:00", "hora_fin": "14:00", "duracion_minutos": 60}]}
        bloqueada = client.post("/api/agenda/franjas", headers=profesional, json=franja_manual)
        test.assertEqual(bloqueada.json()["resultados"][0]["error"], "contrapropuesta_manual_ocupada")
        test.assertEqual(client.post("/api/agenda/excepciones", headers=profesional,
                                     json={"fecha": "2039-03-06", "disponible": False}).status_code, 409)
        test.assertEqual(client.post(f"/api/agenda/contrapropuestas/{manual_id}/rechazar",
                                     headers=paciente).json()["estado"], "cancelada")
        test.assertEqual(client.post("/api/agenda/franjas", headers=profesional,
                                     json=franja_manual).json()["guardadas"], 1)

        # Conflictos no deben cancelar la solicitud original.
        otra_original = solicitar("09", "virtual")
        horarios = client.get(f"/api/agenda/citas/{otra_original}/horarios-propuesta", params=params,
                              headers=profesional).json()["horarios"]
        test.assertEqual([datetime.fromisoformat(h["inicio_utc"]).hour for h in horarios], [9, 11])
        test.assertEqual(rechazar(otra_original, "bloque", "2039-03-05T10:00:00Z").status_code, 409)
        test.assertEqual(rechazar(otra_original, "manual", "2039-03-05T11:00:00Z").status_code, 409)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s",
                                          (otra_original,)).fetchone()[0], "pendiente")

        barrier = Barrier(2)

        def competir():
            barrier.wait(timeout=10)
            return rechazar(otra_original, "manual", "2039-03-06T15:00:00Z")

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(competir) for _ in range(2)]
            respuestas = [future.result(timeout=30) for future in futures]
        test.assertEqual(sorted(r.status_code for r in respuestas), [201, 409])
        expira_id = next(r.json()["id_cita_propuesta"] for r in respuestas if r.status_code == 201)

        original_virtual_2 = solicitar("11", "virtual")
        segunda = rechazar(original_virtual_2, "bloque", "2039-03-05T09:00:00Z")
        test.assertEqual(segunda.status_code, 201, segunda.text)
        virtual_id = segunda.json()["id_cita_propuesta"]
        test.assertEqual(client.post(f"/api/agenda/contrapropuestas/{virtual_id}/aceptar",
                                     headers=paciente).json()["estado"], "preparando")
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estado = conn.execute("SELECT estado,operacion_meet,enlace_virtual FROM public.cita WHERE id_cita=%s",
                                  (virtual_id,)).fetchone()
            test.assertEqual(estado[0], "preparando")
            test.assertIsNotNone(estado[1])
            test.assertIsNone(estado[2])

        test_app.dependency_overrides[reloj_contrapropuestas] = lambda: lambda: ahora + timedelta(hours=2)
        test.assertEqual(client.post(f"/api/agenda/contrapropuestas/{expira_id}/aceptar", headers=paciente).status_code, 409)

        async def expirar():
            engine = create_async_engine(URL.create(
                "postgresql+asyncpg", username=config["user"], password=config["password"],
                host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
            try:
                return await ejecutar_pasada(async_sessionmaker(bind=engine, expire_on_commit=False),
                                             ahora=ahora + timedelta(hours=2))
            finally:
                await engine.dispose()

        test.assertIn(expira_id, asyncio.run(expirar()))
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s",
                                          (expira_id,)).fetchone()[0], "cancelada")
    finally:
        for clock, previous in previos.items():
            if previous is None:
                test_app.dependency_overrides.pop(clock, None)
            else:
                test_app.dependency_overrides[clock] = previous
