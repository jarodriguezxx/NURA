"""Cancelaciones de solicitudes y carreras en PostgreSQL desechable."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier

import psycopg

from app.citas import reloj_aceptacion, reloj_cancelacion


def verificar_cancelaciones(test, client, config, headers, test_app):
    inicio = datetime(2035, 1, 1, 15, tzinfo=timezone.utc)
    ids = []
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        for hora in range(4):
            inicio_cita = inicio + timedelta(hours=hora)
            ids.append(conn.execute("""
                INSERT INTO public.cita
                    (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,ubicacion,direccion)
                VALUES (83,31,%s,%s,'presencial','confirmada','Prueba','Calle prueba')
                RETURNING id_cita
            """, (inicio_cita, inicio_cita + timedelta(minutes=30))).fetchone()[0])
        virtual = conn.execute("""
            INSERT INTO public.cita
                (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,enlace_virtual)
            VALUES (83,31,%s,%s,'virtual','confirmada','https://meet.google.com/abc-defg-hij')
            RETURNING id_cita
        """, (inicio + timedelta(hours=4), inicio + timedelta(hours=4, minutes=30))).fetchone()[0]
        pendientes = []
        for offset, modalidad in ((5, "virtual"), (6, "presencial"), (7, "virtual"), (8, "virtual")):
            inicio_cita = inicio + timedelta(hours=offset)
            pendientes.append(conn.execute("""
                INSERT INTO public.cita
                    (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,
                     ubicacion,direccion,solicitud_vence)
                VALUES (83,31,%s,%s,%s,'pendiente',%s,%s,%s) RETURNING id_cita
            """, (inicio_cita, inicio_cita + timedelta(minutes=30), modalidad,
                  "Prueba" if modalidad == "presencial" else None,
                  "Calle prueba" if modalidad == "presencial" else None,
                  inicio - timedelta(hours=1))).fetchone()[0])

    ruta = lambda cita: f"/api/agenda/citas/{cita}/cancelar"
    paciente = headers(8, "Paciente")
    especialista = headers(7, "Nutrióloga")
    test_app.dependency_overrides[reloj_cancelacion] = lambda: lambda: inicio - timedelta(hours=2)
    test_app.dependency_overrides[reloj_aceptacion] = lambda: lambda: inicio - timedelta(hours=2)
    try:
        test.assertEqual(client.post(ruta(ids[0])).status_code, 401)
        test.assertEqual(client.post(ruta(ids[0]), headers=headers(10, "Paciente")).status_code, 404)
        test.assertEqual(client.post(ruta(ids[0]), headers=headers(9, "Psicóloga")).status_code, 403)
        test.assertEqual(client.post(ruta(ids[0]), headers=paciente).status_code, 200)
        test.assertEqual(client.post(ruta(ids[0]), headers=paciente).status_code, 409)
        test.assertEqual(client.post(ruta(ids[1]), headers=especialista).status_code, 403)
        test.assertEqual(client.post(ruta(virtual), headers=paciente).status_code, 409)
        test.assertEqual(client.post(ruta(pendientes[0]), headers=headers(10, "Paciente")).status_code, 404)
        test.assertEqual(client.post(ruta(pendientes[0]), headers=paciente).status_code, 200)
        test.assertEqual(client.post(ruta(pendientes[1]), headers=especialista).status_code, 403)
        test_app.dependency_overrides[reloj_cancelacion] = lambda: lambda: inicio - timedelta(hours=1)
        test.assertEqual(client.post(ruta(pendientes[3]), headers=paciente).status_code, 409)
        test_app.dependency_overrides[reloj_cancelacion] = lambda: lambda: inicio - timedelta(hours=2)

        barrier_decision = Barrier(2)

        def aceptar():
            barrier_decision.wait(timeout=10)
            return client.post(f"/api/agenda/citas/{pendientes[2]}/aceptar", headers=especialista).status_code

        def cancelar_pendiente():
            barrier_decision.wait(timeout=10)
            return client.post(ruta(pendientes[2]), headers=paciente).status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            aceptacion = pool.submit(aceptar)
            cancelacion = pool.submit(cancelar_pendiente)
            codigo_aceptacion, codigo_cancelacion = aceptacion.result(timeout=30), cancelacion.result(timeout=30)
        test.assertEqual(codigo_cancelacion, 200)
        test.assertIn(codigo_aceptacion, (200, 409))
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            fila = conn.execute("SELECT estado, solicitud_vence, operacion_meet, enlace_virtual "
                                "FROM public.cita WHERE id_cita=%s", (pendientes[2],)).fetchone()
            test.assertEqual(fila[0], "cancelada")
            test.assertIsNone(fila[1])
            test.assertEqual(fila[2] is not None, codigo_aceptacion == 200)
            test.assertIsNone(fila[3])
            tiene_retiro = conn.execute("SELECT EXISTS (SELECT 1 FROM public.retiro_evento_meet "
                                         "WHERE id_cita=%s)", (pendientes[2],)).fetchone()[0]
            test.assertEqual(tiene_retiro, codigo_aceptacion == 200)

        test_app.dependency_overrides[reloj_cancelacion] = (
            lambda: lambda: inicio + timedelta(microseconds=1))
        test.assertEqual(client.post(ruta(ids[2]), headers=paciente).status_code, 409)
        test_app.dependency_overrides[reloj_cancelacion] = lambda: lambda: inicio - timedelta(hours=2)
        barrier = Barrier(2)

        def cancelar(auth):
            barrier.wait(timeout=10)
            return client.post(ruta(ids[3]), headers=auth).status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(cancelar, auth) for auth in (paciente, especialista)]
            test.assertEqual(sorted(f.result(timeout=30) for f in futures), [200, 403])

        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estados = conn.execute("SELECT id_cita, estado FROM public.cita WHERE id_cita = ANY(%s)",
                                   (ids + [virtual],)).fetchall()
            test.assertEqual(dict(estados), {ids[0]: "cancelada", ids[1]: "confirmada",
                                            ids[2]: "confirmada", ids[3]: "cancelada",
                                            virtual: "confirmada"})
            # La exclusión ya no impide reservar el intervalo cancelado.
            conn.execute("""
                INSERT INTO public.cita
                    (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,ubicacion,direccion)
                VALUES (93,31,%s,%s,'presencial','confirmada','Prueba','Calle prueba')
            """, (inicio, inicio + timedelta(minutes=30)))
    finally:
        test_app.dependency_overrides.pop(reloj_cancelacion, None)
        test_app.dependency_overrides.pop(reloj_aceptacion, None)
