"""Reagendas virtuales y fallos Meet con PostgreSQL y Google simulado."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Event
from uuid import uuid4

import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.citas import reloj_cancelacion
from app.google_meet import ResultadoMeet
from app.horarios import instante_actual
from app.meet_queue import ejecutar_pasada
from app.reagendas import reloj_reagenda

ENLACE_ANTERIOR = "https://meet.google.com/abc-defg-hij"
ENLACE_NUEVO = "https://meet.google.com/xyz-abcd-efg"


def verificar_reagendas_virtuales(test, client, config, headers, test_app):
    ahora = datetime(2024, 1, 1, tzinfo=timezone.utc)
    inicio = datetime(2024, 2, 1, 9, tzinfo=timezone.utc)
    keys = (reloj_reagenda, reloj_cancelacion, instante_actual)
    previos = {key: test_app.dependency_overrides.get(key) for key in keys}
    test_app.dependency_overrides[reloj_reagenda] = lambda: lambda: ahora
    test_app.dependency_overrides[reloj_cancelacion] = lambda: lambda: ahora
    test_app.dependency_overrides[instante_actual] = lambda: ahora
    paciente, profesional = headers(8, "Paciente"), headers(7, "Nutrióloga")
    originales, operaciones = [], []
    try:
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            for hora in range(10):
                operacion = uuid4()
                fecha = inicio + timedelta(hours=hora)
                operaciones.append(operacion)
                originales.append(conn.execute("""
                    INSERT INTO public.cita
                        (id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,
                         operacion_meet,evento_meet,enlace_virtual)
                    VALUES (83,31,%s,%s,'virtual','confirmada',%s,%s,%s) RETURNING id_cita
                """, (fecha, fecha + timedelta(minutes=30), operacion, "nura" + operacion.hex,
                      ENLACE_ANTERIOR)).fetchone()[0])
        franja = {"tipo": "fecha", "fecha": "2024-02-02", "zona_horaria": "UTC",
                  "franjas": [{"hora_inicio": "09:00", "hora_fin": "19:00", "duracion_minutos": 60}]}
        response = client.post("/api/agenda/franjas", headers=profesional, json=franja)
        test.assertEqual(response.status_code, 200, response.text)
        test.assertEqual(response.json()["guardadas"], 1)

        def solicitar(indice, hora, solicitante=paciente, receptor=profesional):
            respuesta = client.post(f"/api/agenda/citas/{originales[indice]}/reagendas", headers=solicitante,
                                    json={"inicio_utc": f"2024-02-02T{hora}:00:00Z"})
            test.assertEqual(respuesta.status_code, 201, respuesta.text)
            datos = respuesta.json()
            aprobada = client.post(f"/api/agenda/reagendas/{datos['id_reagenda']}/aceptar", headers=receptor)
            test.assertEqual(aprobada.status_code, 200, aprobada.text)
            test.assertEqual(aprobada.json()["estado"], "preparando")
            return datos

        def pasada(cliente, tiempo=ahora):
            async def ejecutar():
                engine = create_async_engine(URL.create(
                    "postgresql+asyncpg", username=config["user"], password=config["password"],
                    host=config["host"], port=config["port"], database="nura_schedule_test_isolated"))
                try:
                    return await ejecutar_pasada(async_sessionmaker(bind=engine, expire_on_commit=False),
                                                 cliente, ahora=tiempo, limite=1)
                finally:
                    await engine.dispose()
            return asyncio.run(ejecutar())

        class Google:
            def __init__(self, estado="lista"):
                self.estado = estado
                self.operaciones = []

            def crear(self, operacion, *_args):
                self.operaciones.append(operacion)
                if self.estado == "error":
                    raise RuntimeError("error simulado")
                return ResultadoMeet("nura" + operacion.hex, self.estado,
                                     ENLACE_NUEVO if self.estado == "lista" else None)

            def consultar(self, operacion, *_args):
                return ResultadoMeet("nura" + operacion.hex, "pendiente")

        # La aceptación no retira el Meet anterior hasta confirmar el nuevo.
        primera = solicitar(0, "09")
        test.assertEqual(client.post(f"/api/agenda/citas/{originales[0]}/reagendas", headers=paciente,
                                     json={"inicio_utc": "2024-02-02T10:00:00Z"}).status_code, 409)
        test.assertEqual(client.get(f"/api/agenda/citas/{originales[0]}/conferencia",
                                    headers=paciente).status_code, 200)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            filas = dict(conn.execute("SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)",
                                      ([originales[0], primera["id_cita_propuesta"]],)).fetchall())
            test.assertEqual(filas, {originales[0]: "confirmada", primera["id_cita_propuesta"]: "preparando"})
            with test.assertRaises(psycopg.errors.UniqueViolation), conn.transaction():
                conn.execute("""
                    INSERT INTO public.reagenda_cita (id_cita_original,id_cita_propuesta,solicitante,creada_en)
                    VALUES (%s,%s,'paciente',%s)
                """, (originales[0], originales[9], ahora))
        google = Google()
        test.assertEqual(pasada(google)["confirmadas"], 1)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            anterior = conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s", (originales[0],)).fetchone()[0]
            nueva = conn.execute("SELECT estado,operacion_meet,enlace_virtual FROM public.cita WHERE id_cita=%s",
                                 (primera["id_cita_propuesta"],)).fetchone()
            test.assertEqual(anterior, "cancelada")
            test.assertEqual(nueva[0], "confirmada")
            test.assertNotEqual(nueva[1], operaciones[0])
            test.assertEqual(nueva[2], ENLACE_NUEVO)
            test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s",
                                          (primera["id_reagenda"],)).fetchone()[0], "aceptada")
            retiro = conn.execute("SELECT operacion_meet,estado,requiere_verificacion FROM public.retiro_evento_meet "
                                  "WHERE id_cita=%s", (originales[0],)).fetchone()
            test.assertEqual(retiro, (operaciones[0], "pendiente", True))
        test.assertEqual(client.get(f"/api/agenda/citas/{originales[0]}/conferencia", headers=paciente).status_code, 409)
        test.assertEqual(client.get(f"/api/agenda/citas/{primera['id_cita_propuesta']}/conferencia",
                                    headers=paciente).json()["enlace"], ENLACE_NUEVO)

        # Fallo definitivo cancela solo la nueva y permite solicitar otra reagenda.
        fallida = solicitar(1, "10")
        test.assertEqual(pasada(Google("fallida"))["canceladas"], 1)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s", (originales[1],)).fetchone()[0], "confirmada")
            test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s", (fallida["id_cita_propuesta"],)).fetchone()[0], "cancelada")
            test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s", (fallida["id_reagenda"],)).fetchone()[0], "fallida")
            test.assertEqual(conn.execute("SELECT count(*) FROM public.retiro_evento_meet WHERE id_cita=%s", (originales[1],)).fetchone()[0], 0)
            test.assertEqual(conn.execute("SELECT count(*) FROM public.retiro_evento_meet WHERE id_cita=%s", (fallida["id_cita_propuesta"],)).fetchone()[0], 1)
        repetida = client.post(f"/api/agenda/citas/{originales[1]}/reagendas", headers=paciente,
                               json={"inicio_utc": "2024-02-02T10:00:00Z"})
        test.assertEqual(repetida.status_code, 201, repetida.text)
        test.assertEqual(client.post(f"/api/agenda/reagendas/{repetida.json()['id_reagenda']}/rechazar",
                                     headers=profesional).status_code, 200)

        # El rechazo no toca ni el horario ni el Meet anterior.
        rechazada = client.post(f"/api/agenda/citas/{originales[2]}/reagendas", headers=profesional,
                                json={"inicio_utc": "2024-02-02T11:00:00Z"})
        test.assertEqual(rechazada.status_code, 201, rechazada.text)
        test.assertEqual(client.post(f"/api/agenda/reagendas/{rechazada.json()['id_reagenda']}/rechazar",
                                     headers=paciente).json()["estado"], "rechazada")
        test.assertEqual(client.get(f"/api/agenda/citas/{originales[2]}/conferencia", headers=paciente).status_code, 200)

        # Un resultado incierto retiene la original; tras el límite, si no hay Meet, falla sin perderla.
        incierta = solicitar(3, "12")
        test.assertEqual(pasada(Google("error"))["reintentos"], 1)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s", (originales[3],)).fetchone()[0], "confirmada")
        test.assertEqual(pasada(Google(), ahora + timedelta(minutes=11))["canceladas"], 1)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s", (originales[3],)).fetchone()[0], "confirmada")
            test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s", (incierta["id_reagenda"],)).fetchone()[0], "fallida")

        # Cancelar la original durante la preparación cancela ambas y encola ambos retiros.
        cancelada = solicitar(4, "13")
        respuesta = client.post(f"/api/agenda/citas/{originales[4]}/cancelar", headers=paciente)
        test.assertEqual(respuesta.status_code, 200, respuesta.text)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            pares = dict(conn.execute("SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)",
                                      ([originales[4], cancelada["id_cita_propuesta"]],)).fetchall())
            test.assertEqual(set(pares.values()), {"cancelada"})
            test.assertEqual(conn.execute("SELECT count(*) FROM public.retiro_evento_meet WHERE id_cita=ANY(%s)",
                                          ([originales[4], cancelada["id_cita_propuesta"]],)).fetchone()[0], 2)
            test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s", (cancelada["id_reagenda"],)).fetchone()[0], "cancelada")

        # Cancelar únicamente la alternativa conserva la original y su Meet.
        alternativa = solicitar(5, "14")
        test.assertEqual(client.post(f"/api/agenda/citas/{alternativa['id_cita_propuesta']}/cancelar",
                                     headers=paciente).status_code, 200)
        test.assertEqual(client.get(f"/api/agenda/citas/{originales[5]}/conferencia", headers=paciente).status_code, 200)

        # Carrera con creación en vuelo: si se cancela la original, no se confirma la alternativa.
        carrera = solicitar(6, "15")
        iniciada, continuar = Event(), Event()

        class GoogleBloqueado(Google):
            def crear(self, operacion, *_args):
                iniciada.set()
                if not continuar.wait(timeout=10):
                    raise RuntimeError("espera agotada")
                return ResultadoMeet("nura" + operacion.hex, "lista", ENLACE_NUEVO)

        with ThreadPoolExecutor(max_workers=1) as pool:
            futuro = pool.submit(pasada, GoogleBloqueado())
            test.assertTrue(iniciada.wait(timeout=10))
            try:
                test.assertEqual(client.post(f"/api/agenda/citas/{originales[6]}/cancelar", headers=paciente).status_code, 200)
            finally:
                continuar.set()
            test.assertEqual(futuro.result(timeout=20)["confirmadas"], 0)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            estados = dict(conn.execute("SELECT id_cita,estado FROM public.cita WHERE id_cita=ANY(%s)",
                                        ([originales[6], carrera["id_cita_propuesta"]],)).fetchall())
            test.assertEqual(set(estados.values()), {"cancelada"})
            test.assertEqual(conn.execute("SELECT count(*) FROM public.retiro_evento_meet WHERE id_cita=ANY(%s)",
                                          ([originales[6], carrera["id_cita_propuesta"]],)).fetchone()[0], 2)

        # Un fallo al cerrar la transacción conserva la original y reintenta el mismo UUID.
        rollback = solicitar(7, "16")
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            conn.execute(f"""CREATE FUNCTION prueba_fallo_reagenda_virtual() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN IF NEW.id_reagenda={int(rollback['id_reagenda'])} AND NEW.estado='aceptada' THEN
                    RAISE EXCEPTION 'fallo sintetico'; END IF; RETURN NEW; END; $$""")
            conn.execute("CREATE TRIGGER prueba_fallo_reagenda_virtual BEFORE UPDATE ON public.reagenda_cita "
                         "FOR EACH ROW EXECUTE FUNCTION prueba_fallo_reagenda_virtual()")
        google_rollback = Google()
        try:
            with test.assertRaises(SQLAlchemyError):
                pasada(google_rollback)
            with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s", (originales[7],)).fetchone()[0], "confirmada")
                test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s", (rollback["id_cita_propuesta"],)).fetchone()[0], "preparando")
                test.assertEqual(conn.execute("SELECT count(*) FROM public.retiro_evento_meet WHERE id_cita=%s", (originales[7],)).fetchone()[0], 0)
        finally:
            with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
                conn.execute("DROP TRIGGER prueba_fallo_reagenda_virtual ON public.reagenda_cita")
                conn.execute("DROP FUNCTION prueba_fallo_reagenda_virtual()")
        test.assertEqual(pasada(google_rollback, ahora + timedelta(seconds=46))["confirmadas"], 1)
        test.assertEqual(google_rollback.operaciones[0], google_rollback.operaciones[1])

        # La especialista solicita; el paciente acepta y el worker recupera el mismo evento.
        recuperable = solicitar(8, "17", profesional, paciente)
        test.assertEqual(pasada(Google("error"))["reintentos"], 1)

        class GoogleRecuperable(Google):
            def consultar(self, operacion, *_args):
                return ResultadoMeet("nura" + operacion.hex, "lista", ENLACE_NUEVO)

        test.assertEqual(pasada(GoogleRecuperable(), ahora + timedelta(minutes=11))["confirmadas"], 1)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s",
                                          (recuperable["id_reagenda"],)).fetchone()[0], "aceptada")

        # Una recuperación demasiado tardía no confirma después del inicio original.
        tardia = solicitar(9, "18")
        test.assertEqual(pasada(GoogleRecuperable(), inicio + timedelta(hours=9))["canceladas"], 1)
        with psycopg.connect(dbname="nura_schedule_test_isolated", **config) as conn:
            test.assertEqual(conn.execute("SELECT estado FROM public.cita WHERE id_cita=%s",
                                          (originales[9],)).fetchone()[0], "confirmada")
            test.assertEqual(conn.execute("SELECT estado FROM public.reagenda_cita WHERE id_reagenda=%s",
                                          (tardia["id_reagenda"],)).fetchone()[0], "fallida")
    finally:
        for key, value in previos.items():
            if value is None:
                test_app.dependency_overrides.pop(key, None)
            else:
                test_app.dependency_overrides[key] = value
