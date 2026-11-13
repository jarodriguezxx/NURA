"""Prueba opt-in de reagenda virtual integrada con Google Calendar real.

Solo se ejecuta desde test_postgres_isolated cuando se proporciona
NURA_GOOGLE_REAL_TEST_TOKEN. Usa un PostgreSQL temporal, datos sintéticos y dos
eventos sin invitados; al terminar intenta retirar ambos eventos.
"""
import asyncio
from datetime import datetime, time, timedelta, timezone
from uuid import uuid4

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy import text

from app.google_meet import GoogleMeetClient
from app.meet_queue import ejecutar_pasada as preparar_meet
from app.citas import reloj_cancelacion
from app.reagendas import reloj_reagenda
from app.retiros_meet import ejecutar_pasada as retirar_meets


def verificar_reagenda_google_real(test, client, config, headers, test_app, token):
    ahora = datetime.now(timezone.utc)
    fecha = (ahora + timedelta(days=3)).date()
    inicio_original = datetime.combine(fecha, time(16), tzinfo=timezone.utc)
    fin_original = inicio_original + timedelta(hours=1)
    inicio_nuevo = inicio_original + timedelta(hours=2)
    fin_nuevo = inicio_nuevo + timedelta(hours=1)
    operacion_original = uuid4()
    operaciones = [operacion_original]
    id_citas = []
    id_reagendas = []
    id_franjas = []
    id_cambio = None
    dependencias_reloj = (reloj_reagenda, reloj_cancelacion)
    relojes_anteriores = {dep: test_app.dependency_overrides.get(dep) for dep in dependencias_reloj}
    for dependencia in dependencias_reloj:
        test_app.dependency_overrides[dependencia] = lambda: lambda: datetime.now(timezone.utc)
    engine = create_async_engine(URL.create(
        "postgresql+asyncpg", username=config["user"], password=config["password"],
        host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
    sesiones = async_sessionmaker(bind=engine, expire_on_commit=False)
    loop = asyncio.new_event_loop()

    def ejecutar(corutina):
        return loop.run_until_complete(corutina)

    async def pasada(worker, *, ahora=None):
        return await worker(sesiones, cliente, ahora=ahora, limite=5)

    def consulta_cita(id_cita):
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            return conn.execute("""
                SELECT estado,operacion_meet,evento_meet,enlace_virtual
                FROM public.cita WHERE id_cita=%s
            """, (id_cita,)).fetchone()

    try:
        with GoogleMeetClient.desde_token(token) as cliente:
            resultado = cliente.crear(operacion_original, inicio_original, fin_original)
            for _ in range(10):
                if resultado.estado != "pendiente":
                    break
                import time as reloj
                reloj.sleep(1)
                resultado = cliente.consultar(operacion_original, inicio_original, fin_original)
            test.assertEqual(resultado.estado, "lista", "Google no terminó de preparar el Meet original")
            test.assertTrue(resultado.enlace)

            datos_franja = {"tipo": "fecha", "fecha": fecha.isoformat(), "zona_horaria": "UTC",
                            "franjas": [
                                {"hora_inicio": "16:00", "hora_fin": "17:00", "duracion_minutos": 60,
                                 "modalidades": ["virtual"]},
                                {"hora_inicio": "18:00", "hora_fin": "20:00", "duracion_minutos": 60,
                                 "modalidades": ["virtual"]},
                            ]}
            profesional = headers(7, "Nutrióloga")
            paciente = headers(8, "Paciente")
            registrada = client.post("/api/agenda/franjas", headers=profesional, json=datos_franja)
            test.assertEqual(registrada.status_code, 200, registrada.text)
            franjas = client.get("/api/agenda/franjas", headers=profesional, params={
                "fecha_inicio": fecha.isoformat(), "fecha_fin": fecha.isoformat()})
            test.assertEqual(franjas.status_code, 200, franjas.text)
            franja_original = next(f for f in franjas.json() if f["hora_inicio"].startswith("16:00"))
            id_franjas.extend(f["id_franja"] for f in franjas.json())
            with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                id_original = conn.execute("""
                    INSERT INTO public.cita
                        (id_paciente,id_especialista,id_franja,fecha_inicio,fecha_fin,
                         modalidad,estado,operacion_meet,evento_meet,enlace_virtual)
                    VALUES (83,31,%s,%s,%s,'virtual','confirmada',%s,%s,%s)
                    RETURNING id_cita
                """, (franja_original["id_franja"], inicio_original, fin_original,
                      operacion_original, resultado.evento_id, resultado.enlace)).fetchone()[0]
            id_citas.append(id_original)

            solicitud = client.post(f"/api/agenda/citas/{id_original}/reagendas", headers=paciente,
                                    json={"inicio_utc": inicio_nuevo.isoformat()})
            test.assertEqual(solicitud.status_code, 201, solicitud.text)
            id_reagendas.append(solicitud.json()["id_reagenda"])
            id_propuesta = solicitud.json()["id_cita_propuesta"]
            id_citas.append(id_propuesta)
            aceptada = client.post(f"/api/agenda/reagendas/{solicitud.json()['id_reagenda']}/aceptar",
                                   headers=profesional)
            test.assertEqual(aceptada.status_code, 200, aceptada.text)
            test.assertEqual(aceptada.json()["estado"], "preparando")
            operacion_nueva = consulta_cita(id_propuesta)[1]
            test.assertTrue(operacion_nueva)
            operaciones.append(operacion_nueva)

            resumen = None
            for _ in range(10):
                resumen = ejecutar(pasada(preparar_meet))
                fila = consulta_cita(id_propuesta)
                if fila and fila[0] != "preparando":
                    break
                import time as reloj
                reloj.sleep(1)
            test.assertEqual(resumen["confirmadas"], 1, f"El worker no confirmó el nuevo Meet: {resumen}")
            nueva = consulta_cita(id_propuesta)
            antigua = consulta_cita(id_original)
            test.assertEqual(antigua[0], "cancelada")
            test.assertEqual(nueva[0], "confirmada")
            test.assertNotEqual(nueva[1], operacion_original)
            test.assertTrue(nueva[3])
            verificada = cliente.consultar(nueva[1], inicio_nuevo, fin_nuevo)
            test.assertEqual(verificada.estado, "lista")
            test.assertEqual(verificada.enlace, nueva[3])

            # La reagenda debe encolar el retiro del evento anterior; el worker
            # informa el DELETE verificado aunque el estado siga pendiente por
            # la política conservadora de incertidumbre.
            retiro_original = ejecutar(pasada(retirar_meets))
            test.assertEqual(retiro_original["revisados"], 1, str(retiro_original))
            test.assertEqual(retiro_original["pendientes"], 1, str(retiro_original))
            with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                fila_retiro = conn.execute("""
                    SELECT ultima_salida,estado,requiere_verificacion
                    FROM public.retiro_evento_meet WHERE id_cita=%s
                """, (id_original,)).fetchone()
            test.assertEqual(fila_retiro, ("retirado", "pendiente", True))
            test.assertEqual(cliente.eliminar_cita(operacion_original, inicio_original, fin_original), "ausente")

            cancelada = client.post(f"/api/agenda/citas/{id_propuesta}/cancelar", headers=paciente)
            test.assertEqual(cancelada.status_code, 200, cancelada.text)
            retiro_final = ejecutar(pasada(retirar_meets, ahora=datetime.now(timezone.utc) + timedelta(hours=2)))
            test.assertEqual(retiro_final["revisados"], 2, str(retiro_final))
            test.assertEqual(retiro_final["pendientes"], 2, str(retiro_final))
            test.assertEqual(cliente.eliminar_cita(nueva[1], inicio_nuevo, fin_nuevo), "ausente")

            with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                retirada_nueva = conn.execute("""
                    SELECT ultima_salida,estado,requiere_verificacion
                    FROM public.retiro_evento_meet WHERE id_cita=%s
                """, (id_propuesta,)).fetchone()
                test.assertEqual(retirada_nueva, ("retirado", "pendiente", True))
                test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s",
                                              (id_reagendas[0],)).fetchone()[0], "aceptada")
    finally:
        # Limpieza idempotente y limitada a los UUID creados por este escenario.
        try:
            with GoogleMeetClient.desde_token(token) as limpieza:
                for operacion in operaciones:
                    inicio = inicio_original if operacion == operacion_original else inicio_nuevo
                    fin = fin_original if operacion == operacion_original else fin_nuevo
                    limpieza.eliminar_cita(operacion, inicio, fin)
        finally:
            try:
                async def limpiar_bd():
                    async with sesiones() as db:
                        if id_reagendas:
                            await db.execute(text("DELETE FROM public.cambio_franja_cita WHERE id_reagenda=ANY(CAST(:ids AS bigint[]))"),
                                             {"ids": id_reagendas})
                            await db.execute(text("DELETE FROM public.reagenda_cita WHERE id_reagenda=ANY(CAST(:ids AS bigint[]))"),
                                             {"ids": id_reagendas})
                        if id_citas:
                            await db.execute(text("DELETE FROM public.retiro_evento_meet WHERE id_cita=ANY(CAST(:ids AS integer[]))"),
                                             {"ids": id_citas})
                            await db.execute(text("DELETE FROM public.cita WHERE id_cita=ANY(CAST(:ids AS integer[]))"),
                                             {"ids": id_citas})
                        if id_franjas:
                            await db.execute(text("DELETE FROM public.franja_disponibilidad WHERE id_franja=ANY(CAST(:ids AS bigint[]))"),
                                             {"ids": id_franjas})
                        await db.commit()
                ejecutar(limpiar_bd())
            finally:
                try:
                    ejecutar(engine.dispose())
                finally:
                    loop.close()
                    for dependencia, previo in relojes_anteriores.items():
                        if previo is None:
                            test_app.dependency_overrides.pop(dependencia, None)
                        else:
                            test_app.dependency_overrides[dependencia] = previo
