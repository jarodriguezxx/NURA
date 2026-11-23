"""Casos de horarios libres dentro del contenedor PostgreSQL de prueba."""
from datetime import datetime, timezone

import psycopg

from app.horarios import instante_actual


def verificar_horarios(test, client, config, headers, test_app):
    paciente = headers(8, "Paciente")
    especialista = headers(7, "Nutrióloga")
    ruta = "/api/agenda/horarios"
    params = {"id_especialista": 31, "fecha_inicio": "2030-06-03", "fecha_fin": "2030-06-03",
              "zona_horaria": "America/Mexico_City"}
    body = {"tipo": "fecha", "fecha": "2030-06-03", "zona_horaria": "America/Mexico_City",
            "franjas": [{"hora_inicio": "09:00", "hora_fin": "13:00",
                         "modalidades": ["presencial"], "ubicacion": "Consultorio",
                         "direccion": "Calle 1"},
                        {"hora_inicio": "15:00", "hora_fin": "17:30",
                         "modalidades": ["presencial"], "ubicacion": "Consultorio",
                         "direccion": "Calle 1"}]}
    r = client.post("/api/agenda/franjas", json=body, headers=especialista)
    test.assertEqual(r.status_code, 200, r.text)
    test.assertEqual(r.json()["guardadas"], 2)
    with psycopg.connect(dbname="nura_auth_test_isolated", **config) as conn:
        conn.execute("INSERT INTO public.usuario VALUES "
                     "(10,'Paciente','Paciente Diez','diez@example.test'), "
                     "(11,'Nutrióloga','Dra. Once','once@example.test') "
                     "ON CONFLICT (id_usuario) DO NOTHING")
        conn.execute("INSERT INTO public.especialistas (id_especialista,id_usuario,estado) "
                     "VALUES (33,11,false) ON CONFLICT (id_especialista) DO NOTHING")
    with psycopg.connect(dbname="nura_patients_test_isolated", **config) as conn:
        conn.execute("INSERT INTO public.paciente (id_paciente,id_usuario,nombre) OVERRIDING SYSTEM VALUE VALUES (93,10,'Prueba')")
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        # Paciente 83 es el solicitante, paciente 93 es otra persona sintética.
        for patient, specialist, start, end, state in (
            (93, 31, "15:15", "15:45", "confirmada"),  # México 09:15: elimina bloque 09.
            (93, 31, "16:00", "17:00", "pendiente"),   # Elimina bloque 10.
            (93, 31, "17:00", "18:00", "completada"),  # Elimina bloque 11, no el adyacente 12.
            (93, 31, "18:00", "19:00", "cancelada"),   # No elimina bloque 12.
            (83, 32, "21:30", "21:45", "confirmada"),  # Cita propia con otra especialista: elimina 15.
            (93, 32, "22:00", "23:00", "confirmada"),  # Cita ajena con otra especialista: no elimina 16.
        ):
            conn.execute("""INSERT INTO public.cita
                (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,ubicacion,direccion)
                VALUES (%s,%s,%s,%s,'presencial',%s,'Prueba','Prueba')""",
                         (patient, specialist, f"2030-06-03T{start}:00Z", f"2030-06-03T{end}:00Z", state))

    def get(query=params, session=paciente):
        response = client.get(ruta, params=query, headers=session)
        test.assertEqual(response.status_code, 200, response.text)
        return response.json()["horarios"]

    propios = "/api/agenda/horarios/propios"
    period = {**params, "fecha_fin": "2030-07-14", "id_especialista": 32}
    response = client.get(propios, params=period, headers=especialista)
    test.assertEqual(response.status_code, 200, response.text)
    test.assertEqual(response.json()["id_especialista"], 31)
    test.assertEqual([datetime.fromisoformat(row["inicio_local"]).hour
                      for row in response.json()["horarios"]], [12, 15, 16])
    test.assertEqual(client.get(propios, params=params, headers=paciente).status_code, 403)
    test.assertEqual(client.get(propios, params={**period, "fecha_fin": "2030-07-15"},
                                headers=especialista).status_code, 422)
    rows = get()
    test.assertEqual([datetime.fromisoformat(row["inicio_local"]).hour for row in rows], [12, 16])
    test.assertTrue(all(set(row) == {"id_franja", "duracion_minutos", "modalidades", "ubicacion",
                                     "direccion", "inicio_utc", "fin_utc", "inicio_local", "fin_local"}
                        for row in rows))
    other = get(session=headers(10, "Paciente"))
    test.assertEqual([datetime.fromisoformat(row["inicio_local"]).hour for row in other], [12, 15])
    test.assertEqual(client.get(ruta, params=params).status_code, 401)
    test.assertEqual(client.get(ruta, params=params, headers=especialista).status_code, 403)
    for specialist_id in (33, 999):
        test.assertEqual(client.get(ruta, params={**params, "id_especialista": specialist_id}, headers=paciente).status_code, 404)
    test.assertEqual(get({**params, "fecha_inicio": "2030-06-20", "fecha_fin": "2030-06-20"}), [])

    # La fecha consultada pertenece al calendario del paciente, no al de origen.
    r = client.post("/api/agenda/franjas", json={**body, "fecha": "2030-07-04",
                    "franjas": [{"hora_inicio": "23:00", "hora_fin": "23:59", "duracion_minutos": 30,
                                 "modalidades": ["virtual"]}]}, headers=especialista)
    test.assertEqual(r.json()["guardadas"], 1)
    tokyo = get({**params, "fecha_inicio": "2030-07-05", "fecha_fin": "2030-07-05", "zona_horaria": "Asia/Tokyo"})
    test.assertEqual(len(tokyo), 1)
    test.assertEqual(tokyo[0]["inicio_local"], "2030-07-05T14:00:00+09:00")
    # Un cambio de horario en la zona de presentación no crea un instante ambiguo.
    r = client.post("/api/agenda/franjas", json={**body, "fecha": "2030-03-10", "zona_horaria": "UTC",
                    "franjas": [{"hora_inicio": "06:00", "hora_fin": "09:00",
                                 "modalidades": ["virtual"]}]}, headers=especialista)
    test.assertEqual(r.json()["guardadas"], 1)
    dst = get({**params, "fecha_inicio": "2030-03-10", "fecha_fin": "2030-03-10", "zona_horaria": "America/New_York"})
    test.assertEqual([datetime.fromisoformat(row["inicio_local"]).hour for row in dst], [1, 3, 4])

    # Reloj controlado: dos horas exactas permitidas; un microsegundo después no.
    original_clock = test_app.dependency_overrides[instante_actual]
    try:
        test_app.dependency_overrides[instante_actual] = lambda: datetime(2030, 6, 3, 16, tzinfo=timezone.utc)
        test.assertEqual(len(get()), 2)
        test_app.dependency_overrides[instante_actual] = lambda: datetime(2030, 6, 3, 16, 0, 0, 1, tzinfo=timezone.utc)
        test.assertEqual([datetime.fromisoformat(r["inicio_local"]).hour for r in get()], [16])
        test_app.dependency_overrides[instante_actual] = lambda: datetime(2030, 6, 4, tzinfo=timezone.utc)
        test.assertEqual(get(), [])
    finally:
        test_app.dependency_overrides[instante_actual] = original_clock

    # Incluso datos mezclados por SQL directo no se interpretan como disponibilidad.
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        conn.execute("INSERT INTO public.excepcion_disponibilidad (id_especialista,fecha,disponible) VALUES (31,'2030-06-03',false)")
    test.assertEqual(get(), [])
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        test.assertEqual(conn.execute("SELECT count(*) FROM public.cita").fetchone()[0], 6)

    # El límite no trunca ni aparenta que una lista incompleta sea toda la oferta.
    large = {"tipo": "repeticion", "fecha_inicio": "2031-01-01", "fecha_fin": "2031-01-04",
             "dias_semana": [1, 2, 3, 4, 5, 6, 7], "zona_horaria": "UTC",
             "franjas": [{"hora_inicio": "00:00", "hora_fin": "23:59", "duracion_minutos": 1,
                          "modalidades": ["virtual"]}]}
    response = client.post("/api/agenda/franjas", json=large, headers=especialista)
    test.assertEqual(response.json()["guardadas"], 4)
    response = client.get(ruta, params={**params, "fecha_inicio": "2031-01-01",
                          "fecha_fin": "2031-01-04", "zona_horaria": "UTC"}, headers=paciente)
    test.assertEqual(response.status_code, 422, response.text)
