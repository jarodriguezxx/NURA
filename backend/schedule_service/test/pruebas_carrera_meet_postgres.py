"""Carrera real de cancelación, creación y retiro Meet sin Google real."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Event
from uuid import uuid4

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.citas import reloj_cancelacion
from app.google_meet import ResultadoMeet
from app.meet_queue import ejecutar_pasada as preparar
from app.retiros_meet import ejecutar_pasada as retirar


def verificar_carrera_meet(test, client, config, headers, test_app):
    ahora = datetime(2027, 1, 1, 12, tzinfo=timezone.utc)
    inicio = ahora + timedelta(days=1)
    operacion = uuid4()
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        cita = conn.execute("""
            INSERT INTO public.cita
                (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,
                 operacion_meet,preparando_desde)
            VALUES (83,31,%s,%s,'virtual','preparando',%s,%s) RETURNING id_cita
        """, (inicio, inicio + timedelta(hours=1), operacion, ahora)).fetchone()[0]

    comienza_creacion = Event()
    liberar_creacion = Event()
    comienza_retiro = Event()

    class GoogleSimulado:
        def __init__(self):
            self.retiros = 0

        def crear(self, clave, *_args):
            test.assertEqual(clave, operacion)
            comienza_creacion.set()
            if not liberar_creacion.wait(timeout=10):
                raise RuntimeError("No se liberó la creación simulada")
            return ResultadoMeet("nura" + operacion.hex, "lista", "https://meet.google.com/abc-defg-hij")

        def consultar(self, *_args):
            raise AssertionError("No debe consultar un evento vencido")

        def eliminar_cita(self, clave, *_args):
            test.assertEqual(clave, operacion)
            comienza_retiro.set()
            self.retiros += 1
            return "retirado" if self.retiros == 1 else "ausente"

    google = GoogleSimulado()

    def ejecutar(funcion, tiempo, proveedor=google):
        async def pasada():
            engine = create_async_engine(URL.create(
                "postgresql+asyncpg", username=config["user"], password=config["password"],
                host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
            try:
                return await funcion(async_sessionmaker(bind=engine, expire_on_commit=False),
                                     proveedor, ahora=tiempo, limite=1)
            finally:
                await engine.dispose()
        return asyncio.run(pasada())

    previo = test_app.dependency_overrides.get(reloj_cancelacion)
    test_app.dependency_overrides[reloj_cancelacion] = lambda: lambda: ahora
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            futuro_creacion = pool.submit(ejecutar, preparar, ahora)
            test.assertTrue(comienza_creacion.wait(timeout=10))
            try:
                with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                    sesion = conn.execute("""
                        SELECT a.state, a.xact_start IS NULL
                        FROM pg_locks l JOIN pg_stat_activity a ON a.pid=l.pid
                        WHERE l.locktype='advisory' AND l.classid=73645 AND l.objid=%s AND l.granted
                    """, (cita,)).fetchone()
                    test.assertEqual(sesion, ("idle", True))
                cancelada = client.post(f"/api/agenda/citas/{cita}/cancelar", headers=headers(8, "Paciente"))
                test.assertEqual(cancelada.status_code, 200, cancelada.text)
                test.assertEqual(cancelada.json()["retiro_evento"], "pendiente")
                estado_url = f"/api/agenda/citas/{cita}/retiro-meet"
                test.assertEqual(client.get(estado_url).status_code, 401)
                test.assertEqual(client.get(estado_url, headers=headers(10, "Paciente")).status_code, 404)
                test.assertEqual(client.get(estado_url, headers=headers(9, "Psicóloga")).status_code, 404)
                test.assertEqual(client.get(estado_url, headers=headers(7, "Nutrióloga")).status_code, 200)
                visible = client.get(estado_url, headers=headers(8, "Paciente"))
                test.assertEqual(visible.status_code, 200, visible.text)
                test.assertNotIn("operacion_meet", visible.json())
                futuro_retiro = pool.submit(ejecutar, retirar, ahora)
                test.assertFalse(comienza_retiro.wait(timeout=0.3))
            finally:
                liberar_creacion.set()
            test.assertEqual(futuro_creacion.result(timeout=20)["confirmadas"], 0)
            test.assertEqual(futuro_retiro.result(timeout=20)["pendientes"], 1)
        test.assertTrue(comienza_retiro.is_set())
        test.assertEqual(ejecutar(retirar, ahora + timedelta(minutes=1))["pendientes"], 1)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estado = conn.execute("SELECT estado,enlace_virtual FROM public.cita WHERE id_cita=%s", (cita,)).fetchone()
            test.assertEqual(estado, ("cancelada", None))
            retiro = conn.execute("SELECT estado,requiere_verificacion,intentos,ultima_salida "
                                  "FROM public.retiro_evento_meet WHERE id_cita=%s", (cita,)).fetchone()
            test.assertEqual(retiro, ("pendiente", True, 2, "ausente"))

        # Cita ya confirmada: cancelar y encolar son atómicos, sin exponer Meet después.
        operacion_confirmada = uuid4()
        inicio_confirmado = ahora + timedelta(days=2)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            confirmada = conn.execute("""
                INSERT INTO public.cita
                    (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,
                     operacion_meet,evento_meet,enlace_virtual)
                VALUES (83,31,%s,%s,'virtual','confirmada',%s,%s,%s) RETURNING id_cita
            """, (inicio_confirmado, inicio_confirmado + timedelta(hours=1), operacion_confirmada,
                  "nura" + operacion_confirmada.hex, "https://meet.google.com/abc-defg-hij")).fetchone()[0]
        cancelada = client.post(f"/api/agenda/citas/{confirmada}/cancelar", headers=headers(8, "Paciente"))
        test.assertEqual(cancelada.status_code, 200, cancelada.text)
        test.assertEqual(cancelada.json()["retiro_evento"], "pendiente")
        test.assertEqual(client.get(f"/api/agenda/citas/{confirmada}/conferencia",
                                    headers=headers(8, "Paciente")).status_code, 409)

        class RetiroConfirmado:
            def eliminar_cita(self, clave, *_args):
                test.assertEqual(clave, operacion_confirmada)
                return "retirado"

        test.assertEqual(ejecutar(retirar, ahora, RetiroConfirmado())["pendientes"], 1)
        estado_retiro = client.get(f"/api/agenda/citas/{confirmada}/retiro-meet", headers=headers(8, "Paciente"))
        test.assertEqual(estado_retiro.status_code, 200, estado_retiro.text)
        test.assertEqual(estado_retiro.json()["estado"], "pendiente")
        test.assertEqual(estado_retiro.json()["ultima_salida"], "retirado")
        test.assertTrue(estado_retiro.json()["requiere_verificacion"])
    finally:
        if previo is None:
            test_app.dependency_overrides.pop(reloj_cancelacion, None)
        else:
            test_app.dependency_overrides[reloj_cancelacion] = previo
