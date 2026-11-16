"""Vencimiento y concurrencia de solicitudes con PostgreSQL desechable."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.solicitudes_expiracion import expirar_solicitudes


def verificar_solicitudes(test, config):
    ahora = datetime(2040, 1, 1, 12, tzinfo=timezone.utc)
    ids = []
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        for i, vence in enumerate((ahora - timedelta(microseconds=1), ahora,
                                   ahora + timedelta(microseconds=1), None)):
            inicio = ahora + timedelta(days=1, hours=i)
            ids.append(conn.execute("""
                INSERT INTO public.cita
                    (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,solicitud_vence)
                VALUES (83,31,%s,%s,'virtual','pendiente',%s) RETURNING id_cita
            """, (inicio, inicio + timedelta(minutes=30), vence)).fetchone()[0])
        conn.commit()
        with test.assertRaises(psycopg.errors.ExclusionViolation), conn.transaction():
            conn.execute("""
                INSERT INTO public.cita
                    (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,ubicacion,direccion)
                VALUES (93,31,%s,%s,'presencial','confirmada','Prueba','Calle prueba')
            """, (ahora + timedelta(days=1), ahora + timedelta(days=1, minutes=30)))

    barrier = Barrier(2)

    def expirar():
        async def ejecutar():
            engine = create_async_engine(URL.create(
                "postgresql+asyncpg", username=config["user"], password=config["password"],
                host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
            sessions = async_sessionmaker(bind=engine, expire_on_commit=False)
            try:
                async with sessions() as db:
                    resultado = await expirar_solicitudes(db, ahora)
                    await db.commit()
                    return resultado
            finally:
                await engine.dispose()
        barrier.wait(timeout=10)
        return asyncio.run(ejecutar())

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(expirar) for _ in range(2)]
        lotes = [f.result(timeout=30) for f in futures]
    procesadas = [i for lote in lotes for i in lote]
    test.assertEqual(len(procesadas), len(set(procesadas)))
    test.assertEqual(sorted(i for i in procesadas if i in ids), sorted(ids[:2]))
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        filas = conn.execute("SELECT id_cita,estado,solicitud_vence FROM public.cita "
                             "WHERE id_cita = ANY(%s)", (ids,)).fetchall()
        por_id = {fila[0]: fila[1:] for fila in filas}
        test.assertEqual(por_id[ids[0]], ("cancelada", None))
        test.assertEqual(por_id[ids[1]], ("cancelada", None))
        test.assertEqual(por_id[ids[2]], ("pendiente", ahora + timedelta(microseconds=1)))
        test.assertEqual(por_id[ids[3]], ("pendiente", None))
        # Tras vencer, el intervalo vuelve a estar disponible para la especialista.
        conn.execute("""
            INSERT INTO public.cita
                (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,ubicacion,direccion)
            VALUES (93,31,%s,%s,'presencial','confirmada','Prueba','Calle prueba')
        """, (ahora + timedelta(days=1), ahora + timedelta(days=1, minutes=30)))
