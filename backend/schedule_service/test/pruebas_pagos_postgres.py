"""Flujo HTTP de pagos y traslado de pago al aceptar una reagenda."""
from datetime import date, datetime, time, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import psycopg


def _crear_franja(conn, dia, especialista, inicio):
    desde = datetime.combine(dia, inicio, timezone.utc)
    hasta = desde + timedelta(hours=1)
    conn.execute("""
        INSERT INTO public.franja_disponibilidad
            (id_especialista,fecha,hora_inicio,hora_fin,zona_horaria,inicio_utc,fin_utc,
             duracion_minutos,modalidades,reservable)
        VALUES (%s,%s,%s,%s,'UTC',%s,%s,60,NULL,true)
    """, (especialista, dia, inicio, (datetime.combine(dia, inicio) + timedelta(hours=1)).time(), desde, hasta))


def verificar_pagos(test, client, config, headers, test_app):
    paciente = headers(8, "Paciente")
    especialista = headers(7, "Nutrióloga")
    otra_especialista = headers(9, "Psicóloga")
    tarifa = client.put("/api/agenda/tarifa", json={"precio_centavos": 15050}, headers=especialista)
    test.assertEqual(tarifa.status_code, 200, tarifa.text)
    test.assertEqual(tarifa.headers["cache-control"], "no-store")
    test.assertEqual(tarifa.headers["x-content-type-options"], "nosniff")
    test.assertEqual(tarifa.json()["precio_centavos"], 15050)
    catalogo = client.get("/api/agenda/especialistas", headers=paciente)
    test.assertEqual(next(row for row in catalogo.json()["especialistas"] if row["id_especialista"] == 31)
                     ["precio_centavos"], 15050)

    dias = [date(2050, 1, day) for day in (10, 11, 12)]
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        conn.execute("""
            INSERT INTO public.consultorio_especialista (id_especialista,ubicacion,direccion)
            VALUES (31,'Consultorio sintético','Calle sintética 1')
            ON CONFLICT (id_especialista) DO UPDATE SET ubicacion=EXCLUDED.ubicacion,direccion=EXCLUDED.direccion
        """)
        for day in dias:
            _crear_franja(conn, day, 31, time(9))

    body = {"id_especialista": 31, "inicio_utc": "2050-01-10T09:00:00Z",
            "modalidad": "presencial", "zona_horaria": "UTC"}
    booked = client.post("/api/agenda/citas", json=body, headers=paciente)
    test.assertEqual(booked.status_code, 201, booked.text)
    cita = booked.json()["id_cita"]
    test.assertEqual(booked.json()["precio_centavos"], 15050)
    accepted = client.post(f"/api/agenda/citas/{cita}/aceptar", headers=especialista)
    test.assertEqual(accepted.status_code, 200, accepted.text)
    test.assertEqual(accepted.json()["estado"], "pendiente_pago")

    with psycopg.connect(dbname="nura_auth_test_isolated", **config) as conn:
        conn.execute("""
            UPDATE public.cuenta_transferencia_especialista
            SET banco='Banco actualizado', titular='Titular actualizado',
                clabe='987654321098765432', actualizada_en=statement_timestamp()
            WHERE id_especialista=31
        """)

    payment = client.get(f"/api/agenda/citas/{cita}/pago", headers=paciente)
    test.assertEqual(payment.status_code, 200, payment.text)
    test.assertEqual(payment.headers["cache-control"], "no-store")
    test.assertEqual(payment.json()["transferencia"]["referencia"], f"NURA-CITA-{cita}")
    test.assertEqual(payment.json()["transferencia"]["banco"], "Banco sintético")
    test.assertTrue(payment.json()["transferencia"]["datos_cambiaron"])
    test.assertEqual(payment.json()["precio_centavos"], 15050)
    invalid = client.post(f"/api/agenda/citas/{cita}/pago/comprobante", headers=paciente,
                          files={"archivo": ("recibo.png", b"texto", "image/png")})
    test.assertEqual(invalid.status_code, 422, invalid.text)
    image = b"\x89PNG\r\n\x1a\ncomprobante sintetico"
    receipt = client.post(f"/api/agenda/citas/{cita}/pago/comprobante", headers=paciente,
                          files={"archivo": ("recibo.png", image, "image/png")})
    test.assertEqual(receipt.status_code, 201, receipt.text)
    test.assertEqual(receipt.headers["cache-control"], "no-store")
    test.assertEqual(receipt.json()["comprobante_version"], 1)
    file_path = f"/api/agenda/citas/{cita}/pago/comprobante/1"
    test.assertEqual(client.get(file_path, headers=otra_especialista).status_code, 404)
    downloaded = client.get(file_path, headers=especialista)
    test.assertEqual(downloaded.status_code, 200, downloaded.text)
    test.assertEqual(downloaded.content, image)
    test.assertEqual(downloaded.headers["cache-control"], "no-store")
    test.assertEqual(client.get("/api/agenda/pagos", headers=especialista).status_code, 200)

    pedir_otro = client.patch(f"/api/agenda/citas/{cita}/pago", headers=especialista,
                              json={"accion": "pedir_otro", "version": 1, "motivo": "El monto no se distingue"})
    test.assertEqual(pedir_otro.status_code, 200, pedir_otro.text)
    test.assertEqual(pedir_otro.json()["estado"], "Requiere otro comprobante")
    replacement = client.post(f"/api/agenda/citas/{cita}/pago/comprobante", headers=paciente,
                              files={"archivo": ("recibo-nuevo.png", image, "image/png")})
    test.assertEqual(replacement.status_code, 201, replacement.text)
    test.assertEqual(replacement.json()["comprobante_version"], 2)
    stale = client.patch(f"/api/agenda/citas/{cita}/pago", headers=especialista,
                         json={"accion": "confirmar", "version": 1})
    test.assertEqual(stale.status_code, 409)
    confirmed = client.patch(f"/api/agenda/citas/{cita}/pago", headers=especialista,
                             json={"accion": "confirmar", "version": 2})
    test.assertEqual(confirmed.status_code, 200, confirmed.text)
    test.assertEqual(confirmed.json()["estado"], "confirmada")

    # La especialista propone cambiar una cita ya pagada; el paciente rechaza.
    rejected = client.post(f'/api/agenda/citas/{cita}/reagendas', headers=especialista,
                          json={'inicio_utc':'2050-01-11T09:00:00Z'})
    test.assertEqual(rejected.status_code,201,rejected.text)
    rejected_id = rejected.json()['id_reagenda']
    discarded_id = rejected.json()['id_cita_propuesta']
    decision = client.post(f'/api/agenda/reagendas/{rejected_id}/rechazar',headers=paciente)
    test.assertEqual(decision.status_code,200,decision.text)
    for identity in (paciente,especialista):
        detail = client.get(f'/api/agenda/citas/{cita}?zona_horaria=UTC',headers=identity)
        test.assertEqual(detail.status_code,200,detail.text)
        test.assertEqual(detail.json()['estado'],'confirmada')
        test.assertEqual(detail.json()['estado_pago'],'confirmado')
        history = client.get('/api/agenda/reagendas',headers=identity).json()['reagendas']
        change = next(item for item in history if item['id_reagenda']==rejected_id)
        test.assertEqual(change['estado'],'rechazada')
        test.assertEqual(change['estado_cita_original'],'confirmada')
        test.assertEqual(change['pago_cita_original'],'confirmado')
        test.assertIn('2050-01-10',change['inicio_cita_original'])
    with psycopg.connect(dbname='nura_schedule_test_isolated', **config) as conn:
        row = conn.execute('SELECT estado,estado_pago,precio_centavos,comprobante_version,comprobante_archivo FROM cita WHERE id_cita=%s',(cita,)).fetchone()
        test.assertEqual(row,('confirmada','confirmado',15050,2,image))
        test.assertEqual(conn.execute('SELECT estado,estado_pago FROM cita WHERE id_cita=%s',(discarded_id,)).fetchone(),('cancelada','no_requerido'))

    rescheduled = client.post(f"/api/agenda/citas/{cita}/reagendas", headers=paciente,
                              json={"inicio_utc": "2050-01-11T09:00:00Z"})
    test.assertEqual(rescheduled.status_code, 201, rescheduled.text)
    id_reagenda = rescheduled.json()["id_reagenda"]
    proposal_id = rescheduled.json()["id_cita_propuesta"]
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        row = conn.execute("SELECT estado_pago,comprobante_version,comprobante_archivo FROM public.cita "
                           "WHERE id_cita=%s", (proposal_id,)).fetchone()
        test.assertEqual(row, ("no_requerido", 0, None))
    moved = client.post(f"/api/agenda/reagendas/{id_reagenda}/aceptar", headers=especialista)
    test.assertEqual(moved.status_code, 200, moved.text)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        rows = conn.execute("SELECT id_cita,estado,estado_pago,precio_centavos,comprobante_version,"
                            "comprobante_archivo FROM public.cita WHERE id_cita IN (%s,%s) ORDER BY id_cita",
                            (cita, proposal_id)).fetchall()
    original = next(row for row in rows if row[0] == cita)
    proposal = next(row for row in rows if row[0] == proposal_id)
    test.assertEqual(original[1:5], ("cancelada", "transferido", 15050, 2))
    test.assertIsNone(original[5])
    test.assertEqual(proposal[1:5], ("confirmada", "confirmado", 15050, 2))
    test.assertEqual(proposal[5], image)

    paid_virtual = {**body, "inicio_utc": "2050-01-12T09:00:00Z", "modalidad": "virtual"}
    virtual_booking = client.post("/api/agenda/citas", json=paid_virtual, headers=paciente)
    test.assertEqual(virtual_booking.status_code, 201, virtual_booking.text)
    virtual_id = virtual_booking.json()["id_cita"]
    test.assertEqual(client.post(f"/api/agenda/citas/{virtual_id}/aceptar", headers=especialista).status_code, 200)
    virtual_receipt = client.post(f"/api/agenda/citas/{virtual_id}/pago/comprobante", headers=paciente,
                                  files={"archivo": ("recibo.png", image, "image/png")})
    test.assertEqual(virtual_receipt.status_code, 201, virtual_receipt.text)
    virtual_paid = client.patch(f"/api/agenda/citas/{virtual_id}/pago", headers=especialista,
                                json={"accion": "confirmar", "version": 1})
    test.assertEqual(virtual_paid.status_code, 200, virtual_paid.text)
    test.assertEqual(virtual_paid.json()["estado"], "preparando")

    # El worker cancela un pago vencido y la API rechaza comprobantes tardíos.
    import asyncio
    from sqlalchemy.engine import URL
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
    from app.solicitudes_expiracion import ejecutar_pasada_pagos

    now = datetime.now(timezone.utc)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        expired_id = conn.execute("""
            INSERT INTO public.cita (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,
                ubicacion,direccion,precio_centavos,estado_pago,pago_vence)
            VALUES (83,31,'2050-01-13T09:00Z','2050-01-13T10:00Z','presencial','pendiente_pago',
                'Consultorio sintético','Calle sintética 1',15050,'pendiente',%s)
            RETURNING id_cita
        """, (now - timedelta(seconds=1),)).fetchone()[0]
    late = client.post(f"/api/agenda/citas/{expired_id}/pago/comprobante", headers=paciente,
                       files={"archivo": ("recibo.png", image, "image/png")})
    test.assertEqual(late.status_code, 409, late.text)

    async def expire_batch():
        engine = create_async_engine(URL.create(
            "postgresql+asyncpg", username=config["user"], password=config["password"],
            host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
        try:
            return await ejecutar_pasada_pagos(async_sessionmaker(bind=engine, expire_on_commit=False),
                                               ahora=now)
        finally:
            await engine.dispose()

    test.assertIn(expired_id, asyncio.run(expire_batch()))
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        test.assertEqual(conn.execute("SELECT estado,estado_pago,pago_vence FROM public.cita WHERE id_cita=%s",
                                      (expired_id,)).fetchone(), ("cancelada", "cancelado", None))

    # Dos decisiones sobre la misma versión son serializadas por el bloqueo de fila.
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        raced_id = conn.execute("""
            INSERT INTO public.cita (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,
                ubicacion,direccion,precio_centavos,estado_pago,pago_vence,comprobante_nombre,
                comprobante_mime,comprobante_archivo,comprobante_en,comprobante_version)
            VALUES (83,31,'2050-01-14T09:00Z','2050-01-14T10:00Z','presencial','pendiente_pago',
                'Consultorio sintético','Calle sintética 1',15050,'revision',%s,'carrera.png',
                'image/png',%s,%s,1) RETURNING id_cita
        """, (now + timedelta(hours=24), image, now)).fetchone()[0]
    barrier = Barrier(2)

    def decide(action):
        barrier.wait(timeout=10)
        payload = {"accion": action, "version": 1}
        if action == "pedir_otro":
            payload["motivo"] = "La imagen no es legible"
        return client.patch(f"/api/agenda/citas/{raced_id}/pago", headers=especialista, json=payload)

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = [pool.submit(decide, action) for action in ("confirmar", "pedir_otro")]
        responses = [future.result(timeout=30) for future in outcomes]
    test.assertEqual(sorted(response.status_code for response in responses), [200, 409])
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        final_state = conn.execute("SELECT estado,estado_pago,comprobante_version FROM public.cita WHERE id_cita=%s",
                                   (raced_id,)).fetchone()
    test.assertIn(final_state, (("confirmada", "confirmado", 1), ("pendiente_pago", "reemplazo", 1)))

    # Cancelar no borra ni devuelve un pago que ya fue confirmado.
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        canceled_id = conn.execute("""
            INSERT INTO public.cita (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,
                ubicacion,direccion,precio_centavos,estado_pago,comprobante_nombre,comprobante_mime,
                comprobante_archivo,comprobante_en,comprobante_version)
            VALUES (83,31,'2050-01-15T09:00Z','2050-01-15T10:00Z','presencial','confirmada',
                'Consultorio sintético','Calle sintética 1',15050,'confirmado','pago-confirmado.png',
                'image/png',%s,%s,1) RETURNING id_cita
        """, (image, now)).fetchone()[0]
    canceled = client.post(f"/api/agenda/citas/{canceled_id}/cancelar", headers=paciente)
    test.assertEqual(canceled.status_code, 200, canceled.text)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        test.assertEqual(conn.execute("SELECT estado,estado_pago,comprobante_archivo FROM public.cita "
                                      "WHERE id_cita=%s", (canceled_id,)).fetchone(),
                         ("cancelada", "confirmado", image))
