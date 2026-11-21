"""Flujos y carreras de reagenda presencial en PostgreSQL aislado."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier
from zoneinfo import ZoneInfo

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.citas import reloj_cancelacion
from app.reagendas import reloj_reagenda
from app.solicitudes_expiracion import ejecutar_pasada


def verificar_reagendas(test, client, config, headers, test_app):
    inicio = datetime(2045, 1, 2, 9, tzinfo=timezone.utc)
    clock = [inicio - timedelta(hours=6)]
    previos = {key: test_app.dependency_overrides.get(key) for key in (reloj_reagenda, reloj_cancelacion)}
    test_app.dependency_overrides[reloj_reagenda] = lambda: lambda: clock[0]
    test_app.dependency_overrides[reloj_cancelacion] = lambda: lambda: clock[0]
    paciente, otra = headers(8, "Paciente"), headers(10, "Paciente")
    profesional, ajena = headers(7, "Nutrióloga"), headers(9, "Psicóloga")
    ids = []
    try:
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            for hora in range(10):
                inicio_cita = inicio + timedelta(hours=hora)
                ids.append(conn.execute("""
                    INSERT INTO public.cita
                        (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,ubicacion,direccion)
                    VALUES (83,31,%s,%s,'presencial','confirmada','Consultorio','Calle') RETURNING id_cita
                """, (inicio_cita, inicio_cita + timedelta(minutes=30))).fetchone()[0])
            virtual = conn.execute("""
                INSERT INTO public.cita
                    (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,enlace_virtual)
                VALUES (83,31,%s,%s,'virtual','confirmada','https://meet.google.com/abc-defg-hij') RETURNING id_cita
            """, (inicio + timedelta(hours=11), inicio + timedelta(hours=11, minutes=30))).fetchone()[0]
        franja = {"tipo": "fecha", "fecha": "2045-01-03", "zona_horaria": "UTC",
                  "franjas": [{"hora_inicio": "09:00", "hora_fin": "17:00", "duracion_minutos": 60}]}
        respuesta = client.post("/api/agenda/franjas", headers=profesional, json=franja)
        test.assertEqual(respuesta.status_code, 200, respuesta.text)
        test.assertEqual(respuesta.json()["guardadas"], 1)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            conn.execute("UPDATE public.cita SET id_franja=(SELECT id_franja FROM public.franja_disponibilidad "
                         "WHERE id_especialista=31 AND fecha='2045-01-03' AND hora_inicio='09:00') WHERE id_cita=%s",
                         (ids[3],))

        def solicitar(cita, hora, auth, tipo="bloque"):
            return client.post(f"/api/agenda/citas/{cita}/reagendas", headers=auth,
                               json={"inicio_utc": f"2045-01-03T{hora}:00:00Z",
                                     **({"tipo": tipo} if tipo != "bloque" else {})})

        params = {"fecha_inicio": "2045-01-03", "fecha_fin": "2045-01-03", "zona_horaria": "UTC"}
        ruta_horarios = f"/api/agenda/citas/{ids[0]}/horarios-reagenda"
        test.assertEqual(client.get(ruta_horarios, params=params).status_code, 401)
        test.assertEqual(client.get(ruta_horarios, headers=otra, params=params).status_code, 404)
        test.assertEqual(client.get(ruta_horarios, headers=ajena, params=params).status_code, 404)
        horarios = client.get(ruta_horarios, headers=profesional, params=params)
        test.assertEqual(horarios.status_code, 200, horarios.text)
        test.assertEqual(len(horarios.json()["horarios"]), 8)
        test.assertNotIn("id_paciente", horarios.text)
        test.assertEqual(solicitar(ids[3], "09", paciente, tipo="manual").status_code, 403)
        test.assertEqual(solicitar(virtual, "09", paciente).status_code, 409)
        test.assertEqual(solicitar(ids[0], "09", otra).status_code, 404)
        test.assertEqual(solicitar(ids[3], "09", profesional, tipo="manual").status_code, 409)
        manual = client.post(f"/api/agenda/citas/{ids[3]}/reagendas", headers=profesional,
                             json={"tipo": "manual", "inicio_utc": "2045-01-04T09:00:00Z"})
        test.assertEqual(manual.status_code, 201, manual.text)
        manual_hold = manual.json()["id_cita_propuesta"]
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            propuesta = conn.execute("SELECT id_franja,fecha_inicio,fecha_fin,modalidad FROM public.cita WHERE id_cita=%s",
                                     (manual_hold,)).fetchone()
            test.assertEqual(propuesta, (None, datetime(2045, 1, 4, 9, tzinfo=timezone.utc),
                                          datetime(2045, 1, 4, 9, 30, tzinfo=timezone.utc), "presencial"))
        decision_manual = client.post(f"/api/agenda/reagendas/{manual.json()['id_reagenda']}/rechazar",
                                      headers=paciente)
        test.assertEqual(decision_manual.json()["estado"], "rechazada")

        # El límite de 6 h para paciente es inclusivo.
        clock[0] = inicio - timedelta(hours=6) + timedelta(microseconds=1)
        test.assertEqual(solicitar(ids[0], "09", paciente).status_code, 409)
        clock[0] = inicio - timedelta(hours=6)
        primera = solicitar(ids[0], "09", paciente)
        test.assertEqual(primera.status_code, 201, primera.text)
        re1, hold1 = primera.json()["id_reagenda"], primera.json()["id_cita_propuesta"]
        test.assertEqual(solicitar(ids[0], "10", paciente).status_code, 409)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            with test.assertRaises(psycopg.errors.UniqueViolation), conn.transaction():
                conn.execute("""
                    INSERT INTO public.reagenda_cita (id_cita_original,id_cita_propuesta,solicitante,creada_en)
                    VALUES (%s,%s,'paciente',%s)
                """, (ids[0], ids[8], clock[0]))
        test.assertEqual(client.post(f"/api/agenda/citas/{hold1}/aceptar", headers=profesional).status_code, 409)
        test.assertEqual(client.post(f"/api/agenda/citas/{hold1}/rechazar", headers=profesional,
                                     json={"tipo": "bloque", "inicio_utc": "2045-01-03T10:00:00Z",
                                           "motivo": "Prueba"}).status_code, 409)
        test.assertEqual(client.post(f"/api/agenda/reagendas/{re1}/aceptar", headers=paciente).status_code, 403)
        test.assertEqual(client.post(f"/api/agenda/reagendas/{re1}/aceptar", headers=ajena).status_code, 404)
        test.assertEqual(client.get("/api/agenda/reagendas", headers=otra).json()["reagendas"], [])
        test.assertEqual(client.post(f"/api/agenda/reagendas/{re1}/aceptar", headers=profesional).json()["estado"], "aceptada")
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estados = dict(conn.execute("SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)",
                                       ([ids[0], hold1],)).fetchall())
            test.assertEqual(estados, {ids[0]: "cancelada", hold1: "confirmada"})

        # La especialista puede pedir con 3 h; solo el paciente decide.
        clock[0] = inicio + timedelta(hours=1) - timedelta(hours=3) + timedelta(microseconds=1)
        test.assertEqual(solicitar(ids[1], "10", profesional).status_code, 409)
        clock[0] -= timedelta(microseconds=1)
        segunda = solicitar(ids[1], "10", profesional)
        test.assertEqual(segunda.status_code, 201, segunda.text)
        re2, hold2 = segunda.json()["id_reagenda"], segunda.json()["id_cita_propuesta"]
        test.assertEqual(client.post(f"/api/agenda/reagendas/{re2}/rechazar", headers=profesional).status_code, 403)
        test.assertEqual(client.post(f"/api/agenda/reagendas/{re2}/rechazar", headers=paciente).json()["estado"], "rechazada")
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estados = dict(conn.execute("SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)",
                                       ([ids[1], hold2],)).fetchall())
            test.assertEqual(estados, {ids[1]: "confirmada", hold2: "cancelada"})
        repetida = solicitar(ids[1], "10", profesional)
        test.assertEqual(repetida.status_code, 201, repetida.text)
        test.assertEqual(client.post(f"/api/agenda/reagendas/{repetida.json()['id_reagenda']}/rechazar",
                                     headers=paciente).status_code, 200)

        # El vencimiento libera solo la alternativa.
        clock[0] = inicio - timedelta(hours=7)
        vencible = solicitar(ids[2], "11", paciente)
        test.assertEqual(vencible.status_code, 201, vencible.text)
        re3, hold3 = vencible.json()["id_reagenda"], vencible.json()["id_cita_propuesta"]

        async def expirar():
            engine = create_async_engine(URL.create(
                "postgresql+asyncpg", username=config["user"], password=config["password"],
                host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
            try:
                return await ejecutar_pasada(async_sessionmaker(bind=engine, expire_on_commit=False),
                                             ahora=clock[0] + timedelta(hours=2))
            finally:
                await engine.dispose()

        test.assertIn(hold3, asyncio.run(expirar()))
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s", (re3,)).fetchone()[0], "vencida")
            test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s", (ids[2],)).fetchone()[0], "confirmada")
        clock[0] += timedelta(hours=2)
        despues_del_vencimiento = solicitar(ids[2], "11", paciente)
        test.assertEqual(despues_del_vencimiento.status_code, 201, despues_del_vencimiento.text)
        test.assertEqual(client.post(f"/api/agenda/reagendas/{despues_del_vencimiento.json()['id_reagenda']}/rechazar",
                                     headers=profesional).status_code, 200)

        # Cancelar la cita original cancela la retención; cancelar la retención no cancela la original.
        cuarta = solicitar(ids[3], "12", paciente).json()
        test.assertEqual(client.post(f"/api/agenda/citas/{ids[3]}/cancelar", headers=paciente).status_code, 200)
        quinta = solicitar(ids[4], "13", paciente).json()
        test.assertEqual(client.post(f"/api/agenda/citas/{quinta['id_cita_propuesta']}/cancelar", headers=paciente).status_code, 200)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            for item in (cuarta, quinta):
                test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s",
                                              (item["id_reagenda"],)).fetchone()[0], "cancelada")
                test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s",
                                              (item["id_cita_propuesta"],)).fetchone()[0], "cancelada")
            test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s", (ids[4],)).fetchone()[0], "confirmada")

        # Un fallo al cerrar la reagenda revierte tanto la cancelación como la confirmación.
        fallo = solicitar(ids[4], "13", paciente).json()
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            conn.execute(f"""
                CREATE FUNCTION prueba_fallo_reagenda() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    IF NEW.id_reagenda={int(fallo['id_reagenda'])} AND NEW.estado='aceptada' THEN
                        RAISE EXCEPTION 'fallo sintetico';
                    END IF;
                    RETURN NEW;
                END; $$
            """)
            conn.execute("CREATE TRIGGER prueba_fallo_reagenda BEFORE UPDATE ON public.reagenda_cita "
                         "FOR EACH ROW EXECUTE FUNCTION prueba_fallo_reagenda()")
        try:
            test.assertEqual(client.post(f"/api/agenda/reagendas/{fallo['id_reagenda']}/aceptar",
                                         headers=profesional).status_code, 503)
            with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                estados = dict(conn.execute("SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)",
                                           ([ids[4], fallo["id_cita_propuesta"]],)).fetchall())
                test.assertEqual(estados, {ids[4]: "confirmada", fallo["id_cita_propuesta"]: "pendiente"})
                test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s",
                                              (fallo["id_reagenda"],)).fetchone()[0], "pendiente")
        finally:
            with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                conn.execute("DROP TRIGGER prueba_fallo_reagenda ON public.reagenda_cita")
                conn.execute("DROP FUNCTION prueba_fallo_reagenda()")
        test.assertEqual(client.post(f"/api/agenda/reagendas/{fallo['id_reagenda']}/rechazar",
                                     headers=profesional).status_code, 200)

        sexta = solicitar(ids[5], "14", paciente).json()
        barrera = Barrier(2)

        def decidir(accion):
            barrera.wait(timeout=10)
            return client.post(f"/api/agenda/reagendas/{sexta['id_reagenda']}/{accion}", headers=profesional)

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(decidir, accion) for accion in ("aceptar", "rechazar")]
            respuestas = [future.result(timeout=30) for future in futures]
        test.assertEqual(sorted(r.status_code for r in respuestas), [200, 409])
        estado = next(r.json()["estado"] for r in respuestas if r.status_code == 200)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estados = dict(conn.execute("SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)",
                                       ([ids[5], sexta["id_cita_propuesta"]],)).fetchall())
            esperado = ("cancelada", "confirmada") if estado == "aceptada" else ("confirmada", "cancelada")
            test.assertEqual((estados[ids[5]], estados[sexta["id_cita_propuesta"]]), esperado)

        # Una cancelación de la original no puede dejar confirmada también la alternativa.
        septima = solicitar(ids[6], "15", paciente).json()
        barrera_cancelar = Barrier(2)

        def aceptar_carrera():
            barrera_cancelar.wait(timeout=10)
            return client.post(f"/api/agenda/reagendas/{septima['id_reagenda']}/aceptar", headers=profesional)

        def cancelar_original():
            barrera_cancelar.wait(timeout=10)
            return client.post(f"/api/agenda/citas/{ids[6]}/cancelar", headers=paciente)

        with ThreadPoolExecutor(max_workers=2) as pool:
            aceptar_futuro, cancelar_futuro = pool.submit(aceptar_carrera), pool.submit(cancelar_original)
            aceptar_resultado, cancelar_resultado = aceptar_futuro.result(timeout=30), cancelar_futuro.result(timeout=30)
        test.assertEqual(sorted((aceptar_resultado.status_code, cancelar_resultado.status_code)), [200, 409])
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estados = dict(conn.execute("SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)",
                                       ([ids[6], septima["id_cita_propuesta"]],)).fetchall())
            test.assertEqual(estados[ids[6]], "cancelada")
            test.assertEqual(estados[septima["id_cita_propuesta"]],
                             "confirmada" if aceptar_resultado.status_code == 200 else "cancelada")

        # Dos citas no pueden retener al mismo tiempo el mismo bloque de reagenda.
        barrera_bloque = Barrier(2)

        def competir_bloque(cita):
            barrera_bloque.wait(timeout=10)
            return solicitar(cita, "16", paciente)

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(competir_bloque, cita) for cita in (ids[7], ids[8])]
            test.assertEqual(sorted(f.result(timeout=30).status_code for f in futures), [201, 409])

        # Instantes de zonas distintas comparan el límite real, no la hora de pared.
        clock[0] = (inicio + timedelta(hours=9) - timedelta(hours=6)).astimezone(ZoneInfo("America/New_York"))
        dato_con_zona = {"inicio_utc": "2045-01-03T05:00:00-05:00"}  # 10:00 UTC
        ruta = f"/api/agenda/citas/{ids[9]}/reagendas"
        clock[0] += timedelta(microseconds=1)
        test.assertEqual(client.post(ruta, headers=paciente, json=dato_con_zona).status_code, 409)
        clock[0] -= timedelta(microseconds=1)
        respuesta_zona = client.post(ruta, headers=paciente, json=dato_con_zona)
        test.assertEqual(respuesta_zona.status_code, 201, respuesta_zona.text)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            fecha = conn.execute("SELECT fecha_inicio FROM public.cita WHERE id_cita=%s",
                                 (respuesta_zona.json()["id_cita_propuesta"],)).fetchone()[0]
            test.assertEqual(fecha, datetime(2045, 1, 3, 10, tzinfo=timezone.utc))
    finally:
        for key, value in previos.items():
            if value is None:
                test_app.dependency_overrides.pop(key, None)
            else:
                test_app.dependency_overrides[key] = value
