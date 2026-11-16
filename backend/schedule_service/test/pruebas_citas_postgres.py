"""Casos de reserva que se ejecutan dentro del contenedor de test_postgres_isolated."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.google_meet import ResultadoMeet
from app.meet_queue import ejecutar_pasada

ENLACE = "https://meet.google.com/abc-defg-hij"
ZONA = "America/Mexico_City"


def pasada(config, cliente, ahora):
    """Engine propio dentro del mismo loop: asyncpg no comparte pool entre loops."""
    async def ejecutar():
        engine = create_async_engine(URL.create(
            "postgresql+asyncpg", username=config["user"], password=config["password"],
            host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
        sessions = async_sessionmaker(bind=engine, expire_on_commit=False)
        try:
            return await ejecutar_pasada(sessions, cliente, ahora=ahora)
        finally:
            await engine.dispose()
    return asyncio.run(ejecutar())


def crear_pacientes(config):
    with psycopg.connect(dbname="nura_auth_test_isolated", **config) as conn:
        conn.execute("INSERT INTO public.usuario VALUES "
                     "(10, 'Paciente', 'Paciente Diez', 'diez@example.test'), "
                     "(11, 'Paciente', 'Paciente Once', 'once@example.test'), "
                     "(12, 'Nutrióloga', 'Dra. Doce', 'doce@example.test') "
                     "ON CONFLICT (id_usuario) DO NOTHING")
        conn.execute("INSERT INTO public.especialistas (id_especialista, id_usuario, estado) "
                     "VALUES (34, 12, true) ON CONFLICT (id_especialista) DO NOTHING")
    with psycopg.connect(dbname="nura_patients_test_isolated", **config) as conn:
        for id_paciente, id_usuario in ((93, 10), (94, 11)):
            conn.execute("INSERT INTO public.paciente (id_paciente, id_usuario, nombre) "
                         "OVERRIDING SYSTEM VALUE VALUES (%s, %s, 'Prueba') "
                         "ON CONFLICT (id_paciente) DO NOTHING",
                         (id_paciente, id_usuario))


def franjas(client, headers):
    body = {"tipo": "fecha", "fecha": "2030-08-05", "zona_horaria": ZONA,
            "franjas": [
                {"hora_inicio": "09:00", "hora_fin": "12:00",
                 "modalidades": ["presencial", "virtual"],
                 "ubicacion": "Consultorio Norte", "direccion": "Calle Salud 12"},
                {"hora_inicio": "12:00", "hora_fin": "14:00", "modalidades": ["virtual"]},
            ]}
    assert client.post("/api/agenda/franjas", json=body, headers=headers(7, "Nutrióloga")).json()["guardadas"] == 2
    body32 = {"tipo": "fecha", "fecha": "2030-08-05", "zona_horaria": ZONA,
              "franjas": [{"hora_inicio": "09:00", "hora_fin": "10:00",
                           "modalidades": ["presencial"], "ubicacion": "Consultorio Sur",
                           "direccion": "Calle Salud 99"}]}
    assert client.post("/api/agenda/franjas", json=body32, headers=headers(9, "Psicóloga")).json()["guardadas"] == 1
    fallo = {"tipo": "fecha", "fecha": "2030-08-06", "zona_horaria": ZONA,
             "franjas": [{"hora_inicio": "09:00", "hora_fin": "10:00", "modalidades": ["virtual"]}]}
    assert client.post("/api/agenda/franjas", json=fallo, headers=headers(7, "Nutrióloga")).json()["guardadas"] == 1


class ClienteFalso:
    def __init__(self, crear=None, consultar=None):
        self._crear = crear
        self._consultar = consultar

    def crear(self, *args):
        if isinstance(self._crear, Exception):
            raise self._crear
        return self._crear or ResultadoMeet("evento", "pendiente")

    def consultar(self, *args):
        if isinstance(self._consultar, Exception):
            raise self._consultar
        return self._consultar or ResultadoMeet("evento", "pendiente")


def reserva(client, headers, inicio, modalidad="presencial", especialista=31):
    return client.post("/api/agenda/citas", headers=headers, json={
        "id_especialista": especialista, "inicio_utc": inicio,
        "modalidad": modalidad, "zona_horaria": ZONA})


def verificar_citas(test, client, config, headers, ahora):
    crear_pacientes(config)
    paciente = headers(8, "Paciente")
    otro = headers(10, "Paciente")
    especialista = headers(7, "Nutrióloga")
    ruta = "/api/agenda/citas"
    franjas(client, headers)
    test.assertEqual(client.put("/api/agenda/consultorio", headers=especialista,
                               json={"ubicacion": "Consultorio Norte", "direccion": "Calle Salud 12"}).status_code, 200)

    catalog = client.get('/api/agenda/especialistas', headers=paciente)
    test.assertEqual(catalog.status_code, 200, catalog.text)
    test.assertEqual({row['id_especialista'] for row in catalog.json()['especialistas']}, {31, 32, 34})
    test.assertEqual(client.get('/api/agenda/especialistas', headers=especialista).status_code, 403)
    with psycopg.connect(dbname='nura_auth_test_isolated', **config) as conn:
        conn.execute('UPDATE public.especialistas SET estado = false WHERE id_especialista = 34')
    test.assertEqual({row['id_especialista'] for row in client.get(
        '/api/agenda/especialistas', headers=paciente).json()['especialistas']}, {31, 32})

    base = {"id_especialista": 31, "inicio_utc": "2030-08-05T15:00:00Z",
            "modalidad": "presencial", "zona_horaria": ZONA}
    test.assertEqual(client.post(ruta, json=base).status_code, 401)
    test.assertEqual(client.post(ruta, json=base, headers=especialista).status_code, 403)

    test.assertEqual(reserva(client, paciente, "2030-08-05T15:30:00Z").status_code, 409)
    primera = reserva(client, paciente, "2030-08-05T15:00:00Z")
    test.assertEqual(primera.status_code, 201, primera.text)
    datos = primera.json()
    test.assertEqual(datos["estado"], "pendiente")
    test.assertEqual(client.post(f"{ruta}/{datos['id_cita']}/aceptar", headers=especialista).json()["estado"], "confirmada")
    test.assertEqual((datos["ubicacion"], datos["direccion"]),
                     ("Consultorio Norte", "Calle Salud 12"))
    test.assertEqual(datos["inicio_local"], "2030-08-05T09:00:00-06:00")
    test.assertFalse(datos["conferencia_lista"])
    test.assertNotIn("enlace", datos)
    test.assertEqual(reserva(client, paciente, "2030-08-05T15:00:00Z").status_code, 409)
    # Misma paciente, otra especialista, mismo instante: conflicto de paciente.
    test.assertEqual(reserva(client, otro, "2030-08-05T15:00:00Z").status_code, 409)
    test.assertEqual(reserva(client, paciente, "2030-08-05T15:00:00Z", especialista=32).status_code, 409)
    # Sin consultorio no se admite presencial, aunque antes la franja lo indicara.
    test.assertEqual(reserva(client, otro, "2030-08-05T15:00:00Z", "presencial", 32).status_code, 409)

    detalle = client.get(f"{ruta}/{datos['id_cita']}",
                         params={"zona_horaria": ZONA}, headers=paciente)
    test.assertEqual(detalle.status_code, 200, detalle.text)
    test.assertNotIn('nombre_paciente', detalle.json())
    test.assertEqual(client.get(f"{ruta}/{datos['id_cita']}",
                                params={"zona_horaria": ZONA}, headers=otro).status_code, 404)
    propias = client.get(ruta, params={"zona_horaria": ZONA}, headers=paciente)
    test.assertEqual(propias.status_code, 200)
    test.assertTrue(any(c["id_cita"] == datos["id_cita"] for c in propias.json()["citas"]))
    test.assertEqual(client.get(ruta, params={"zona_horaria": ZONA},
                                headers=especialista).status_code, 200)
    profesional = client.get(ruta, params={"zona_horaria": ZONA}, headers=especialista)
    test.assertEqual(profesional.json()['citas'][0]['nombre_paciente'], 'Paciente Ocho')
    test.assertEqual(client.get(f"{ruta}/{datos['id_cita']}", params={"zona_horaria": ZONA},
                                headers=especialista).json()['nombre_paciente'], 'Paciente Ocho')
    test.assertEqual(client.get(f"{ruta}/{datos['id_cita']}", params={"zona_horaria": ZONA},
                                headers=headers(9, 'Psicóloga')).status_code, 404)

    # Reserva simultánea del mismo bloque por dos pacientes: solo una gana.
    barrier = Barrier(2)

    def competir(session):
        barrier.wait(timeout=10)
        return reserva(client, session, "2030-08-05T16:00:00Z")

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(competir, session) for session in (paciente, otro)]
        respuestas = [f.result(timeout=30) for f in futures]
    test.assertEqual(sorted(r.status_code for r in respuestas), [201, 409])

    # Restricción real aunque la escritura no pase por la API.
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        with test.assertRaises(psycopg.errors.ExclusionViolation):
            conn.execute("""INSERT INTO public.cita
                (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,ubicacion,direccion)
                VALUES (94,31,'2030-08-05T15:00:00Z','2030-08-05T16:00:00Z',
                        'presencial','confirmada','Consultorio','Calle')""")

    # Virtual: espera aceptación y luego retiene el bloque hasta confirmar Meet.
    virtual = reserva(client, paciente, "2030-08-05T18:00:00Z", "virtual")
    test.assertEqual(virtual.status_code, 201, virtual.text)
    test.assertEqual(virtual.json()["estado"], "pendiente")
    test.assertEqual(client.post(f"{ruta}/{virtual.json()['id_cita']}/aceptar", headers=especialista).json()["estado"], "preparando")
    test.assertEqual(reserva(client, otro, "2030-08-05T18:00:00Z").status_code, 409)
    test.assertEqual(client.get(f"{ruta}/{virtual.json()['id_cita']}/conferencia",
                                headers=paciente).status_code, 409)

    resumen = pasada(config, ClienteFalso(crear=ResultadoMeet("evento-v", "lista", ENLACE)), ahora)
    test.assertEqual(resumen["confirmadas"], 1)
    conferencia = client.get(f"{ruta}/{virtual.json()['id_cita']}/conferencia", headers=paciente)
    test.assertEqual(conferencia.status_code, 200, conferencia.text)
    test.assertEqual(conferencia.json()["enlace"], ENLACE)
    test.assertEqual(client.get(f"{ruta}/{virtual.json()['id_cita']}/conferencia",
                                headers=otro).status_code, 404)
    acceso = client.get("/api/agenda/acceso-virtual", params={"zona_horaria": ZONA}, headers=paciente)
    test.assertEqual(acceso.status_code, 200, acceso.text)
    test.assertIn(virtual.json()["id_cita"], [c["id_cita"] for c in acceso.json()["citas"]])

    # Reintento y recuperación tras vencer la ventana de diez minutos.
    recuperable = reserva(client, otro, "2030-08-05T19:00:00Z", "virtual")
    test.assertEqual(recuperable.status_code, 201, recuperable.text)
    test.assertEqual(client.post(f"{ruta}/{recuperable.json()['id_cita']}/aceptar", headers=especialista).status_code, 200)
    resumen = pasada(config, ClienteFalso(crear=RuntimeError("red")), ahora)
    test.assertEqual(resumen["reintentos"], 1)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        conn.execute("UPDATE public.cita SET preparando_desde = %s WHERE id_cita = %s",
                     (ahora - timedelta(minutes=11), recuperable.json()["id_cita"]))
    resumen = pasada(config, ClienteFalso(consultar=ResultadoMeet("evento-r", "lista", ENLACE)), ahora)
    test.assertEqual(resumen["confirmadas"], 1)
    test.assertEqual(client.get(f"{ruta}/{recuperable.json()['id_cita']}/conferencia",
                                headers=otro).status_code, 200)

    # Fallo definitivo: libera el horario y no deja una cita vigente.
    fallida = reserva(client, paciente, "2030-08-06T15:00:00Z", "virtual")
    test.assertEqual(fallida.status_code, 201, fallida.text)
    test.assertEqual(client.post(f"{ruta}/{fallida.json()['id_cita']}/aceptar", headers=especialista).status_code, 200)
    resumen = pasada(config, ClienteFalso(crear=ResultadoMeet("evento-f", "fallida")), ahora)
    test.assertEqual(resumen["canceladas"], 1)
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita = %s",
                                      (fallida.json()["id_cita"],)).fetchone()[0], "cancelada")
    libres = client.get("/api/agenda/horarios", params={
        "id_especialista": 31, "fecha_inicio": "2030-08-06", "fecha_fin": "2030-08-06",
        "zona_horaria": ZONA}, headers=paciente)
    test.assertEqual([h["inicio_local"][11:16] for h in libres.json()["horarios"]], ["09:00"])


def verificar_visibilidad_profesional(test, client, config, headers):
    """Los registros vencidos/cancelados siguen en paciente y base, no en agenda profesional."""
    now = datetime.now(timezone.utc)
    records = [
        ("cancelada", now + timedelta(days=20), None, None, None),
        ("pendiente", now + timedelta(days=22), now - timedelta(minutes=1), None, None),
        ("pendiente", now + timedelta(days=24), now + timedelta(hours=1), None, None),
        ("pendiente_pago", now + timedelta(days=26), None, "pendiente", now - timedelta(minutes=1)),
        ("pendiente_pago", now + timedelta(days=28), None, "pendiente", now + timedelta(hours=1)),
        ("confirmada", now + timedelta(days=30), None, None, None),
        ("completada", now - timedelta(days=2), None, None, None),
    ]
    ids = {}
    with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
        for index, (state, start, request_deadline, payment_state, payment_deadline) in enumerate(records):
            values = conn.execute("""
                INSERT INTO public.cita (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,
                    ubicacion,direccion,solicitud_vence,precio_centavos,estado_pago,pago_vence)
                VALUES (83,31,%s,%s,'presencial',%s,'Consultorio','Calle 1',%s,
                    CASE WHEN %s::text IS NULL THEN 0 ELSE 15050 END,
                    COALESCE(%s,'no_requerido'),%s) RETURNING id_cita
            """, (start, start + timedelta(hours=1), state, request_deadline,
                    payment_state, payment_state, payment_deadline)).fetchone()
            ids[index] = values[0]

    specialist = client.get("/api/agenda/citas", params={"zona_horaria": "UTC", "limite": 100},
                            headers=headers(7, "Nutrióloga"))
    patient = client.get("/api/agenda/citas", params={"zona_horaria": "UTC", "limite": 100},
                         headers=headers(8, "Paciente"))
    test.assertEqual(specialist.status_code, 200, specialist.text)
    test.assertEqual(patient.status_code, 200, patient.text)
    specialist_ids = {item["id_cita"] for item in specialist.json()["citas"]}
    patient_ids = {item["id_cita"] for item in patient.json()["citas"]}
    test.assertTrue({ids[2], ids[4], ids[5], ids[6]}.issubset(specialist_ids))
    test.assertFalse({ids[0], ids[1], ids[3]} & specialist_ids)
    test.assertTrue(set(ids.values()).issubset(patient_ids))
