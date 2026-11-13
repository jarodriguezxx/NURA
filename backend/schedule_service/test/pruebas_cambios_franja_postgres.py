"""Consenso, bloqueo, limpieza y carreras de cambios de franja en PostgreSQL."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.cambios_franja import reloj_cambio_franja
from app.cambios_franja_worker import ejecutar_pasada as ejecutar_cambios
from app.citas import reloj_aceptacion, reloj_cancelacion, reloj_solicitud
from app.horarios import instante_actual
from app.reagendas import reloj_reagenda
from app.solicitudes_expiracion import ejecutar_pasada as expirar_solicitudes


def verificar_cambios_franja(test, client, config, headers, test_app):
    profesional = headers(7, "Nutrióloga")
    paciente = headers(8, "Paciente")
    reloj = [datetime(2046, 1, 1, tzinfo=timezone.utc)]
    dependencias = (reloj_cambio_franja, reloj_reagenda, reloj_aceptacion,
                    reloj_cancelacion, reloj_solicitud, instante_actual)
    anteriores = {dep: test_app.dependency_overrides.get(dep) for dep in dependencias}
    for dependencia in dependencias[:-1]:
        test_app.dependency_overrides[dependencia] = lambda reloj=reloj: lambda: reloj[0]
    test_app.dependency_overrides[instante_actual] = lambda reloj=reloj: reloj[0]

    ids_franja, ids_cita, ids_cambio, ids_reagenda = [], [], [], []

    async def pasada(worker, ahora):
        engine = create_async_engine(URL.create(
            "postgresql+asyncpg", username=config["user"], password=config["password"],
            host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
        try:
            sesiones = async_sessionmaker(bind=engine, expire_on_commit=False)
            return await worker(sesiones, ahora=ahora)
        finally:
            await engine.dispose()

    def preparar(fecha, citas):
        datos = {"tipo": "fecha", "fecha": fecha.isoformat(), "zona_horaria": "UTC",
                 "franjas": [
                     {"hora_inicio": "09:00", "hora_fin": "12:00", "duracion_minutos": 60,
                      "modalidades": ["presencial"], "ubicacion": "Consultorio prueba",
                      "direccion": "Dirección sintética"},
                     {"hora_inicio": "13:00", "hora_fin": "15:00", "duracion_minutos": 60,
                      "modalidades": ["presencial"], "ubicacion": "Consultorio prueba",
                      "direccion": "Dirección sintética"},
                 ]}
        respuesta = client.post("/api/agenda/franjas", headers=profesional, json=datos)
        test.assertEqual(respuesta.status_code, 200, respuesta.text)
        test.assertEqual(respuesta.json()["guardadas"], 2)
        franjas = client.get("/api/agenda/franjas", headers=profesional,
                             params={"fecha_inicio": fecha.isoformat(), "fecha_fin": fecha.isoformat()})
        test.assertEqual(franjas.status_code, 200, franjas.text)
        por_hora = {fila["hora_inicio"][:5]: fila["id_franja"] for fila in franjas.json()}
        antigua, libre = por_hora["09:00"], por_hora["13:00"]
        ids_franja.extend((antigua, libre))
        citas_ids = []
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            for hora in citas:
                inicio = datetime.combine(fecha, datetime.strptime(hora, "%H:%M").time(), tzinfo=timezone.utc)
                cita = conn.execute("""
                    INSERT INTO public.cita
                        (id_paciente,id_especialista,id_franja,fecha_inicio,fecha_fin,modalidad,
                         estado,ubicacion,direccion)
                    VALUES (83,31,%s,%s,%s,'presencial','confirmada',
                            'Consultorio prueba','Dirección sintética') RETURNING id_cita
                """, (antigua, inicio, inicio + timedelta(hours=1))).fetchone()[0]
                citas_ids.append(cita)
            ids_cita.extend(citas_ids)
        return antigua, libre, citas_ids

    def iniciar(antigua):
        respuesta = client.post(f"/api/agenda/franjas/{antigua}/cambios", headers=profesional,
                                json={"hora_inicio": "09:30", "hora_fin": "12:30",
                                      "duracion_minutos": 60})
        return respuesta

    def solicitar(cita, hora):
        respuesta = client.post(f"/api/agenda/cambios-franja/{ids_cambio[-1]}/reagendas",
                                headers=profesional,
                                json={"id_cita": cita, "inicio_utc": hora})
        test.assertEqual(respuesta.status_code, 201, respuesta.text)
        datos = respuesta.json()
        ids_reagenda.append(datos["id_reagenda"])
        ids_cita.append(datos["id_cita_propuesta"])
        return datos

    def estado_franja(id_franja):
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            return conn.execute("""
                SELECT hora_inicio,hora_fin,duracion_minutos FROM public.franja_disponibilidad
                WHERE id_franja=%s
            """, (id_franja,)).fetchone()

    try:
        # Consenso completo: mientras está pendiente se bloquea toda la franja,
        # incluso un bloque libre; tras dos aceptaciones se aplica una sola vez.
        reloj[0] = datetime(2046, 1, 1, tzinfo=timezone.utc)
        fecha = datetime(2046, 1, 3).date()
        antigua, libre, afectadas = preparar(fecha, ("09:00", "10:00"))
        previo = estado_franja(antigua)
        creada = iniciar(antigua)
        test.assertEqual(creada.status_code, 201, creada.text)
        cambio = creada.json()["id_cambio"]
        ids_cambio.append(cambio)
        test.assertEqual(creada.json()["estado"], "pendiente")
        test.assertEqual(set(creada.json()["citas_afectadas"]), set(afectadas))

        oferta = client.get("/api/agenda/horarios", headers=paciente, params={
            "id_especialista": 31, "fecha_inicio": fecha.isoformat(),
            "fecha_fin": fecha.isoformat(), "zona_horaria": "UTC"})
        test.assertEqual(oferta.status_code, 200, oferta.text)
        test.assertEqual([hora["inicio_utc"] for hora in oferta.json()["horarios"]],
                         ["2046-01-03T13:00:00+00:00", "2046-01-03T14:00:00+00:00"])
        reserva_bloqueada = client.post("/api/agenda/citas", headers=paciente, json={
            "id_especialista": 31, "inicio_utc": "2046-01-03T11:00:00Z",
            "modalidad": "presencial", "zona_horaria": "UTC"})
        test.assertEqual(reserva_bloqueada.status_code, 409)

        primera = solicitar(afectadas[0], "2046-01-03T13:00:00Z")
        decision = client.post(f"/api/agenda/reagendas/{primera['id_reagenda']}/aceptar",
                               headers=paciente)
        test.assertEqual(decision.status_code, 200, decision.text)
        test.assertEqual(decision.json()["estado"], "aceptada")
        parcial = asyncio.run(pasada(ejecutar_cambios, reloj[0]))
        test.assertEqual(parcial["pendientes"], 1)
        test.assertEqual(estado_franja(antigua), previo)

        segunda = solicitar(afectadas[1], "2046-01-03T14:00:00Z")
        decision = client.post(f"/api/agenda/reagendas/{segunda['id_reagenda']}/aceptar",
                               headers=paciente)
        test.assertEqual(decision.status_code, 200, decision.text)
        aplicado = asyncio.run(pasada(ejecutar_cambios, reloj[0]))
        test.assertEqual(aplicado["aplicados"], 1)
        test.assertEqual(estado_franja(antigua), (datetime.strptime("09:30", "%H:%M").time(),
                                                  datetime.strptime("12:30", "%H:%M").time(), 60))
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estados = dict(conn.execute("""
                SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)
            """, ([*afectadas, primera["id_cita_propuesta"], segunda["id_cita_propuesta"]],)).fetchall())
        test.assertEqual([estados[cita] for cita in afectadas], ["cancelada", "cancelada"])
        test.assertEqual([estados[primera["id_cita_propuesta"]],
                          estados[segunda["id_cita_propuesta"]]], ["confirmada", "confirmada"])

        # Rechazo de una respuesta descarta el cambio, pero no revierte una
        # reagenda presencial que ya se aceptó.
        reloj[0] = datetime(2046, 1, 2, tzinfo=timezone.utc)
        fecha = datetime(2046, 1, 4).date()
        antigua, _, afectadas = preparar(fecha, ("09:00", "10:00"))
        previo = estado_franja(antigua)
        creada = iniciar(antigua)
        test.assertEqual(creada.status_code, 201, creada.text)
        cambio = creada.json()["id_cambio"]
        ids_cambio.append(cambio)
        primera = solicitar(afectadas[0], "2046-01-04T13:00:00Z")
        segunda = solicitar(afectadas[1], "2046-01-04T14:00:00Z")
        test.assertEqual(client.post(f"/api/agenda/reagendas/{primera['id_reagenda']}/aceptar",
                                     headers=paciente).status_code, 200)
        rechazo = client.post(f"/api/agenda/reagendas/{segunda['id_reagenda']}/rechazar",
                              headers=paciente)
        test.assertEqual(rechazo.status_code, 200, rechazo.text)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("SELECT estado FROM public.cambio_franja WHERE id_cambio=%s",
                                          (cambio,)).fetchone()[0], "descartado")
        test.assertEqual(estado_franja(antigua), previo)
        limpieza = asyncio.run(pasada(ejecutar_cambios, reloj[0]))
        test.assertEqual(limpieza["limpiezas"], 1)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estados = dict(conn.execute("""
                SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)
            """, ([*afectadas, primera["id_cita_propuesta"], segunda["id_cita_propuesta"]],)).fetchall())
        test.assertEqual([estados[afectadas[0]], estados[primera["id_cita_propuesta"]]],
                         ["cancelada", "confirmada"])
        test.assertEqual([estados[afectadas[1]], estados[segunda["id_cita_propuesta"]]],
                         ["confirmada", "cancelada"])

        # El vencimiento de una solicitud asociada descarta el grupo y libera
        # la propuesta; la cita original permanece confirmada.
        reloj[0] = datetime(2046, 1, 3, tzinfo=timezone.utc)
        fecha = datetime(2046, 1, 5).date()
        antigua, _, afectadas = preparar(fecha, ("09:00",))
        previo = estado_franja(antigua)
        creada = iniciar(antigua)
        test.assertEqual(creada.status_code, 201, creada.text)
        cambio = creada.json()["id_cambio"]
        ids_cambio.append(cambio)
        pendiente = solicitar(afectadas[0], "2046-01-05T13:00:00Z")
        vencidas = asyncio.run(pasada(expirar_solicitudes, reloj[0] + timedelta(hours=2)))
        test.assertIn(pendiente["id_cita_propuesta"], vencidas)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("SELECT estado FROM public.cambio_franja WHERE id_cambio=%s",
                                          (cambio,)).fetchone()[0], "descartado")
        asyncio.run(pasada(ejecutar_cambios, reloj[0] + timedelta(hours=2)))
        test.assertEqual(estado_franja(antigua), previo)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estados = dict(conn.execute("""
                SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)
            """, ([afectadas[0], pendiente["id_cita_propuesta"]],)).fetchall())
            test.assertEqual(estados, {afectadas[0]: "confirmada",
                                       pendiente["id_cita_propuesta"]: "cancelada"})
            test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s",
                                          (pendiente["id_reagenda"],)).fetchone()[0], "vencida")

        # Dos inicios simultáneos no pueden crear dos cambios activos.
        reloj[0] = datetime(2046, 1, 4, tzinfo=timezone.utc)
        fecha = datetime(2046, 1, 6).date()
        antigua, _, _ = preparar(fecha, ("09:00",))
        barrera = Barrier(2)

        def iniciar_concurrente():
            barrera.wait(timeout=10)
            return iniciar(antigua)

        with ThreadPoolExecutor(max_workers=2) as pool:
            respuestas = list(pool.map(lambda _: iniciar_concurrente(), range(2)))
        test.assertEqual(sorted(respuesta.status_code for respuesta in respuestas), [201, 409])
        creado = next(respuesta for respuesta in respuestas if respuesta.status_code == 201)
        ids_cambio.append(creado.json()["id_cambio"])
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("""
                SELECT count(*) FROM public.cambio_franja
                WHERE id_franja=%s AND estado IN ('pendiente','revision')
            """, (antigua,)).fetchone()[0], 1)

        # Carrera de reserva/cambio: o la reserva gana y queda incluida en el
        # cambio, o el cambio gana y la reserva ya no corresponde a un bloque.
        reloj[0] = datetime(2046, 1, 5, tzinfo=timezone.utc)
        fecha = datetime(2046, 1, 7).date()
        antigua, _, _ = preparar(fecha, ())
        barrera = Barrier(2)

        def reservar():
            barrera.wait(timeout=10)
            return client.post("/api/agenda/citas", headers=paciente, json={
                "id_especialista": 31, "inicio_utc": "2046-01-07T11:00:00Z",
                "modalidad": "presencial", "zona_horaria": "UTC"})

        def cambiar():
            barrera.wait(timeout=10)
            return iniciar(antigua)

        with ThreadPoolExecutor(max_workers=2) as pool:
            futuro_reserva = pool.submit(reservar)
            futuro_cambio = pool.submit(cambiar)
            reserva, respuesta_cambio = futuro_reserva.result(timeout=30), futuro_cambio.result(timeout=30)
        if reserva.status_code == 201:
            cita = reserva.json()["id_cita"]
            ids_cita.append(cita)
            test.assertEqual(respuesta_cambio.status_code, 409, respuesta_cambio.text)
            with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s",
                                              (cita,)).fetchone()[0], "pendiente")
                test.assertEqual(conn.execute("SELECT count(*) FROM public.cambio_franja WHERE id_franja=%s",
                                              (antigua,)).fetchone()[0], 0)
        else:
            test.assertEqual(reserva.status_code, 409, reserva.text)
            test.assertEqual(respuesta_cambio.status_code, 201, respuesta_cambio.text)
            ids_cambio.append(respuesta_cambio.json()["id_cambio"])
            test.assertEqual(respuesta_cambio.json()["estado"], "aplicado")

    finally:
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            if ids_cambio:
                conn.execute("DELETE FROM public.cambio_franja_cita WHERE id_cambio=ANY(%s)", (ids_cambio,))
                conn.execute("DELETE FROM public.cambio_franja WHERE id_cambio=ANY(%s)", (ids_cambio,))
            if ids_reagenda:
                conn.execute("DELETE FROM public.reagenda_cita WHERE id_reagenda=ANY(%s)", (ids_reagenda,))
            if ids_cita:
                conn.execute("DELETE FROM public.cita WHERE id_cita=ANY(%s)", (ids_cita,))
            if ids_franja:
                conn.execute("DELETE FROM public.franja_disponibilidad WHERE id_franja=ANY(%s)", (ids_franja,))
        for dependencia, anterior in anteriores.items():
            if anterior is None:
                test_app.dependency_overrides.pop(dependencia, None)
            else:
                test_app.dependency_overrides[dependencia] = anterior
