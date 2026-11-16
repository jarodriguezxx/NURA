"""Casos de franjas que se ejecutan dentro del contenedor de test_postgres_isolated."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from threading import Barrier

import psycopg


def verificar_franjas(test, client, config, headers):
    ruta = "/api/agenda/franjas"
    own = headers(7, "Nutrióloga")
    other = headers(9, "Psicóloga")
    body = {"tipo": "fecha", "fecha": "2030-01-07", "zona_horaria": "America/Mexico_City",
            "franjas": [{"hora_inicio": "09:00", "hora_fin": "13:00"},
                        {"hora_inicio": "15:00", "hora_fin": "18:00"}]}
    r = client.post(ruta, json=body, headers=own)
    test.assertEqual(r.status_code, 200, r.text)
    test.assertEqual(r.json()["guardadas"], 2)
    franja_id = r.json()["resultados"][0]["id_franja"]
    rows = client.get(ruta, params={"fecha_inicio": "2030-01-07", "fecha_fin": "2030-01-07"}, headers=own)
    test.assertEqual(rows.status_code, 200, rows.text)
    test.assertEqual(len(rows.json()), 2)
    test.assertEqual(rows.json()[0]["zona_horaria"], "America/Mexico_City")
    test.assertEqual(datetime.fromisoformat(rows.json()[0]["inicio_utc"]),
                     datetime(2030, 1, 7, 15, tzinfo=timezone.utc))
    # Las modalidades se configuran después de crear la franja y quedan persistidas.
    put = client.put(f"{ruta}/{franja_id}", headers=own, json={
        "modalidades": ["presencial"], "ubicacion": "Consultorio", "direccion": "Calle 1"})
    test.assertEqual(put.status_code, 200, put.text)
    rows = client.get(ruta, params={"fecha_inicio": "2030-01-07", "fecha_fin": "2030-01-07"}, headers=own)
    test.assertEqual(rows.json()[0]["modalidades"], ["presencial"])
    test.assertEqual(rows.json()[0]["direccion"], "Calle 1")
    test.assertEqual(client.put(f"{ruta}/{franja_id}", headers=other,
                                json={"modalidades": ["virtual"]}).status_code, 403)
    test.assertEqual(client.post(ruta, json=body, headers=own).json()["rechazadas"], 2)
    test.assertEqual(client.get(ruta, params={"fecha_inicio": "2030-01-07", "fecha_fin": "2030-01-07"}, headers=other).json(), [])
    test.assertEqual(client.post(ruta, json=body, headers=other).json()["guardadas"], 2)
    # Otra zona, mismo instante: el conflicto se detecta en UTC, no por hora local.
    same_instant = {**body, "zona_horaria": "America/Cancun",
                    "franjas": [{"hora_inicio": "10:00", "hora_fin": "14:00"}]}
    test.assertEqual(client.post(ruta, json=same_instant, headers=own).json()["rechazadas"], 1)
    adjacent = {**body, "franjas": [{"hora_inicio": "13:00", "hora_fin": "15:00"}]}
    test.assertEqual(client.post(ruta, json=adjacent, headers=own).json()["guardadas"], 1)

    # Repetición parcial: un lunes ya ocupado, el siguiente debe conservarse.
    repeat = {"tipo": "repeticion", "fecha_inicio": "2030-01-07", "fecha_fin": "2030-01-14",
              "dias_semana": [1], "zona_horaria": "America/Mexico_City", "franjas": body["franjas"][:1]}
    r = client.post(ruta, json=repeat, headers=own)
    test.assertEqual(r.status_code, 200, r.text)
    test.assertEqual((r.json()["guardadas"], r.json()["rechazadas"]), (1, 1))
    test.assertEqual(r.json()["resultados"][0]["error"], "franja_solapada")
    # No mezclar modelo anterior con franjas nuevas, en ninguno de los dos sentidos.
    old = {"id_especialista": 31, "fecha_inicio": "2030-01-07", "fecha_fin": "2030-01-07",
           "dia_semana": 1, "hora_inicio": "19:00", "hora_fin": "20:00", "duracion_minutos": 60}
    test.assertEqual(client.post("/api/agenda/disponibilidad", json=old, headers=own).status_code, 409)
    test.assertEqual(client.post("/api/agenda/excepciones", json={"fecha": "2030-01-07", "disponible": False}, headers=own).status_code, 409)
    legacy_date = {**body, "fecha": "2026-01-05"}
    r = client.post(ruta, json=legacy_date, headers=own)
    test.assertEqual(r.json()["resultados"][0]["error"], "modelo_anterior_requiere_revision")

    # Dos solicitudes HTTP arrancan juntas y compiten por la misma franja.
    barrier = Barrier(2)
    concurrent_body = {**body, "fecha": "2030-02-04", "franjas": body["franjas"][:1]}

    def post():
        barrier.wait(timeout=10)
        return client.post(ruta, json=concurrent_body, headers=own)

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(post) for _ in range(2)]
        responses = [f.result(timeout=30) for f in futures]
    for response in responses:
        test.assertEqual(response.status_code, 200, response.text)
    test.assertEqual(sorted(r.json()["guardadas"] for r in responses), [0, 1])
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        test.assertEqual(conn.execute("SELECT count(*) FROM public.franja_disponibilidad WHERE fecha='2030-02-04' AND id_especialista=31").fetchone()[0], 1)
    # La restricción también protege escrituras SQL que no usan el bloqueo de API.
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        with test.assertRaises(psycopg.errors.ExclusionViolation):
            conn.execute("""INSERT INTO public.franja_disponibilidad
                (id_especialista,fecha,hora_inicio,hora_fin,zona_horaria,inicio_utc,fin_utc,duracion_minutos)
                VALUES (31,'2030-02-04','09:30','10:30','America/Mexico_City',
                        '2030-02-04T15:30:00Z','2030-02-04T16:30:00Z',60)""")

    # Coexistencia concurrente: o entra el modelo anterior, o el nuevo, nunca ambos.
    barrier = Barrier(2)

    def post_old():
        barrier.wait(timeout=10)
        return client.post("/api/agenda/disponibilidad", json={**old, "fecha_inicio": "2030-03-04", "fecha_fin": "2030-03-04"}, headers=own)

    def post_new():
        barrier.wait(timeout=10)
        return client.post(ruta, json={**body, "fecha": "2030-03-04", "franjas": body["franjas"][:1]}, headers=own)

    with ThreadPoolExecutor(max_workers=2) as pool:
        a, b = pool.submit(post_old), pool.submit(post_new)
        old_result, new_result = a.result(timeout=30), b.result(timeout=30)
    test.assertEqual(new_result.status_code, 200, new_result.text)
    test.assertIn(old_result.status_code, (201, 409), old_result.text)
    test.assertEqual(int(old_result.status_code == 201) + new_result.json()["guardadas"], 1)

    # Fallo inesperado: no declarar éxitos si la transacción completa se revierte.
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        conn.execute("""CREATE FUNCTION prueba_fallo_franja() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                IF NEW.fecha = DATE '2030-04-08' AND NEW.hora_inicio >= TIME '12:00' THEN
                    RAISE EXCEPTION 'fallo sintetico';
                END IF;
                RETURN NEW;
            END; $$""")
        conn.execute("CREATE TRIGGER prueba_fallo BEFORE INSERT ON public.franja_disponibilidad FOR EACH ROW EXECUTE FUNCTION prueba_fallo_franja()")
    response = client.post(ruta, json={**body, "fecha": "2030-04-08"}, headers=own)
    test.assertEqual(response.status_code, 503, response.text)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        test.assertEqual(conn.execute("SELECT count(*) FROM public.franja_disponibilidad WHERE fecha='2030-04-08'").fetchone()[0], 0)
        conn.execute("DROP TRIGGER prueba_fallo ON public.franja_disponibilidad")
        conn.execute("DROP FUNCTION prueba_fallo_franja()")

    dst = {"tipo": "repeticion", "fecha_inicio": "2027-03-07", "fecha_fin": "2027-03-21", "dias_semana": [7],
           "zona_horaria": "America/New_York", "franjas": [{"hora_inicio": "02:30", "hora_fin": "04:00"}]}
    r = client.post(ruta, json=dst, headers=own)
    test.assertEqual((r.json()["guardadas"], r.json()["rechazadas"]), (2, 1))
    test.assertEqual(r.json()["resultados"][1]["error"], "hora_inexistente")



def verificar_eliminacion_franjas(test, client, config, headers):
    ruta = "/api/agenda/franjas"
    own, other, patient = headers(7, "Nutrióloga"), headers(9, "Psicóloga"), headers(8, "Paciente")
    managed = {"tipo": "fecha", "fecha": "2050-01-03", "zona_horaria": "America/Mexico_City",
               "franjas": [{"hora_inicio": "09:00", "hora_fin": "11:00"}]}

    # Una cita activa bloquea la eliminación; cancelarla no borra su registro.
    created = client.post(ruta, json=managed, headers=own)
    busy_slot = created.json()["resultados"][0]["id_franja"]
    test.assertEqual(client.delete(f"{ruta}/{busy_slot}", headers=other).status_code, 403)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        conn.execute("""
            INSERT INTO public.cita (id_paciente,id_especialista,id_franja,fecha_inicio,fecha_fin,
                modalidad,estado,ubicacion,direccion)
            VALUES (83,31,%s,'2050-01-03T15:00Z','2050-01-03T16:00Z',
                'presencial','confirmada','Consultorio de prueba','Calle de prueba 1')
        """, (busy_slot,))
    test.assertEqual(client.delete(f"{ruta}/{busy_slot}", headers=own).status_code, 409)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        conn.execute("UPDATE public.cita SET estado='cancelada' WHERE id_franja=%s", (busy_slot,))
    removed = client.delete(f"{ruta}/{busy_slot}", headers=own)
    test.assertEqual(removed.status_code, 200, removed.text)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        test.assertEqual(conn.execute("SELECT estado,id_franja FROM public.cita WHERE id_franja=%s",
                                      (busy_slot,)).fetchone(), ("cancelada", busy_slot))
        test.assertIsNone(conn.execute("SELECT id_franja FROM public.franja_disponibilidad WHERE id_franja=%s",
                                       (busy_slot,)).fetchone())

    # Los registros completados también se conservan, pero no bloquean retirar la oferta.
    completed = client.post(ruta, json={**managed, "fecha": "2050-01-04"}, headers=own)
    completed_slot = completed.json()["resultados"][0]["id_franja"]
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        conn.execute("""
            INSERT INTO public.cita (id_paciente,id_especialista,id_franja,fecha_inicio,fecha_fin,
                modalidad,estado,ubicacion,direccion)
            VALUES (83,31,%s,'2050-01-04T15:00Z','2050-01-04T16:00Z',
                'presencial','completada','Consultorio de prueba','Calle de prueba 1')
        """, (completed_slot,))
    test.assertEqual(client.delete(f"{ruta}/{completed_slot}", headers=own).status_code, 200)

    # Reservar y eliminar comparten el bloqueo del especialista: nunca queda una cita sin franja.
    racing = client.post(ruta, json={**managed, "fecha": "2050-04-04"}, headers=own)
    racing_slot = racing.json()["resultados"][0]["id_franja"]
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        conn.execute("INSERT INTO public.tarifa_especialista (id_especialista,precio_centavos) VALUES (31,0) "
                     "ON CONFLICT (id_especialista) DO UPDATE SET precio_centavos=0")
    barrier = Barrier(2)

    def race_delete():
        barrier.wait(timeout=10)
        return client.delete(f"{ruta}/{racing_slot}", headers=own)

    def race_booking():
        barrier.wait(timeout=10)
        return client.post("/api/agenda/citas", headers=patient, json={
            "id_especialista": 31, "inicio_utc": "2050-04-04T15:00:00Z",
            "modalidad": "virtual", "zona_horaria": "America/Mexico_City"})

    with ThreadPoolExecutor(max_workers=2) as pool:
        deletion, booking = pool.submit(race_delete), pool.submit(race_booking)
        delete_response, booking_response = deletion.result(timeout=30), booking.result(timeout=30)
    test.assertIn((delete_response.status_code, booking_response.status_code), ((200, 409), (409, 201)))
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        slot_exists = conn.execute("SELECT EXISTS(SELECT 1 FROM public.franja_disponibilidad WHERE id_franja=%s)",
                                   (racing_slot,)).fetchone()[0]
        active = conn.execute("SELECT id_franja FROM public.cita WHERE id_franja=%s "
                              "AND estado <> 'cancelada'", (racing_slot,)).fetchone()
    if delete_response.status_code == 200:
        test.assertFalse(slot_exists)
        test.assertIsNone(active)
    else:
        test.assertTrue(slot_exists)
        test.assertEqual(active, (racing_slot,))
