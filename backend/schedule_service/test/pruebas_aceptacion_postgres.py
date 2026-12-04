"""Aceptación propia, vencimiento y carreras sobre PostgreSQL aislado."""
import asyncio
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.citas import reloj_aceptacion
from app.solicitudes_expiracion import ejecutar_pasada


def verificar_aceptacion(test, client, config, headers, test_app):
    ahora = datetime(2042, 1, 1, 12, tzinfo=timezone.utc)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        conn.execute((Path(__file__).resolve().parents[2] / "migrations/033_schedule_modalidad_profesional.sql").read_text(encoding="utf-8"))
        def crear(hora, modalidad, vencimiento):
            inicio = ahora + timedelta(days=1, hours=hora)
            return conn.execute("""
                INSERT INTO public.cita
                    (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,
                     ubicacion,direccion,solicitud_vence)
                VALUES (83,31,%s,%s,%s,'pendiente',%s,%s,%s) RETURNING id_cita
            """, (inicio, inicio + timedelta(minutes=30), modalidad,
                  "Prueba" if modalidad == "presencial" else None,
                  "Calle prueba" if modalidad == "presencial" else None, vencimiento)).fetchone()[0]

        por_definir_virtual = crear(6, "por_definir", ahora + timedelta(hours=1))
        por_definir_presencial = crear(7, "por_definir", ahora + timedelta(hours=1))
        fisica = crear(0, "presencial", ahora + timedelta(hours=1))
        virtual = crear(1, "virtual", ahora + timedelta(hours=1))
        vencida = crear(2, "presencial", ahora)
        heredada = crear(3, "presencial", None)
        carrera = crear(4, "presencial", ahora + timedelta(hours=1))
        carrera_vencimiento = crear(5, "presencial", ahora + timedelta(hours=1))

    ruta = lambda cita: f"/api/agenda/citas/{cita}/aceptar"
    especialista = headers(7, "Nutrióloga")
    test_app.dependency_overrides[reloj_aceptacion] = lambda: lambda: ahora
    try:
        test.assertEqual(client.post(ruta(fisica)).status_code, 401)
        test.assertEqual(client.post(ruta(fisica), headers=headers(8, "Paciente")).status_code, 403)
        test.assertEqual(client.post(ruta(fisica), headers=headers(9, "Psicóloga")).status_code, 404)
        test.assertEqual(client.post(ruta(vencida), headers=especialista).status_code, 409)
        test.assertEqual(client.post(ruta(heredada), headers=especialista).status_code, 409)
        test.assertEqual(client.post(ruta(fisica), headers=especialista).json()["estado"], "confirmada")
        test.assertEqual(client.post(ruta(fisica), headers=especialista).status_code, 409)
        test.assertEqual(client.post(ruta(virtual), headers=especialista).json()["estado"], "preparando")

        test.assertEqual(client.post(ruta(por_definir_virtual),headers=especialista).status_code,422)
        virtual_elegida=client.post(ruta(por_definir_virtual),headers=especialista,json={'modalidad':'virtual'})
        test.assertEqual(virtual_elegida.status_code,200,virtual_elegida.text)
        test.assertEqual(virtual_elegida.json()['estado'],'preparando')
        with psycopg.connect(dbname="nura_schedule_test_isolated",**config) as conn:
            consultorio_previo=conn.execute('SELECT ubicacion,direccion FROM consultorio_especialista WHERE id_especialista=31').fetchone()
            if not consultorio_previo:
                conn.execute("INSERT INTO consultorio_especialista(id_especialista,ubicacion,direccion) VALUES(31,'Consultorio prueba','Direccion prueba')")
        presencial_elegida=client.post(ruta(por_definir_presencial),headers=especialista,json={'modalidad':'presencial'})
        test.assertEqual(presencial_elegida.status_code,200,presencial_elegida.text)
        test.assertEqual(presencial_elegida.json()['estado'],'confirmada')
        with psycopg.connect(dbname="nura_schedule_test_isolated",**config) as conn:
            values=conn.execute('SELECT modalidad,estado,direccion FROM cita WHERE id_cita=%s',(por_definir_presencial,)).fetchone()
            test.assertEqual(values,('presencial','confirmada',consultorio_previo[1] if consultorio_previo else 'Direccion prueba'))
            values=conn.execute('SELECT modalidad,estado,operacion_meet IS NOT NULL FROM cita WHERE id_cita=%s',(por_definir_virtual,)).fetchone()
            test.assertEqual(values,('virtual','preparando',True))

        barrier = Barrier(2)

        def aceptar():
            barrier.wait(timeout=10)
            return client.post(ruta(carrera), headers=especialista).status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(aceptar) for _ in range(2)]
            test.assertEqual(sorted(f.result(timeout=30) for f in futures), [200, 409])

        barrier = Barrier(2)

        def aceptar_contra_vencimiento():
            barrier.wait(timeout=10)
            return client.post(ruta(carrera_vencimiento), headers=especialista).status_code

        def vencer():
            async def ejecutar():
                engine = create_async_engine(URL.create(
                    "postgresql+asyncpg", username=config["user"], password=config["password"],
                    host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
                try:
                    return await ejecutar_pasada(async_sessionmaker(bind=engine, expire_on_commit=False),
                                                 ahora=ahora + timedelta(hours=1))
                finally:
                    await engine.dispose()
            barrier.wait(timeout=10)
            return asyncio.run(ejecutar())

        with ThreadPoolExecutor(max_workers=2) as pool:
            aceptada = pool.submit(aceptar_contra_vencimiento)
            vencidas = pool.submit(vencer)
            estado_respuesta = aceptada.result(timeout=30)
            ids_vencidas = vencidas.result(timeout=30)
        test.assertIn(estado_respuesta, (200, 409))
        test.assertEqual(carrera_vencimiento in ids_vencidas, estado_respuesta == 409)

        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            filas = conn.execute("""
                SELECT id_cita, estado, solicitud_vence, operacion_meet, preparando_desde, enlace_virtual
                FROM public.cita WHERE id_cita = ANY(%s)
            """, ([fisica, virtual, vencida, heredada, carrera, carrera_vencimiento],)).fetchall()
            por_id = {f[0]: f[1:] for f in filas}
            test.assertEqual(por_id[fisica], ("confirmada", None, None, None, None))
            test.assertEqual(por_id[virtual][0:2], ("preparando", None))
            test.assertIsNotNone(por_id[virtual][2])
            test.assertEqual(por_id[virtual][3], ahora)
            test.assertIsNone(por_id[virtual][4])
            test.assertEqual(por_id[vencida][0], "cancelada")
            test.assertEqual(por_id[heredada][0], "pendiente")
            test.assertEqual(por_id[carrera][0], "confirmada")
            test.assertEqual(por_id[carrera_vencimiento][0],
                             "confirmada" if estado_respuesta == 200 else "cancelada")
    finally:
        test_app.dependency_overrides.pop(reloj_aceptacion, None)
