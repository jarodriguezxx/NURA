"""Retiro persistente y carreras en PostgreSQL aislado, con Google simulado."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier
from uuid import uuid4

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.retiros_meet import ejecutar_pasada, finalizar, reclamar


def verificar_retiros(test, config):
    ahora = datetime(2044, 1, 1, tzinfo=timezone.utc)
    operaciones = [uuid4() for _ in range(6)]
    ids = []
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        for indice, operacion in enumerate(operaciones):
            inicio = ahora + timedelta(days=1, hours=indice)
            cita = conn.execute("""
                INSERT INTO public.cita (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado)
                VALUES (83,31,%s,%s,'virtual','cancelada') RETURNING id_cita
            """, (inicio, inicio + timedelta(minutes=30))).fetchone()[0]
            ids.append(conn.execute("""
                INSERT INTO public.retiro_evento_meet
                    (id_cita,operacion_meet,fecha_inicio,fecha_fin,requiere_verificacion,proximo_intento)
                VALUES (%s,%s,%s,%s,%s,%s) RETURNING id_retiro
            """, (cita, operacion, inicio, inicio + timedelta(minutes=30),
                  indice in (2, 3), ahora if indice < 5 else ahora + timedelta(days=1))).fetchone()[0])

    class ClienteFalso:
        def eliminar_cita(self, operacion, *_args):
            indice = operaciones.index(operacion)
            if indice == 4:
                raise RuntimeError("fallo privado simulado")
            return ("retirado", "ausente", "retirado", "ausente", None, "retirado")[indice]

    def nuevo_engine():
        return create_async_engine(URL.create(
            "postgresql+asyncpg", username=config["user"], password=config["password"],
            host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))

    barrera = Barrier(2)

    def pasada():
        async def ejecutar():
            engine = nuevo_engine()
            try:
                return await ejecutar_pasada(async_sessionmaker(bind=engine, expire_on_commit=False),
                                             ClienteFalso(), ahora=ahora)
            finally:
                await engine.dispose()
        barrera.wait(timeout=10)
        return asyncio.run(ejecutar())

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(pasada) for _ in range(2)]
        resumenes = [f.result(timeout=30) for f in futures]
    # La carrera anterior de aceptación/cancelación puede haber encolado otro retiro.
    test.assertGreaterEqual(sum(r["revisados"] for r in resumenes), 5)
    test.assertEqual(sum(r["retirados"] for r in resumenes), 2)
    test.assertGreaterEqual(sum(r["pendientes"] for r in resumenes), 3)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        filas = conn.execute("SELECT id_retiro,estado,intentos,ultima_salida,lease_token "
                             "FROM public.retiro_evento_meet WHERE id_retiro=ANY(%s)", (ids,)).fetchall()
        por_id = {fila[0]: fila[1:] for fila in filas}
        test.assertEqual(por_id[ids[0]], ("retirado", 1, "retirado", None))
        test.assertEqual(por_id[ids[1]], ("retirado", 1, "ausente", None))
        test.assertEqual(por_id[ids[2]], ("pendiente", 1, "retirado", None))
        test.assertEqual(por_id[ids[3]], ("pendiente", 1, "ausente", None))
        test.assertEqual(por_id[ids[4]], ("pendiente", 1, "error", None))
        test.assertEqual(por_id[ids[5]], ("pendiente", 0, None, None))

    async def verificar_lease():
        engine = nuevo_engine()
        sesiones = async_sessionmaker(bind=engine, expire_on_commit=False)
        try:
            async with sesiones() as db:
                primero = (await reclamar(db, ahora + timedelta(days=1), limite=1))[0]
                await db.commit()
            async with sesiones() as db:
                segundo = (await reclamar(db, ahora + timedelta(days=1, seconds=46), limite=1))[0]
                await db.commit()
            test.assertEqual(primero.id_retiro, segundo.id_retiro)
            test.assertNotEqual(primero.lease_token, segundo.lease_token)
            async with sesiones() as db:
                test.assertIsNone(await finalizar(db, primero, "retirado", ahora + timedelta(days=1, seconds=46)))
                await db.commit()
        finally:
            await engine.dispose()

    asyncio.run(verificar_lease())
