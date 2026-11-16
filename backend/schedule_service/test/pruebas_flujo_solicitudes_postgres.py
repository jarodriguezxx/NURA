"""Solicitud real, modalidad, aceptación y vencimiento con bases aisladas."""
import asyncio
from datetime import datetime, timedelta, timezone

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.citas import reloj_aceptacion, reloj_solicitud
from app.horarios import instante_actual
from app.solicitudes_expiracion import ejecutar_pasada


def verificar_flujo(test, client, config, headers, test_app):
    ahora = datetime(2036, 3, 1, tzinfo=timezone.utc)
    claves = (reloj_aceptacion, reloj_solicitud, instante_actual)
    previas = {clave: test_app.dependency_overrides.get(clave) for clave in claves}
    test_app.dependency_overrides[reloj_aceptacion] = lambda: lambda: ahora
    test_app.dependency_overrides[reloj_solicitud] = lambda: lambda: ahora
    test_app.dependency_overrides[instante_actual] = lambda: ahora
    try:
        profesional = headers(7, "Nutrióloga")
        paciente = headers(8, "Paciente")
        franjas = {"tipo": "fecha", "fecha": "2036-03-10", "zona_horaria": "UTC",
                   "franjas": [{"hora_inicio": "09:00", "hora_fin": "12:00", "duracion_minutos": 60}]}
        creada = client.post("/api/agenda/franjas", headers=profesional, json=franjas)
        test.assertEqual(creada.status_code, 200, creada.text)
        test.assertEqual(creada.json()["guardadas"], 1)
        params = {"id_especialista": 31, "fecha_inicio": "2036-03-10",
                  "fecha_fin": "2036-03-10", "zona_horaria": "UTC"}
        horarios = client.get("/api/agenda/horarios", headers=paciente, params=params).json()["horarios"]
        test.assertEqual(len(horarios), 3)
        test.assertTrue(all(h["modalidades"] == ["presencial", "virtual"] for h in horarios))
        test.assertTrue(all(h["ubicacion"] == "Consultorio Norte" for h in horarios))

        def solicitar(hora, modalidad):
            return client.post("/api/agenda/citas", headers=paciente, json={
                "id_especialista": 31, "inicio_utc": f"2036-03-10T{hora}:00:00Z",
                "modalidad": modalidad, "zona_horaria": "UTC"})

        presencial = solicitar("09", "presencial")
        virtual = solicitar("10", "virtual")
        vencida = solicitar("11", "virtual")
        for respuesta in (presencial, virtual, vencida):
            test.assertEqual(respuesta.status_code, 201, respuesta.text)
            test.assertEqual(respuesta.json()["estado"], "pendiente")
            test.assertEqual(datetime.fromisoformat(respuesta.json()["solicitud_vence"]), ahora + timedelta(hours=2))
        test.assertEqual(presencial.json()["direccion"], "Calle Salud 12")
        test.assertIsNone(virtual.json()["direccion"])
        test.assertEqual(client.get("/api/agenda/horarios", headers=paciente, params=params).json()["horarios"], [])
        test.assertEqual(solicitar("09", "virtual").status_code, 409)
        for respuesta, estado in ((presencial, "confirmada"), (virtual, "preparando")):
            aceptada = client.post(f"/api/agenda/citas/{respuesta.json()['id_cita']}/aceptar", headers=profesional)
            test.assertEqual(aceptada.status_code, 200, aceptada.text)
            test.assertEqual(aceptada.json()["estado"], estado)

        async def expirar():
            engine = create_async_engine(URL.create(
                "postgresql+asyncpg", username=config["user"], password=config["password"],
                host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
            try:
                return await ejecutar_pasada(async_sessionmaker(bind=engine, expire_on_commit=False),
                                             ahora=ahora + timedelta(hours=2))
            finally:
                await engine.dispose()

        test.assertIn(vencida.json()["id_cita"], asyncio.run(expirar()))
        test_app.dependency_overrides[instante_actual] = lambda: ahora + timedelta(hours=2)
        horarios = client.get("/api/agenda/horarios", headers=paciente, params=params).json()["horarios"]
        test.assertEqual([datetime.fromisoformat(h["inicio_utc"]).hour for h in horarios], [11])
        test.assertEqual(client.post(f"/api/agenda/citas/{vencida.json()['id_cita']}/aceptar",
                                    headers=profesional).status_code, 409)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estado = conn.execute("SELECT estado, operacion_meet, enlace_virtual FROM public.cita WHERE id_cita=%s",
                                  (virtual.json()["id_cita"],)).fetchone()
            test.assertEqual(estado[0], "preparando")
            test.assertIsNotNone(estado[1])
            test.assertIsNone(estado[2])
            conn.execute("""
                INSERT INTO public.franja_disponibilidad
                    (id_especialista,fecha,hora_inicio,hora_fin,zona_horaria,inicio_utc,fin_utc,duracion_minutos)
                VALUES (31,'2036-03-12','09:00','10:00','UTC','2036-03-12T09:00Z','2036-03-12T10:00Z',60)
            """)
        legacy = {**params, "fecha_inicio": "2036-03-12", "fecha_fin": "2036-03-12"}
        test.assertEqual(client.get("/api/agenda/horarios", headers=paciente, params=legacy).json()["horarios"], [])
        test.assertEqual(client.post("/api/agenda/citas", headers=paciente, json={
            "id_especialista": 31, "inicio_utc": "2036-03-12T09:00:00Z",
            "modalidad": "virtual", "zona_horaria": "UTC"}).status_code, 409)

        sin_consultorio = {**franjas, "fecha": "2036-03-11",
                           "franjas": [{"hora_inicio": "09:00", "hora_fin": "10:00"}]}
        test.assertEqual(client.post("/api/agenda/franjas", headers=headers(9, "Psicóloga"),
                                     json=sin_consultorio).json()["guardadas"], 1)
        params_32 = {**params, "id_especialista": 32, "fecha_inicio": "2036-03-11", "fecha_fin": "2036-03-11"}
        horario_32 = client.get("/api/agenda/horarios", headers=paciente, params=params_32).json()["horarios"]
        test.assertEqual(horario_32[0]["modalidades"], ["virtual"])
        solicitud_32 = {"id_especialista": 32, "inicio_utc": "2036-03-11T09:00:00Z", "zona_horaria": "UTC"}
        test.assertEqual(client.post("/api/agenda/citas", headers=paciente,
                                     json={**solicitud_32, "modalidad": "presencial"}).status_code, 409)
        test.assertEqual(client.post("/api/agenda/citas", headers=paciente,
                                     json={**solicitud_32, "modalidad": "virtual"}).status_code, 201)
    finally:
        for clave, valor in previas.items():
            if valor is None:
                test_app.dependency_overrides.pop(clave, None)
            else:
                test_app.dependency_overrides[clave] = valor
