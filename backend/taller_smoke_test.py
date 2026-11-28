"""Workshops tests: roles, enrollments, evidence uploads and the Google Drive contract.

Runs only on a temporary database whose DB_NAME starts with nura_auth_test_; it never
touches auth_db. Google Drive is replaced by an in-memory fake inside the tests, so no
network call and no real file ever leaves the machine.
"""
import base64
import os
import unittest
import uuid
from contextlib import contextmanager
from unittest.mock import patch
from fastapi import HTTPException
from fastapi.testclient import TestClient
import psycopg
from app.main import app
from app.modules.autenticacion.database import connection
from app.modules.autenticacion.service import HASHER
from app.modules.talleres import drive_service
from app.modules.talleres import service as talleres_service

PASSWORD = "Clave-larga-2026"
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


class DriveFalso:
    """Records every call; returns deterministic ids and a Drive-like link."""

    def __init__(self):
        self.subidas = []
        self.borrados = []
        self.carpetas = []
        self.renombrados = []
        self.ids_archivos = []
        self.hijos = {}  # parent id -> children: real Drive deletes folders with their contents
        self.publicos = []      # files with an "anyone with the link" reader permission
        self.correos = []       # (file id, email) reader permissions granted by email
        self.revocados = []     # revoked permissions (public files or emails)
        self.dossieres = []     # ("subida"/"reescritura", file id, bytes) of the audit PDF
        self.dossier_bytes = []

    def root_folder(self):
        return "carpeta-nura"

    def child_folder(self, parent_id, nombre, existente=None):
        if existente:
            return existente
        self.carpetas.append((parent_id, nombre))
        carpeta = "carpeta-" + uuid.uuid4().hex[:8]
        self.hijos.setdefault(parent_id, []).append(carpeta)
        return carpeta

    def upload_file(self, folder_id, nombre, mime, data):
        file_id = "archivo-" + uuid.uuid4().hex[:8]
        self.hijos.setdefault(folder_id, []).append(file_id)
        if nombre == talleres_service.NOMBRE_DOSSIER:
            # The dossier travels in its own channel: every mutation regenerates it,
            # and the tests below count only the participant/specialist uploads.
            self.dossieres.append(("subida", file_id, len(data)))
            self.dossier_bytes.append((file_id, data))
            return file_id, f"https://drive.google.com/file/d/{file_id}/view"
        self.ids_archivos.append(file_id)
        self.subidas.append((folder_id, nombre, mime, len(data)))
        return file_id, f"https://drive.google.com/file/d/{file_id}/view"

    def update_file(self, file_id, nombre, mime, data):
        if nombre == talleres_service.NOMBRE_DOSSIER:
            self.dossieres.append(("reescritura", file_id, len(data)))
            self.dossier_bytes.append((file_id, data))
            return file_id, f"https://drive.google.com/file/d/{file_id}/view"
        self.renombrados.append((file_id, nombre))
        return file_id, f"https://drive.google.com/file/d/{file_id}/view"

    def delete_file(self, file_id, silencioso=True):
        # Real Drive removes a folder together with its contents (the cascade is
        # asynchronous on the live API but guaranteed; measured at ~3.5s).
        self.borrados.append(file_id)
        for hermanos in self.hijos.values():
            if file_id in hermanos:
                hermanos.remove(file_id)
        pendientes = list(self.hijos.pop(file_id, []))
        while pendientes:
            hijo = pendientes.pop(0)
            self.borrados.append(hijo)
            pendientes.extend(self.hijos.pop(hijo, []))

    def download_file(self, file_id, mime="application/pdf"):
        return PNG if str(mime).startswith("image/") else b"%PDF-1.4 falso"

    def rename_file(self, file_id, nombre):
        self.renombrados.append((file_id, nombre))

    # Sharing helpers (the real module grants reader permissions by email/public link).
    def asegurar_lectura_publica(self, file_id):
        self.publicos.append(file_id)

    def asegurar_lectura_correo(self, file_id, correo):
        self.correos.append((file_id, correo))

    def quitar_lectura_publica(self, file_id):
        self.publicos.remove(file_id) if file_id in self.publicos else self.revocados.append(file_id)

    def quitar_lectura_correo(self, file_id, correo):
        self.revocados.append((file_id, correo))


class TallerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert os.environ.get("DB_NAME", "").startswith("nura_auth_test_"), "Use a temporary database, never auth_db"
        cls.drive = DriveFalso()
        cls.drive_patch = patch.multiple(
            drive_service,
            root_folder=cls.drive.root_folder,
            child_folder=cls.drive.child_folder,
            upload_file=cls.drive.upload_file,
            update_file=cls.drive.update_file,
            delete_file=cls.drive.delete_file,
            download_file=cls.drive.download_file,
            rename_file=cls.drive.rename_file,
            asegurar_lectura_publica=cls.drive.asegurar_lectura_publica,
            asegurar_lectura_correo=cls.drive.asegurar_lectura_correo,
            quitar_lectura_publica=cls.drive.quitar_lectura_publica,
            quitar_lectura_correo=cls.drive.quitar_lectura_correo,
        )
        cls.drive_patch.start()
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        cls.drive_patch.stop()

    def setUp(self):
        self.drive.subidas.clear()
        self.drive.borrados.clear()
        self.drive.carpetas.clear()
        self.drive.renombrados.clear()
        self.drive.ids_archivos.clear()
        self.drive.dossieres.clear()
        self.drive.dossier_bytes.clear()
        self.drive.publicos = []
        self.drive.correos = []
        self.drive.revocados = []
        self.correo = None  # last created patient, used to enroll her

    # ------------------------------------------------------------- helpers

    def auth(self, token):
        return {"Authorization": "Bearer " + token}

    def sesion(self, correo):
        session = self.client.post("/login", json={"correo": correo, "password": PASSWORD})
        self.assertEqual(session.status_code, 200, session.text)
        return session.json()["access_token"]

    def especialista(self):
        correo = f"nutri_{uuid.uuid4().hex[:8]}@cuentas.nura.dev"
        with connection() as conn:
            conn.execute(
                "INSERT INTO public.usuario(nombre,correo,contrasena,tipo) VALUES (%s,%s,%s,'Nutrióloga')",
                ("Nutrióloga Demo", correo, HASHER.hash(PASSWORD)),
            )
        return self.sesion(correo)

    def paciente(self, nombre="Paciente Demo"):
        self.correo = f"paciente_{uuid.uuid4().hex[:8]}@cuentas.nura.dev"
        registro = self.client.post("/registro", json={"nombre": nombre, "correo": self.correo,
                                                       "password": PASSWORD})
        self.assertEqual(registro.status_code, 201, registro.text)
        # Activities and resources are shared by Google email, so test patients are linked.
        with connection() as conn:
            conn.execute(
                "INSERT INTO public.cuenta_social(id_usuario, proveedor, sujeto_proveedor) "
                "SELECT id_usuario, 'google', %s FROM public.usuario WHERE correo = %s",
                ("google-" + self.correo, self.correo),
            )
        return self.sesion(self.correo)

    def crear_taller(self, token, **campos):
        datos = {"nombre": "Alimentación consciente", "descripcion": "Escuchar el hambre sin prisa.",
                 "modalidad": "En línea", "cupo_maximo": 10, "estado": "Publicado", **campos}
        response = self.client.post("/api/v1/workshops", json=datos, headers=self.auth(token))
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def crear_actividad(self, token, id_taller, **campos):
        datos = {"titulo": "Reporte del plato", "instrucciones": "Sube una foto de tu plato.",
                 "tipo": "Actividad", "permite_archivo": True, **campos}
        response = self.client.post(f"/api/v1/workshops/{id_taller}/activities", json=datos,
                                    headers=self.auth(token))
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def inscribir(self, token, id_taller, correo=None):
        """Request + accept in one step: the new equivalent of the old manual enrollment.

        Returns the first failing response as soon as one appears (409 duplicated, full or
        closed), otherwise the accept response (200).
        """
        solicitud = self.solicitar(id_taller, correo)
        if solicitud.status_code != 201:
            return solicitud
        return self.decide(token, id_taller, self.id_paciente(correo), "aceptar")

    def solicitar(self, id_taller, correo=None):
        """The patient asks to join a course; she always identifies herself with her own JWT."""
        paciente = self.sesion(correo or self.correo)
        return self.client.post(f"/api/v1/workshops/{id_taller}/requests", headers=self.auth(paciente))

    def decide(self, token, id_taller, id_paciente, accion):
        return self.client.patch(f"/api/v1/workshops/{id_taller}/requests/{id_paciente}",
                                 json={"accion": accion}, headers=self.auth(token))

    def id_paciente(self, correo=None):
        destino = (correo or self.correo).strip().lower()
        with connection() as conn:
            fila = conn.execute("SELECT id_usuario FROM public.usuario WHERE lower(correo) = %s",
                                (destino,)).fetchone()
        self.assertIsNotNone(fila, f"No existe la paciente {destino}")
        return fila["id_usuario"]

    def enviar(self, token, id_actividad, nombre="foto.png", contenido=PNG, mime="image/png", comentario=None):
        data = {"comentario": comentario} if comentario else {}
        return self.client.post(f"/api/v1/activities/{id_actividad}/submit",
                                files={"archivo": (nombre, contenido, mime)}, data=data,
                                headers=self.auth(token))

    def flujo(self, **campos):
        """Specialist + published workshop + one active activity + one enrolled patient."""
        especialista = self.especialista()
        taller = self.crear_taller(especialista, **campos)
        actividad = self.crear_actividad(especialista, taller["id"])
        habilitada = self.client.patch(f"/api/v1/activities/{actividad['id_actividad']}",
                                       json={"estado": "Activa"}, headers=self.auth(especialista))
        self.assertEqual(habilitada.status_code, 200, habilitada.text)
        paciente = self.paciente()
        self.assertEqual(self.inscribir(especialista, taller["id"]).status_code, 200)
        return especialista, taller, habilitada.json(), paciente

    def evidencias(self, id_actividad=None):
        with connection() as conn:
            if id_actividad is None:
                return conn.execute("SELECT count(*) AS n FROM public.taller_evidencia").fetchone()["n"]
            return conn.execute("SELECT count(*) AS n FROM public.taller_evidencia WHERE id_actividad = %s",
                                (id_actividad,)).fetchone()["n"]

    # --------------------------------------------------------------- tests

    def test_workshop_routes_require_a_session(self):
        payload = {"nombre": "Taller abierto", "modalidad": "En línea", "cupo_maximo": 5, "estado": "Borrador"}
        self.assertEqual(self.client.get("/api/v1/workshops").status_code, 401)
        self.assertEqual(self.client.post("/api/v1/workshops", json=payload).status_code, 401)
        self.assertEqual(self.client.get("/api/v1/workshops/1").status_code, 401)
        self.assertEqual(self.client.get("/api/v1/workshops/1/preview").status_code, 401)
        self.assertEqual(self.client.put("/api/v1/workshops/1/activities/order",
                                         json={"ids": [1]}).status_code, 401)
        self.assertEqual(self.client.post("/api/v1/workshops/1/requests").status_code, 401)
        self.assertEqual(self.client.patch("/api/v1/workshops/1/requests/1",
                                           json={"accion": "aceptar"}).status_code, 401)
        self.assertEqual(self.client.get("/api/v1/activities/1/submissions").status_code, 401)
        self.assertEqual(self.client.get("/api/v1/activities/1/comments").status_code, 401)
        self.assertEqual(self.client.post("/api/v1/activities/1/comments",
                                          json={"texto": "Hola"}).status_code, 401)
        self.assertEqual(self.client.get("/api/v1/patients").status_code, 401)
        self.assertEqual(self.client.delete("/api/v1/activities/1").status_code, 401)
        self.assertEqual(self.client.post("/api/v1/activities/1/resources/link",
                                          json={"nombre": "Video", "url": "https://youtu.be/abc12345xyz"}
                                          ).status_code, 401)
        self.assertEqual(self.client.post("/api/v1/activities/1/resources",
                                          files={"archivo": ("guia.pdf", PNG, "application/pdf")}
                                          ).status_code, 401)
        self.assertEqual(self.client.delete("/api/v1/activities/1/resources/1").status_code, 401)
        self.assertEqual(self.client.patch("/api/v1/activities/1/resources/1",
                                           json={"nombre": "Nuevo"}).status_code, 401)
        self.assertEqual(self.client.get("/api/v1/activities/1/resources/1/archivo").status_code, 401)
        self.assertEqual(self.client.delete("/api/v1/activities/1/evidencias/1").status_code, 401)
        self.assertEqual(self.client.patch("/api/v1/activities/1/evidencias/1",
                                           json={"comentario": "x"}).status_code, 401)
        self.assertEqual(self.client.get("/api/v1/activities/1/evidencias/1/archivo").status_code, 401)

    def test_patient_cannot_administer_workshops(self):
        paciente = self.paciente()
        payload = {"nombre": "Taller inventado", "modalidad": "En línea", "cupo_maximo": 5, "estado": "Publicado"}
        self.assertEqual(self.client.post("/api/v1/workshops", json=payload,
                                         headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.get("/api/v1/patients", headers=self.auth(paciente)).status_code, 403)
        # Patients never resolve requests: that decision belongs to the specialist.
        self.assertEqual(self.client.patch("/api/v1/workshops/1/requests/1",
                                           json={"accion": "aceptar"},
                                           headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.get("/api/v1/activities/1/submissions",
                                        headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.delete("/api/v1/activities/1",
                                           headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.put("/api/v1/workshops/1/activities/order", json={"ids": [1]},
                                         headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.post("/api/v1/activities/1/resources/link",
                                          json={"nombre": "Video", "url": "https://youtu.be/abc12345xyz"},
                                          headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.post("/api/v1/activities/1/resources",
                                          files={"archivo": ("guia.pdf", PNG, "application/pdf")},
                                          headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.delete("/api/v1/activities/1/resources/1",
                                            headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.patch("/api/v1/activities/1/resources/1",
                                           json={"nombre": "Nuevo"},
                                           headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.get("/api/v1/activities/1/resources/1/archivo",
                                         headers=self.auth(paciente)).status_code, 404)

    def test_patient_directory_exposes_search_fields(self):
        """The enrollment search (name, email, alias) needs those fields for every patient."""
        especialista = self.especialista()
        paciente = self.paciente("María José Demo")
        with connection() as conn:
            conn.execute("UPDATE public.usuario SET pseudonimo = %s WHERE lower(correo) = %s",
                         ("majodemo", self.correo))
        respuesta = self.client.get("/api/v1/patients", headers=self.auth(especialista))
        self.assertEqual(respuesta.status_code, 200, respuesta.text)
        propia = next((fila for fila in respuesta.json() if fila["correo"] == self.correo), None)
        self.assertIsNotNone(propia)
        self.assertEqual(propia["nombre"], "María José Demo")
        self.assertEqual(propia["pseudonimo"], "majodemo")
        # The directory is only for specialists.
        self.assertEqual(self.client.get("/api/v1/patients", headers=self.auth(paciente)).status_code, 403)

    def test_specialist_crud_and_validation(self):
        especialista = self.especialista()
        taller = self.crear_taller(especialista, estado="Borrador")
        self.assertEqual(taller["estado"], "Borrador")
        self.assertEqual(taller["inscritas"], 0)

        editado = self.client.patch(f"/api/v1/workshops/{taller['id']}",
                                    json={"nombre": "Higiene del sueño", "cupo_maximo": 8},
                                    headers=self.auth(especialista))
        self.assertEqual(editado.status_code, 200, editado.text)
        self.assertEqual(editado.json()["nombre"], "Higiene del sueño")

        self.assertEqual(self.client.patch(f"/api/v1/workshops/{taller['id']}", json={},
                                           headers=self.auth(especialista)).status_code, 422)
        self.assertEqual(self.client.patch(f"/api/v1/workshops/{taller['id']}", json={"cupo_maximo": 0},
                                           headers=self.auth(especialista)).status_code, 422)
        self.assertEqual(self.client.get("/api/v1/workshops/999999",
                                        headers=self.auth(especialista)).status_code, 404)

        actividad = self.crear_actividad(especialista, taller["id"])
        self.assertEqual(actividad["envios"], 0)
        renombrada = self.client.patch(f"/api/v1/activities/{actividad['id_actividad']}",
                                       json={"titulo": "Diario de sueño"}, headers=self.auth(especialista))
        self.assertEqual(renombrada.status_code, 200, renombrada.text)
        self.assertEqual(renombrada.json()["titulo"], "Diario de sueño")
        self.assertEqual(self.client.patch(f"/api/v1/activities/{actividad['id_actividad']}", json={},
                                           headers=self.auth(especialista)).status_code, 422)

    def test_join_requests_capacity_duplicates_and_unroll(self):
        especialista = self.especialista()
        taller = self.crear_taller(especialista, cupo_maximo=1)
        primera = self.paciente("Primera Paciente")
        correo_primera = self.correo
        segunda = self.paciente("Segunda Paciente")
        correo_segunda = self.correo
        id_primera = self.id_paciente(correo_primera)
        id_segunda = self.id_paciente(correo_segunda)

        # The patient asks: the request waits for the specialist, idempotently.
        self.assertEqual(self.solicitar(taller["id"], correo_primera).status_code, 201)
        self.assertEqual(self.solicitar(taller["id"], correo_primera).status_code, 201)
        pendientes = self.client.get(f"/api/v1/workshops/{taller['id']}",
                                     headers=self.auth(especialista)).json()["solicitudes"]
        self.assertEqual([solicitud["id"] for solicitud in pendientes], [id_primera])

        # Not accepted yet: the detail stays closed to her, but the catalog shows the course.
        self.assertEqual(self.client.get(f"/api/v1/workshops/{taller['id']}",
                                         headers=self.auth(primera)).status_code, 404)
        catalogo = self.client.get("/api/v1/workshops", headers=self.auth(primera)).json()
        propia = next(item for item in catalogo if item["id"] == taller["id"])
        self.assertFalse(propia["inscrito"])
        self.assertEqual(propia["solicitud"], "Pendiente")

        # Accepting takes the only seat and empties the pending list.
        aceptada = self.decide(especialista, taller["id"], id_primera, "aceptar")
        self.assertEqual(aceptada.status_code, 200, aceptada.text)
        self.assertEqual(aceptada.json()["inscritas"], 1)
        detalle = self.client.get(f"/api/v1/workshops/{taller['id']}",
                                  headers=self.auth(especialista)).json()
        self.assertEqual([p["id"] for p in detalle["participantes"]], [id_primera])
        self.assertEqual(detalle["solicitudes"], [])
        catalogo = self.client.get("/api/v1/workshops", headers=self.auth(primera)).json()
        self.assertTrue(next(item for item in catalogo if item["id"] == taller["id"])["inscrito"])

        # Duplicating is refused; a second request is filed but never accepted: the course is full.
        self.assertEqual(self.solicitar(taller["id"], correo_primera).status_code, 409)
        self.assertEqual(self.solicitar(taller["id"], correo_segunda).status_code, 201)
        lleno = self.decide(especialista, taller["id"], id_segunda, "aceptar")
        self.assertEqual(lleno.status_code, 409, lleno.text)

        # A rejection lets her ask again later; the catalog carries the state for her UI.
        rechazo = self.decide(especialista, taller["id"], id_segunda, "rechazar")
        self.assertEqual(rechazo.status_code, 200, rechazo.text)
        catalogo = self.client.get("/api/v1/workshops", headers=self.auth(segunda)).json()
        self.assertEqual(next(item for item in catalogo if item["id"] == taller["id"])["solicitud"],
                         "Rechazada")
        self.assertEqual(self.solicitar(taller["id"], correo_segunda).status_code, 201)
        catalogo = self.client.get("/api/v1/workshops", headers=self.auth(segunda)).json()
        self.assertEqual(next(item for item in catalogo if item["id"] == taller["id"])["solicitud"],
                         "Pendiente")

        # Only specialists decide, and only pending requests can be resolved.
        self.assertEqual(self.decide(segunda, taller["id"], id_primera, "aceptar").status_code, 403)
        self.assertEqual(self.decide(especialista, taller["id"], id_primera, "aceptar").status_code, 404)
        self.assertEqual(self.decide(especialista, taller["id"], 999999, "rechazar").status_code, 404)

        # The badge on the specialist's course list counts the pending requests.
        lista = self.client.get("/api/v1/workshops", headers=self.auth(especialista)).json()
        self.assertEqual(next(item for item in lista if item["id"] == taller["id"])["solicitudes"], 1)

        # Dropping a participant frees the seat and closes the detail; she may return afterwards.
        self.assertEqual(self.client.delete(f"/api/v1/workshops/{taller['id']}/participants/999999",
                                            headers=self.auth(especialista)).status_code, 404)
        baja = self.client.delete(f"/api/v1/workshops/{taller['id']}/participants/{id_primera}",
                                  headers=self.auth(especialista))
        self.assertEqual(baja.status_code, 200, baja.text)
        self.assertEqual(self.client.get(f"/api/v1/workshops/{taller['id']}",
                                         headers=self.auth(primera)).status_code, 404)
        self.assertEqual(self.solicitar(taller["id"], correo_primera).status_code, 201)
        volver = self.decide(especialista, taller["id"], id_primera, "aceptar")
        self.assertEqual(volver.status_code, 200, volver.text)

    def test_join_requests_need_a_published_course(self):
        especialista = self.especialista()
        cerrado = self.crear_taller(especialista, estado="Cerrado")
        borrador = self.crear_taller(especialista, estado="Borrador")
        paciente = self.paciente()

        # Drafts and closed courses stay out of the catalog and refuse new requests.
        self.assertEqual(self.solicitar(cerrado["id"]).status_code, 409)
        self.assertEqual(self.solicitar(borrador["id"]).status_code, 409)
        catalogo = self.client.get("/api/v1/workshops", headers=self.auth(paciente)).json()
        self.assertNotIn(cerrado["id"], [item["id"] for item in catalogo])
        self.assertNotIn(borrador["id"], [item["id"] for item in catalogo])
        # A draft detail never opens for patients, request or no request.
        self.assertEqual(self.client.get(f"/api/v1/workshops/{borrador['id']}",
                                         headers=self.auth(paciente)).status_code, 404)

    def test_evidence_upload_reaches_drive_and_is_listed(self):
        especialista, taller, actividad, paciente = self.flujo()
        id_actividad = actividad["id_actividad"]

        envio = self.enviar(paciente, id_actividad, comentario="Me sentí tranquila al prepararlo.")
        self.assertEqual(envio.status_code, 200, envio.text)
        cuerpo = envio.json()
        self.assertTrue(cuerpo["enviada"])
        self.assertIn("drive.google.com", cuerpo["enlace"])
        self.assertEqual(len(self.drive.subidas), 1)
        self.assertEqual(self.drive.subidas[0][1], "foto.png")
        self.assertEqual(self.drive.borrados, [])

        evidencias = self.client.get(f"/api/v1/activities/{id_actividad}/submissions",
                                     headers=self.auth(especialista))
        self.assertEqual(evidencias.status_code, 200, evidencias.text)
        lista = evidencias.json()
        self.assertEqual(len(lista), 1)
        self.assertEqual(lista[0]["archivo_nombre"], "foto.png")
        self.assertEqual(lista[0]["paciente"], "Paciente Demo")
        self.assertEqual(lista[0]["drive_enlace"], cuerpo["enlace"])

        # The patient sees only her own evidence, never the other participants'.
        detalle = self.client.get(f"/api/v1/workshops/{taller['id']}", headers=self.auth(paciente)).json()
        mis_envios = detalle["actividades"][0]["mis_envios"]
        self.assertEqual(len(mis_envios), 1)
        self.assertEqual(mis_envios[0]["archivo_nombre"], "foto.png")

        # Folder ids are persisted, so the next upload reuses the same Drive hierarchy.
        with connection() as conn:
            carpeta_taller = conn.execute("SELECT carpeta_drive_id FROM public.taller WHERE id_taller = %s",
                                          (taller["id"],)).fetchone()["carpeta_drive_id"]
            carpeta_actividad = conn.execute(
                "SELECT carpeta_drive_id FROM public.taller_actividad WHERE id_actividad = %s",
                (id_actividad,)).fetchone()["carpeta_drive_id"]
        self.assertTrue(carpeta_taller)
        self.assertTrue(carpeta_actividad)
        carpetas_previas = list(self.drive.carpetas)
        self.assertEqual(len(carpetas_previas), 2)  # NURA → taller → actividad, created once
        segunda = self.enviar(paciente, id_actividad, nombre="otra-foto.jpg", contenido=PNG,
                              mime="image/jpeg")
        self.assertEqual(segunda.status_code, 200, segunda.text)
        self.assertEqual(len(self.drive.subidas), 2)
        # Both uploads land in the activity folder; the taller folder is its parent.
        self.assertEqual(self.drive.subidas[1][0], carpeta_actividad)
        self.assertEqual(self.drive.carpetas, carpetas_previas)  # no folder was created again

    def test_rejected_files_never_reach_drive(self):
        especialista, taller, actividad, paciente = self.flujo()
        id_actividad = actividad["id_actividad"]

        texto = self.enviar(paciente, id_actividad, nombre="notas.txt", contenido=b"hola", mime="text/plain")
        self.assertEqual(texto.status_code, 422, texto.text)
        grande = self.enviar(paciente, id_actividad, nombre="enorme.png",
                             contenido=b"0" * (10 * 1024 * 1024 + 1))
        self.assertEqual(grande.status_code, 413, grande.text)
        vacio = self.enviar(paciente, id_actividad, nombre="vacio.png", contenido=b"")
        self.assertEqual(vacio.status_code, 422, vacio.text)
        sin_archivo = self.client.post(f"/api/v1/activities/{id_actividad}/submit",
                                       headers=self.auth(paciente))
        self.assertEqual(sin_archivo.status_code, 422, sin_archivo.text)
        self.assertEqual(self.drive.subidas, [])
        self.assertEqual(self.evidencias(id_actividad), 0)

    def test_only_enrolled_patients_can_submit(self):
        especialista, taller, actividad, paciente = self.flujo()
        fuera = self.paciente("Paciente Fuera")
        respuesta = self.enviar(fuera, actividad["id_actividad"])
        self.assertEqual(respuesta.status_code, 403, respuesta.text)
        self.assertEqual(self.drive.subidas, [])

        # Activities without files and closed workshops refuse evidence too.
        sin_archivo = self.crear_actividad(especialista, taller["id"], titulo="Reflexión final",
                                           permite_archivo=False)
        habilitada = self.client.patch(f"/api/v1/activities/{sin_archivo['id_actividad']}",
                                       json={"estado": "Activa"}, headers=self.auth(especialista))
        self.assertEqual(habilitada.status_code, 200, habilitada.text)
        self.assertEqual(self.enviar(paciente, sin_archivo["id_actividad"]).status_code, 409)
        with connection() as conn:
            conn.execute("UPDATE public.taller SET estado = 'Cerrado' WHERE id_taller = %s", (taller["id"],))
        self.assertEqual(self.enviar(paciente, actividad["id_actividad"]).status_code, 409)
        self.assertEqual(self.drive.subidas, [])

    def test_drive_failure_returns_503_and_keeps_no_orphan_row(self):
        _, taller, actividad, paciente = self.flujo()

        def caido():
            raise HTTPException(503, "Google Drive no está configurado.")

        with patch.multiple(drive_service, root_folder=caido):
            respuesta = self.enviar(paciente, actividad["id_actividad"])
        self.assertEqual(respuesta.status_code, 503, respuesta.text)
        self.assertEqual(self.drive.subidas, [])
        self.assertEqual(self.evidencias(actividad["id_actividad"]), 0)

        # A database failure after the upload removes the file from Drive: no orphans on either side.
        real_connection = talleres_service.connection

        @contextmanager
        def connection_rota():
            with real_connection() as conn:
                class Rota:
                    def execute(self, sql, *args):
                        if "taller_evidencia" in sql:
                            raise psycopg.Error("fallo simulado de escritura")
                        return conn.execute(sql, *args)
                yield Rota()

        with patch.object(talleres_service, "connection", connection_rota):
            respuesta = self.enviar(paciente, actividad["id_actividad"])
        self.assertEqual(respuesta.status_code, 503, respuesta.text)
        self.assertEqual(len(self.drive.subidas), 1)
        self.assertEqual(len(self.drive.borrados), 1)
        self.assertEqual(self.evidencias(actividad["id_actividad"]), 0)

    def test_patient_list_shows_the_published_catalog_and_enrollments(self):
        especialista = self.especialista()
        borrador = self.crear_taller(especialista, estado="Borrador")
        publicado = self.crear_taller(especialista, estado="Publicado", nombre="Taller publicado")
        paciente = self.paciente()

        # Before any request the published course is already in her catalog, not enrolled.
        # (The database is shared: only this test's workshops are checked.)
        lista = self.client.get("/api/v1/workshops", headers=self.auth(paciente)).json()
        propios = [item for item in lista if item["id"] in (borrador["id"], publicado["id"])]
        self.assertEqual([item["id"] for item in propios], [publicado["id"]])
        self.assertFalse(propios[0]["inscrito"])
        self.assertIsNone(propios[0]["solicitud"])

        self.assertEqual(self.inscribir(especialista, publicado["id"]).status_code, 200)
        lista = self.client.get("/api/v1/workshops", headers=self.auth(paciente)).json()
        propios = [item for item in lista if item["id"] in (borrador["id"], publicado["id"])]
        self.assertEqual([item["id"] for item in propios], [publicado["id"]])
        self.assertTrue(propios[0]["inscrito"])
        # The draft is never in her catalog nor in her detail.
        self.assertEqual(self.client.get(f"/api/v1/workshops/{borrador['id']}",
                                         headers=self.auth(paciente)).status_code, 404)
        # The specialist sees every workshop, drafts included (the database is shared across tests).
        especialista_ids = {item["id"] for item in
                            self.client.get("/api/v1/workshops", headers=self.auth(especialista)).json()}
        self.assertIn(borrador["id"], especialista_ids)
        self.assertIn(publicado["id"], especialista_ids)


    def test_drafts_and_disabled_activities_stay_hidden_from_patients(self):
        especialista = self.especialista()
        taller = self.crear_taller(especialista)
        borrador = self.crear_actividad(especialista, taller["id"], titulo="Preparada con antelación")
        self.assertEqual(borrador["estado"], "Borrador")  # new activities are prepared in advance, unseen
        paciente = self.paciente()
        self.assertEqual(self.inscribir(especialista, taller["id"]).status_code, 200)

        def detalle(token):
            return self.client.get(f"/api/v1/workshops/{taller['id']}", headers=self.auth(token)).json()

        self.assertEqual([a["estado"] for a in detalle(especialista)["actividades"]], ["Borrador"])
        self.assertEqual(detalle(paciente)["actividades"], [])
        lista = self.client.get("/api/v1/workshops", headers=self.auth(paciente)).json()
        self.assertEqual(lista[0]["actividades"], 0)  # only Activa activities are counted for patients
        # Hidden means unsubmittable too: no evidence ever reaches Drive.
        self.assertEqual(self.enviar(paciente, borrador["id_actividad"]).status_code, 409)
        self.assertEqual(self.drive.subidas, [])

        habilitada = self.client.patch(f"/api/v1/activities/{borrador['id_actividad']}",
                                       json={"estado": "Activa"}, headers=self.auth(especialista))
        self.assertEqual(habilitada.status_code, 200, habilitada.text)
        self.assertEqual([a["id_actividad"] for a in detalle(paciente)["actividades"]],
                         [borrador["id_actividad"]])

        deshabilitada = self.client.patch(f"/api/v1/activities/{borrador['id_actividad']}",
                                          json={"estado": "Deshabilitada"}, headers=self.auth(especialista))
        self.assertEqual(deshabilitada.status_code, 200, deshabilitada.text)
        self.assertEqual(detalle(paciente)["actividades"], [])
        self.assertEqual(self.enviar(paciente, borrador["id_actividad"]).status_code, 409)
        self.assertEqual(self.drive.subidas, [])

    def test_fichas_abiertas_aparecen_en_el_calendario_del_inicio(self):
        especialista = self.especialista()
        taller = self.crear_taller(especialista)
        with connection() as conn:
            hoy = conn.execute("SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Mazatlan')::date AS hoy").fetchone()["hoy"]
        abiertas = {}
        for tipo in ("Actividad", "Autoevaluación", "Chat"):
            borrador = self.crear_actividad(especialista, taller["id"], titulo=f"Ficha {tipo}", tipo=tipo)
            self.assertIsNone(borrador["activada_en"], "un borrador no tiene día de apertura")
            respuesta = self.client.patch(f"/api/v1/activities/{borrador['id_actividad']}",
                                          json={"estado": "Activa"}, headers=self.auth(especialista))
            self.assertEqual(respuesta.status_code, 200, respuesta.text)
            self.assertEqual(str(respuesta.json()["activada_en"]), str(hoy))
            abiertas[tipo] = respuesta.json()["id_actividad"]
        paciente = self.paciente()
        self.assertEqual(self.inscribir(especialista, taller["id"]).status_code, 200)
        calendario = self.client.get(f"/api/v1/actividades/calendario?desde={hoy}&hasta={hoy}",
                                     headers=self.auth(paciente))
        self.assertEqual(calendario.status_code, 200, calendario.text)
        visibles = [ficha for ficha in calendario.json()["fichas"]
                    if ficha["id_ficha"] in abiertas.values()]
        self.assertEqual({ficha["tipo"] for ficha in visibles}, set(abiertas))
        self.assertTrue(all(str(ficha["fecha"]) == str(hoy) for ficha in visibles))
        self.assertTrue(all(ficha["nombre"] == taller["nombre"] for ficha in visibles))

        oculta = self.client.patch(f"/api/v1/activities/{abiertas['Chat']}",
                                   json={"estado": "Deshabilitada"}, headers=self.auth(especialista))
        self.assertEqual(oculta.status_code, 200, oculta.text)
        self.assertEqual(str(oculta.json()["activada_en"]), str(hoy), "la fecha histórica se conserva")
        calendario = self.client.get(f"/api/v1/actividades/calendario?desde={hoy}&hasta={hoy}",
                                     headers=self.auth(paciente))
        visibles = [ficha for ficha in calendario.json()["fichas"]
                    if ficha["id_ficha"] in abiertas.values()]
        self.assertEqual({ficha["tipo"] for ficha in visibles}, {"Actividad", "Autoevaluación"})

    def test_ficha_entregada_sale_solo_del_calendario_de_quien_la_envio(self):
        especialista, taller, actividad, paciente = self.flujo()
        with connection() as conn:
            hoy = conn.execute("SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Mazatlan')::date AS hoy").fetchone()["hoy"]
        autoevaluacion = self.crear_actividad(especialista, taller["id"], titulo="Autoevaluación del plato",
                                             tipo="Autoevaluación", permite_archivo=True)
        activa = self.client.patch(f"/api/v1/activities/{autoevaluacion['id_actividad']}",
                                   json={"estado": "Activa"}, headers=self.auth(especialista))
        self.assertEqual(activa.status_code, 200, activa.text)
        fichas = (actividad["id_actividad"], activa.json()["id_actividad"])
        otra = self.paciente("Paciente Fuera")
        correo_otra = self.correo
        self.assertEqual(self.inscribir(especialista, taller["id"], correo_otra).status_code, 200)

        def visibles(token):
            respuesta = self.client.get(f"/api/v1/actividades/calendario?desde={hoy}&hasta={hoy}",
                                        headers=self.auth(token))
            self.assertEqual(respuesta.status_code, 200, respuesta.text)
            return {ficha["id_ficha"] for ficha in respuesta.json()["fichas"]}

        for id_ficha in fichas:
            for token in (paciente, especialista, otra):
                self.assertIn(id_ficha, visibles(token), "antes de enviar, la ficha está abierta")
            ids_envio = []
            for numero in (1, 2):
                envio = self.enviar(paciente, id_ficha,
                                    nombre=f"evidencia-{id_ficha}-{numero}.png")
                self.assertEqual(envio.status_code, 200, envio.text)
                ids_envio.append(envio.json()["id"])
            self.assertNotIn(id_ficha, visibles(paciente), "entregada: oculta para su paciente")
            self.assertIn(id_ficha, visibles(especialista), "la profesional sigue viéndola")
            self.assertIn(id_ficha, visibles(otra), "otra participante sigue viéndola")
            for posicion, id_evidencia in enumerate(ids_envio):
                borra = self.client.delete(f"/api/v1/activities/{id_ficha}/evidencias/{id_evidencia}",
                                           headers=self.auth(paciente))
                self.assertEqual(borra.status_code, 200, borra.text)
                if posicion < len(ids_envio) - 1:
                    self.assertNotIn(id_ficha, visibles(paciente), "aún queda otra evidencia")
            self.assertIn(id_ficha, visibles(paciente), "sin envíos, vuelve a aparecer")

    def test_calendario_excluye_talleres_cerrados_y_las_fichas_llevan_id_taller(self):
        especialista = self.especialista()
        with connection() as conn:
            hoy = conn.execute("SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Mazatlan')::date AS hoy").fetchone()["hoy"]
        taller = self.crear_taller(especialista, fecha_inicio=str(hoy), fecha_fin=str(hoy), modalidad="En línea")
        borrador = self.crear_actividad(especialista, taller["id"], titulo="Foro del curso", tipo="Chat")
        activa = self.client.patch(f"/api/v1/activities/{borrador['id_actividad']}",
                                   json={"estado": "Activa"}, headers=self.auth(especialista))
        self.assertEqual(activa.status_code, 200, activa.text)
        paciente = self.paciente()
        self.assertEqual(self.inscribir(especialista, taller["id"]).status_code, 200)

        def calendario(token):
            respuesta = self.client.get(f"/api/v1/actividades/calendario?desde={hoy}&hasta={hoy}",
                                        headers=self.auth(token))
            self.assertEqual(respuesta.status_code, 200, respuesta.text)
            return respuesta.json()

        for token in (paciente, especialista):
            datos = calendario(token)
            self.assertIn(taller["id"], [item["id_actividad"] for item in datos["sesiones"]])
            fichas = [item for item in datos["fichas"] if item["id_ficha"] == borrador["id_actividad"]]
            self.assertEqual(len(fichas), 1)
            self.assertEqual(fichas[0]["id_taller"], taller["id"], "la ficha sabe qué curso abrir")

        with connection() as conn:
            conn.execute("UPDATE public.taller SET estado = 'Cerrado' WHERE id_taller = %s", (taller["id"],))
        for token in (paciente, especialista):
            datos = calendario(token)
            self.assertNotIn(taller["id"], [item["id_actividad"] for item in datos["sesiones"]])
            self.assertNotIn(borrador["id_actividad"], [item["id_ficha"] for item in datos["fichas"]])

    def test_sesion_de_actividad_simple_guarda_y_muestra_el_enlace(self):
        especialista = self.especialista()
        with connection() as conn:
            hoy = conn.execute("SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Mazatlan')::date AS hoy").fetchone()["hoy"]
        enlace = "https://meet.google.com/abc-defg-hij"
        taller = self.crear_taller(
            especialista, nombre="Curso con sesión virtual", fecha_inicio=None,
            calendario=[{"fecha": str(hoy), "modalidad": "En línea", "hora": "09:00", "enlace": enlace}],
        )
        self.assertEqual(str(taller["fecha_inicio"]), str(hoy))
        self.assertEqual(taller["numero_sesiones"], 1)
        self.assertEqual(taller["calendario"][0]["enlace"], enlace)

        paciente = self.paciente()
        vista = self.client.get(f"/api/v1/workshops/{taller['id']}/preview", headers=self.auth(paciente))
        self.assertEqual(vista.status_code, 200, vista.text)
        self.assertNotIn("enlace", vista.json()["calendario"][0], "la paciente no ve enlaces en el listado")
        calendario = self.client.get(f"/api/v1/actividades/calendario?desde={hoy}&hasta={hoy}",
                                     headers=self.auth(especialista))
        self.assertEqual(calendario.status_code, 200, calendario.text)
        sesion = next(item for item in calendario.json()["sesiones"] if item["id_actividad"] == taller["id"])
        self.assertEqual(sesion["enlace"], enlace)

    def test_activity_delete_is_blocked_when_evidence_exists(self):
        especialista, taller, actividad, paciente = self.flujo()
        id_actividad = actividad["id_actividad"]
        envio = self.enviar(paciente, id_actividad)
        self.assertEqual(envio.status_code, 200, envio.text)

        # Evidence already sent: deletion is refused and disabling is the way out.
        bloqueo = self.client.delete(f"/api/v1/activities/{id_actividad}", headers=self.auth(especialista))
        self.assertEqual(bloqueo.status_code, 409, bloqueo.text)
        self.assertEqual(self.evidencias(id_actividad), 1)
        self.assertEqual(self.drive.borrados, [])

        limpia = self.crear_actividad(especialista, taller["id"], titulo="Borrador descartable")
        self.assertEqual(self.client.delete(f"/api/v1/activities/{limpia['id_actividad']}").status_code, 401)
        self.assertEqual(self.client.delete(f"/api/v1/activities/{limpia['id_actividad']}",
                                            headers=self.auth(paciente)).status_code, 403)
        borrada = self.client.delete(f"/api/v1/activities/{limpia['id_actividad']}",
                                     headers=self.auth(especialista))
        self.assertEqual(borrada.status_code, 200, borrada.text)
        self.assertEqual(borrada.json(), {"actividad": False, "id": limpia["id_actividad"]})
        self.assertEqual(self.drive.borrados, [])  # it never had a Drive folder
        self.assertEqual(self.client.get(f"/api/v1/activities/{limpia['id_actividad']}/submissions",
                                         headers=self.auth(especialista)).status_code, 404)
        detalle = self.client.get(f"/api/v1/workshops/{taller['id']}", headers=self.auth(especialista)).json()
        self.assertNotIn(limpia["id_actividad"], [a["id_actividad"] for a in detalle["actividades"]])

    def test_support_resources_crud_reaches_drive_without_orphans(self):
        especialista, taller, actividad, paciente = self.flujo()
        id_actividad = actividad["id_actividad"]

        # Only specialists manage resources.
        self.assertEqual(self.client.post(f"/api/v1/activities/{id_actividad}/resources/link",
                                          json={"nombre": "Video", "url": "https://youtu.be/abc12345xyz"},
                                          headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.delete(f"/api/v1/activities/{id_actividad}/resources/1",
                                            headers=self.auth(paciente)).status_code, 403)

        # Only http/https links are accepted.
        for url in ("ftp://nura.com/x", "javascript:alert(1)", "www.youtube.com/watch?v=abc12345xyz"):
            rechazo = self.client.post(f"/api/v1/activities/{id_actividad}/resources/link",
                                       json={"nombre": "Enlace", "url": url}, headers=self.auth(especialista))
            self.assertEqual(rechazo.status_code, 422, rechazo.text)
        self.assertEqual(self.drive.subidas, [])

        enlace = self.client.post(
            f"/api/v1/activities/{id_actividad}/resources/link",
            json={"nombre": "Video: mi plato", "url": "https://www.youtube.com/watch?v=abc12345xyz"},
            headers=self.auth(especialista))
        self.assertEqual(enlace.status_code, 201, enlace.text)
        self.assertEqual(enlace.json()["tipo"], "Enlace")
        self.assertEqual(self.drive.subidas, [])  # links never touch Drive

        archivo = self.client.post(f"/api/v1/activities/{id_actividad}/resources",
                                   files={"archivo": ("guia.pdf", PNG, "application/pdf")},
                                   headers=self.auth(especialista))
        self.assertEqual(archivo.status_code, 201, archivo.text)
        self.assertEqual(archivo.json()["tipo"], "Archivo")
        self.assertIn("drive.google.com", archivo.json()["url"])
        self.assertEqual(len(self.drive.subidas), 1)

        # Wrong file types never reach Drive.
        texto = self.client.post(f"/api/v1/activities/{id_actividad}/resources",
                                 files={"archivo": ("notas.txt", b"hola", "text/plain")},
                                 headers=self.auth(especialista))
        self.assertEqual(texto.status_code, 422, texto.text)
        self.assertEqual(len(self.drive.subidas), 1)

        # The enrolled patient sees both resources inside the workshop detail.
        detalle = self.client.get(f"/api/v1/workshops/{taller['id']}", headers=self.auth(paciente)).json()
        recursos = detalle["actividades"][0]["recursos"]
        self.assertEqual({recurso["tipo"] for recurso in recursos}, {"Enlace", "Archivo"})
        id_recurso = next(recurso["id_recurso"] for recurso in recursos if recurso["tipo"] == "Archivo")

        # Deleting a file resource removes it from Drive first, then from the database.
        borra = self.client.delete(f"/api/v1/activities/{id_actividad}/resources/{id_recurso}",
                                   headers=self.auth(especialista))
        self.assertEqual(borra.status_code, 200, borra.text)
        self.assertEqual(len(self.drive.borrados), 1)
        self.assertEqual(self.client.delete(f"/api/v1/activities/{id_actividad}/resources/999999",
                                            headers=self.auth(especialista)).status_code, 404)

        # A second file stays inside the activity folder on purpose.
        otro = self.client.post(f"/api/v1/activities/{id_actividad}/resources",
                                files={"archivo": ("plato.png", PNG, "image/png")},
                                headers=self.auth(especialista))
        self.assertEqual(otro.status_code, 201, otro.text)
        with connection() as conn:
            id_otro = conn.execute(
                "SELECT drive_file_id FROM public.taller_recurso WHERE id_recurso = %s",
                (otro.json()["id_recurso"],)).fetchone()["drive_file_id"]

        # Deleting the activity deletes its folder, and the folder takes its files
        # with it (Drive cascades): nothing survives on either side.
        borrada = self.client.delete(f"/api/v1/activities/{id_actividad}", headers=self.auth(especialista))
        self.assertEqual(borrada.status_code, 200, borrada.text)
        self.assertEqual(len(self.drive.borrados), 3)  # earlier file + folder + file inside it
        self.assertIn(id_otro, self.drive.borrados)
        with connection() as conn:
            quedan = conn.execute("SELECT count(*) AS n FROM public.taller_recurso WHERE id_actividad = %s",
                                  (id_actividad,)).fetchone()["n"]
        self.assertEqual(quedan, 0)

    def test_evidence_comment_edit_and_delete_by_owner(self):
        """The patient fixes or removes her own mistaken upload; nobody else can."""
        especialista, taller, actividad, paciente = self.flujo()
        id_actividad = actividad["id_actividad"]
        envio = self.enviar(paciente, id_actividad, comentario="Con prisa")
        self.assertEqual(envio.status_code, 200, envio.text)
        id_evidencia = envio.json()["id"]
        url = f"/api/v1/activities/{id_actividad}/evidencias/{id_evidencia}"

        # Preview proxy: the bytes travel with the JWT; owner and specialist only.
        fuera = self.paciente("Paciente Fuera")
        for token, esperado in ((paciente, 200), (especialista, 200), (fuera, 404)):
            archivo = self.client.get(url + "/archivo", headers=self.auth(token))
            self.assertEqual(archivo.status_code, esperado, archivo.text)
        propio = self.client.get(url + "/archivo", headers=self.auth(paciente))
        self.assertEqual(propio.headers["content-type"], "image/png")
        self.assertEqual(propio.content, PNG)
        self.assertEqual(self.client.get(url + "/archivo").status_code, 401)

        # Comment edits belong to the owner alone.
        ajeno = self.client.patch(url, json={"comentario": "x"}, headers=self.auth(especialista))
        self.assertEqual(ajeno.status_code, 403, ajeno.text)
        ajeno = self.client.patch(url, json={"comentario": "x"}, headers=self.auth(fuera))
        self.assertEqual(ajeno.status_code, 404, ajeno.text)
        self.assertEqual(self.client.patch(url, json={}, headers=self.auth(paciente)).status_code, 422)
        editado = self.client.patch(url, json={"comentario": "Me sentí bien al prepararla."},
                                    headers=self.auth(paciente))
        self.assertEqual(editado.status_code, 200, editado.text)
        self.assertEqual(editado.json()["comentario"], "Me sentí bien al prepararla.")
        detalle = self.client.get(f"/api/v1/workshops/{taller['id']}", headers=self.auth(paciente)).json()
        mis_envios = detalle["actividades"][0]["mis_envios"]
        self.assertEqual(mis_envios[0]["comentario"], "Me sentí bien al prepararla.")
        self.assertEqual(mis_envios[0]["archivo_mime"], "image/png")

        # Deletion: Drive first, owner only, then the row is gone for good.
        self.assertEqual(self.client.delete(url, headers=self.auth(especialista)).status_code, 403)
        self.assertEqual(self.client.delete(url, headers=self.auth(fuera)).status_code, 404)
        self.assertEqual(self.evidencias(id_actividad), 1)
        self.assertEqual(self.drive.borrados, [])
        borra = self.client.delete(url, headers=self.auth(paciente))
        self.assertEqual(borra.status_code, 200, borra.text)
        self.assertEqual(borra.json(), {"evidencia": False, "id": id_evidencia})
        self.assertEqual(len(self.drive.borrados), 1)
        self.assertEqual(self.evidencias(id_actividad), 0)
        self.assertEqual(self.client.delete(url, headers=self.auth(paciente)).status_code, 404)
        self.assertEqual(self.client.get(url + "/archivo", headers=self.auth(paciente)).status_code, 404)
        detalle = self.client.get(f"/api/v1/workshops/{taller['id']}", headers=self.auth(paciente)).json()
        self.assertEqual(detalle["actividades"][0]["mis_envios"], [])

    def test_resource_edit_and_preview_permissions(self):
        """Specialists rename/fix resources; previews go to specialists and enrolled patients."""
        especialista, taller, actividad, paciente = self.flujo()
        id_actividad = actividad["id_actividad"]
        enlace = self.client.post(
            f"/api/v1/activities/{id_actividad}/resources/link",
            json={"nombre": "Video", "url": "https://youtu.be/abc12345xyz"},
            headers=self.auth(especialista))
        self.assertEqual(enlace.status_code, 201, enlace.text)
        archivo = self.client.post(f"/api/v1/activities/{id_actividad}/resources",
                                   files={"archivo": ("guia.png", PNG, "image/png")},
                                   headers=self.auth(especialista))
        self.assertEqual(archivo.status_code, 201, archivo.text)
        id_recurso, id_enlace = archivo.json()["id_recurso"], enlace.json()["id_recurso"]
        url = f"/api/v1/activities/{id_actividad}/resources/{id_recurso}"

        # Only specialists edit; the enrolled patient always gets 403.
        self.assertEqual(self.client.patch(url, json={"nombre": "Nuevo nombre"},
                                           headers=self.auth(paciente)).status_code, 403)
        self.assertEqual(self.client.patch(f"/api/v1/activities/{id_actividad}/resources/999999",
                                           json={"nombre": "Nuevo"},
                                           headers=self.auth(especialista)).status_code, 404)
        self.assertEqual(self.client.patch(url, json={}, headers=self.auth(especialista)).status_code, 422)
        self.assertEqual(self.client.patch(f"/api/v1/activities/{id_actividad}/resources/{id_enlace}",
                                           json={"url": "javascript:alert(1)"},
                                           headers=self.auth(especialista)).status_code, 422)
        # A file resource never accepts a URL change.
        self.assertEqual(self.client.patch(url, json={"url": "https://nura.com/x"},
                                           headers=self.auth(especialista)).status_code, 422)

        renombrado = self.client.patch(url, json={"nombre": "Guía del plato.png"},
                                       headers=self.auth(especialista))
        self.assertEqual(renombrado.status_code, 200, renombrado.text)
        self.assertEqual(renombrado.json()["nombre"], "Guía del plato.png")
        # The Drive copy follows the new name (best effort, recorded by the fake).
        self.assertEqual(self.drive.renombrados, [(self.drive.ids_archivos[0], "Guía del plato.png")])
        cambiado = self.client.patch(f"/api/v1/activities/{id_actividad}/resources/{id_enlace}",
                                     json={"nombre": "Video guía", "url": "https://vimeo.com/123456789"},
                                     headers=self.auth(especialista))
        self.assertEqual(cambiado.status_code, 200, cambiado.text)
        self.assertEqual(cambiado.json()["url"], "https://vimeo.com/123456789")
        self.assertEqual(len(self.drive.renombrados), 1)  # links never touch Drive

        # Preview proxy: specialist and enrolled patient see it; outsiders get 404.
        fuera = self.paciente("Paciente Ajena")
        for token, esperado in ((especialista, 200), (paciente, 200), (fuera, 404)):
            vista = self.client.get(url + "/archivo", headers=self.auth(token))
            self.assertEqual(vista.status_code, esperado, vista.text)
        vista = self.client.get(url + "/archivo", headers=self.auth(especialista))
        self.assertEqual(vista.headers["content-type"], "image/png")
        self.assertEqual(vista.content, PNG)
        # A link resource has no file to stream, and the route requires a session.
        sin_archivo = self.client.get(
            f"/api/v1/activities/{id_actividad}/resources/{id_enlace}/archivo",
            headers=self.auth(especialista))
        self.assertEqual(sin_archivo.status_code, 404, sin_archivo.text)
        self.assertEqual(self.client.get(url + "/archivo").status_code, 401)

    def test_keywords_chips_on_create_edit_and_public_views(self):
        """The old \"tema\" is now up to ten keyword chips, shown in catalog and preview."""
        especialista = self.especialista()
        creado = self.crear_taller(especialista, nombre="Curso con palabras clave",
                                   palabras_clave=["Apetito", "ansiedad", "Comida consciente"])
        self.assertEqual(creado["palabras_clave"], ["Apetito", "ansiedad", "Comida consciente"])
        # The old edition numbering is gone from the payload.
        self.assertNotIn("tema", creado)
        self.assertNotIn("edicion", creado)
        self.assertNotIn("serie", creado)

        # The chips reach the patient catalog.
        paciente = self.paciente()
        catalogo = self.client.get("/api/v1/workshops", headers=self.auth(paciente)).json()
        propio = next(item for item in catalogo if item["id"] == creado["id"])
        self.assertEqual(propio["palabras_clave"], ["Apetito", "ansiedad", "Comida consciente"])

        # And the preview, which is what a not-yet-enrolled patient reads first.
        vista = self.client.get(f"/api/v1/workshops/{creado['id']}/preview", headers=self.auth(paciente))
        self.assertEqual(vista.status_code, 200, vista.text)
        self.assertEqual(vista.json()["palabras_clave"], ["Apetito", "ansiedad", "Comida consciente"])

        # Editing replaces the whole list; duplicates are dropped ignoring case.
        editado = self.client.patch(f"/api/v1/workshops/{creado['id']}",
                                    json={"palabras_clave": [" Sueño ", "sueño", "Rutina"]},
                                    headers=self.auth(especialista))
        self.assertEqual(editado.status_code, 200, editado.text)
        self.assertEqual(editado.json()["palabras_clave"], ["Sueño", "Rutina"])

        # Ten chips is the cap, and each one is capped at thirty characters.
        diez = [f"palabra{n}" for n in range(1, 11)]
        lleno = self.client.patch(f"/api/v1/workshops/{creado['id']}",
                                  json={"palabras_clave": diez}, headers=self.auth(especialista))
        self.assertEqual(lleno.status_code, 200, lleno.text)
        self.assertEqual(lleno.json()["palabras_clave"], diez)
        once = self.client.patch(f"/api/v1/workshops/{creado['id']}",
                                 json={"palabras_clave": diez + ["una más"]},
                                 headers=self.auth(especialista))
        self.assertEqual(once.status_code, 422, once.text)
        larga = self.client.patch(f"/api/v1/workshops/{creado['id']}",
                                  json={"palabras_clave": ["x" * 31]}, headers=self.auth(especialista))
        self.assertEqual(larga.status_code, 422, larga.text)
        # Blanks never become keywords: trimming them leaves the list empty (200, not 422).
        vacias = self.client.patch(f"/api/v1/workshops/{creado['id']}",
                                   json={"palabras_clave": ["   "]}, headers=self.auth(especialista))
        self.assertEqual(vacias.status_code, 200, vacias.text)
        self.assertEqual(vacias.json()["palabras_clave"], [])

    def test_reorder_activities_saves_the_full_list(self):
        """The specialist drops the fichas into their final order (drag & drop or arrows)."""
        especialista = self.especialista()
        taller = self.crear_taller(especialista)
        primera = self.crear_actividad(especialista, taller["id"], titulo="Primera ficha")
        segunda = self.crear_actividad(especialista, taller["id"], titulo="Segunda ficha",
                                       tipo="Contenido")
        tercera = self.crear_actividad(especialista, taller["id"], titulo="Tercera ficha", tipo="Nota")

        def orden_vista(token, ruta=""):
            detalle = self.client.get(f"/api/v1/workshops/{taller['id']}{ruta}",
                                      headers=self.auth(token))
            self.assertEqual(detalle.status_code, 200, detalle.text)
            return [ficha["id_actividad"] for ficha in detalle.json()["actividades"]]

        ids = [primera["id_actividad"], segunda["id_actividad"], tercera["id_actividad"]]
        # New fichas land at the end of the flow.
        self.assertEqual(orden_vista(especialista), ids)

        # The specialist reverses the flow: the complete list of ids, in one shot.
        invertido = [ids[2], ids[1], ids[0]]
        cambio = self.client.put(f"/api/v1/workshops/{taller['id']}/activities/order",
                                 json={"ids": invertido}, headers=self.auth(especialista))
        self.assertEqual(cambio.status_code, 200, cambio.text)
        self.assertEqual(cambio.json()["orden"], invertido)
        self.assertEqual(orden_vista(especialista), invertido)

        # The enrolled patient reads the same order back once the fichas are active.
        paciente = self.paciente()
        self.assertEqual(self.inscribir(especialista, taller["id"]).status_code, 200)
        self.assertEqual(orden_vista(paciente), [])

        # The preview follows the same order for whoever is not in yet.
        for ficha_id in ids:
            habilitada = self.client.patch(f"/api/v1/activities/{ficha_id}",
                                           json={"estado": "Activa", "vista_previa": True},
                                           headers=self.auth(especialista))
            self.assertEqual(habilitada.status_code, 200, habilitada.text)
        self.assertEqual(orden_vista(paciente), invertido)
        previa = self.client.get(f"/api/v1/workshops/{taller['id']}/preview",
                                 headers=self.auth(paciente))
        self.assertEqual([ficha["id_actividad"] for ficha in previa.json()["actividades"]], invertido)

        # A list that does not match the course (stale or someone else's ficha) asks for a reload.
        ajeno = self.client.put(f"/api/v1/workshops/{taller['id']}/activities/order",
                                json={"ids": [ids[0]]}, headers=self.auth(especialista))
        self.assertEqual(ajeno.status_code, 409, ajeno.text)
        repetido = self.client.put(f"/api/v1/workshops/{taller['id']}/activities/order",
                                   json={"ids": [ids[0], ids[0], ids[1], ids[2]]},
                                   headers=self.auth(especialista))
        self.assertEqual(repetido.status_code, 422, repetido.text)
        inexistente = self.client.put("/api/v1/workshops/999999/activities/order",
                                      json={"ids": [1]}, headers=self.auth(especialista))
        self.assertEqual(inexistente.status_code, 404, inexistente.text)
        # A failed save leaves the stored order untouched.
        self.assertEqual(orden_vista(especialista), invertido)

    def test_history_shows_only_workshops_the_patient_enrolled_in(self):
        especialista = self.especialista()
        serie = f"Serie {uuid.uuid4().hex[:6]}"  # unique: the database is shared across tests
        primera = self.crear_taller(especialista, nombre=f"{serie} primera parte",
                                    palabras_clave=[serie])
        segunda = self.crear_taller(especialista, nombre=f"{serie} segunda parte",
                                    palabras_clave=[serie])
        paciente = self.paciente()
        correo_paciente = self.correo
        otra = self.paciente("Otra Paciente")
        correo_otra = self.correo
        self.assertEqual(self.inscribir(especialista, primera["id"], correo_paciente).status_code, 200)
        self.assertEqual(self.inscribir(especialista, segunda["id"], correo_otra).status_code, 200)

        # Both editions finish; each patient keeps only the one she belonged to.
        with connection() as conn:
            conn.execute("UPDATE public.taller SET estado = 'Cerrado' WHERE id_taller IN (%s, %s)",
                         (primera["id"], segunda["id"]))

        # The shared catalog may hold other courses: only these two editions are checked.
        lista = self.client.get("/api/v1/workshops", headers=self.auth(paciente)).json()
        propios = [item for item in lista if item["id"] in (primera["id"], segunda["id"])]
        self.assertEqual([item["id"] for item in propios], [primera["id"]])
        self.assertEqual(propios[0]["estado"], "Cerrado")
        self.assertEqual(propios[0]["palabras_clave"], [serie])
        # Never enrolled in the second edition: it does not exist for her.
        self.assertEqual(self.client.get(f"/api/v1/workshops/{segunda['id']}",
                                         headers=self.auth(paciente)).status_code, 404)
        # The finished workshop stays readable as future feedback.
        detalle = self.client.get(f"/api/v1/workshops/{primera['id']}", headers=self.auth(paciente))
        self.assertEqual(detalle.status_code, 200, detalle.text)

    def test_preview_shows_only_active_preview_fichas(self):
        especialista = self.especialista()
        taller = self.crear_taller(especialista)
        bienvenida = self.crear_actividad(especialista, taller["id"], titulo="Te damos la bienvenida",
                                          tipo="Bienvenida")
        contenido = self.crear_actividad(especialista, taller["id"], titulo="Qué es comer consciente",
                                         tipo="Contenido", vista_previa=True)
        nota = self.crear_actividad(especialista, taller["id"], titulo="Nota interna", tipo="Nota")
        practica = self.crear_actividad(especialista, taller["id"])

        # Preview defaults: on for Bienvenida/Título, off for the rest (and no uploads outside evidence).
        self.assertTrue(bienvenida["vista_previa"])
        self.assertTrue(contenido["vista_previa"])
        self.assertFalse(nota["vista_previa"])
        self.assertFalse(practica["vista_previa"])
        self.assertTrue(practica["permite_archivo"])
        self.assertFalse(nota["permite_archivo"])
        # An unknown type is rejected outright.
        rara = self.client.post(f"/api/v1/workshops/{taller['id']}/activities",
                                json={"titulo": "Recordatorio", "tipo": "Recordatorio"},
                                headers=self.auth(especialista))
        self.assertEqual(rara.status_code, 422, rara.text)

        # Enable two fichas; the Nota stays draft and the practice has no preview flag.
        for ficha in (bienvenida, contenido, practica):
            activa = self.client.patch(f"/api/v1/activities/{ficha['id_actividad']}",
                                       json={"estado": "Activa"}, headers=self.auth(especialista))
            self.assertEqual(activa.status_code, 200, activa.text)

        paciente = self.paciente()
        previa = self.client.get(f"/api/v1/workshops/{taller['id']}/preview", headers=self.auth(paciente))
        self.assertEqual(previa.status_code, 200, previa.text)
        cuerpo = previa.json()
        self.assertEqual([f["id_actividad"] for f in cuerpo["actividades"]],
                         [bienvenida["id_actividad"], contenido["id_actividad"]])
        # A preview never leaks participants, requests or other people's evidence.
        self.assertNotIn("participantes", cuerpo)
        self.assertNotIn("solicitudes", cuerpo)
        self.assertFalse(cuerpo["inscrito"])

        # The specialist gets the exact view her patients would (drafts and non-preview stay out).
        esp = self.client.get(f"/api/v1/workshops/{taller['id']}/preview", headers=self.auth(especialista))
        self.assertEqual(esp.status_code, 200, esp.text)
        self.assertEqual([f["id_actividad"] for f in esp.json()["actividades"]],
                         [bienvenida["id_actividad"], contenido["id_actividad"]])

        # A draft workshop never previews for a patient, request or no request.
        borrador = self.crear_taller(especialista, estado="Borrador")
        self.assertEqual(self.client.get(f"/api/v1/workshops/{borrador['id']}/preview",
                                         headers=self.auth(paciente)).status_code, 404)
        self.assertEqual(self.client.get(f"/api/v1/workshops/999999/preview",
                                         headers=self.auth(paciente)).status_code, 404)

    def test_only_activity_fichas_accept_evidence(self):
        especialista, taller, actividad, paciente = self.flujo()
        nota = self.crear_actividad(especialista, taller["id"], titulo="Nota del curso", tipo="Nota",
                                    estado="Activa")
        self.assertFalse(nota["permite_archivo"])
        # The payload cannot sneak uploads into a ficha that never takes them.
        self.assertEqual(self.enviar(paciente, nota["id_actividad"]).status_code, 409)
        self.assertEqual(self.evidencias(nota["id_actividad"]), 0)
        self.assertEqual(self.drive.subidas, [])

        # Changing the type of an evidence ficha closes its uploads at once.
        cambiada = self.client.patch(f"/api/v1/activities/{actividad['id_actividad']}",
                                     json={"tipo": "Contenido"}, headers=self.auth(especialista))
        self.assertEqual(cambiada.status_code, 200, cambiada.text)
        self.assertFalse(cambiada.json()["permite_archivo"])
        self.assertEqual(self.enviar(paciente, actividad["id_actividad"]).status_code, 409)
        self.assertEqual(self.drive.subidas, [])
        # Returning to an evidence type keeps uploads off until the specialist enables them.
        vuelta = self.client.patch(f"/api/v1/activities/{actividad['id_actividad']}",
                                   json={"tipo": "Actividad"}, headers=self.auth(especialista))
        self.assertEqual(vuelta.status_code, 200, vuelta.text)
        self.assertFalse(vuelta.json()["permite_archivo"])
        activa = self.client.patch(f"/api/v1/activities/{actividad['id_actividad']}",
                                   json={"permite_archivo": True}, headers=self.auth(especialista))
        self.assertEqual(activa.json()["permite_archivo"], True)

        # Autoevaluación keeps accepting evidence as before.
        auto = self.crear_actividad(especialista, taller["id"], titulo="Autoevaluación final",
                                    tipo="Autoevaluación", estado="Activa")
        self.assertEqual(self.enviar(paciente, auto["id_actividad"]).status_code, 200)
        self.assertEqual(self.evidencias(auto["id_actividad"]), 1)

    def test_chat_comments_lifecycle_and_roles(self):
        especialista, taller, _, paciente = self.flujo()
        chat = self.crear_actividad(especialista, taller["id"], titulo="Dudas del tema", tipo="Chat",
                                    estado="Activa")
        sin_chat = self.crear_actividad(especialista, taller["id"], titulo="Conceptos", tipo="Contenido",
                                        estado="Activa")
        id_chat = chat["id_actividad"]

        def ruta(id_comentario=None):
            base = f"/api/v1/activities/{id_chat}/comments"
            return base if id_comentario is None else f"{base}/{id_comentario}"

        # Comments live in Chat fichas only.
        self.assertEqual(self.client.get(f"/api/v1/activities/{sin_chat['id_actividad']}/comments",
                                         headers=self.auth(paciente)).status_code, 409)
        self.assertEqual(self.client.post(f"/api/v1/activities/{sin_chat['id_actividad']}/comments",
                                          json={"texto": "Hola"}, headers=self.auth(paciente)).status_code, 409)

        # Blank text is rejected; the enrolled patient writes and reads her thread back.
        self.assertEqual(self.client.post(ruta(), json={"texto": "   "},
                                          headers=self.auth(paciente)).status_code, 422)
        primero = self.client.post(ruta(), json={"texto": "¿Cuánto tiempo tengo para la práctica?"},
                                   headers=self.auth(paciente))
        self.assertEqual(primero.status_code, 201, primero.text)
        self.assertTrue(primero.json()["propio"])
        self.assertEqual(primero.json()["autor"], "Paciente Demo")
        self.client.post(ruta(), json={"texto": "Ya la terminé, gracias."}, headers=self.auth(paciente))
        hilo = self.client.get(ruta(), headers=self.auth(paciente))
        self.assertEqual(hilo.status_code, 200, hilo.text)
        self.assertEqual([c["texto"] for c in hilo.json()],
                         ["¿Cuánto tiempo tengo para la práctica?", "Ya la terminé, gracias."])
        self.assertTrue(all(c["propio"] for c in hilo.json()))

        # The specialist moderates (and reads) but never writes her own course chat.
        self.assertEqual(self.client.post(ruta(), json={"texto": "Yo también opino"},
                                          headers=self.auth(especialista)).status_code, 403)
        vista_esp = self.client.get(ruta(), headers=self.auth(especialista))
        self.assertEqual(vista_esp.status_code, 200, vista_esp.text)
        self.assertTrue(all(not c["propio"] for c in vista_esp.json()))

        # Someone outside the course sees nothing and writes nothing.
        fuera = self.paciente("Paciente de Paso")
        self.assertEqual(self.client.get(ruta(), headers=self.auth(fuera)).status_code, 404)
        self.assertEqual(self.client.post(ruta(), json={"texto": "Me colo"},
                                          headers=self.auth(fuera)).status_code, 403)
        id_primero = primero.json()["id_comentario"]
        self.assertEqual(self.client.patch(ruta(id_primero), json={"texto": "Editada"},
                                           headers=self.auth(fuera)).status_code, 403)
        self.assertEqual(self.client.delete(ruta(id_primero),
                                            headers=self.auth(fuera)).status_code, 403)

        # The author edits her own message; nobody else can.
        editada = self.client.patch(ruta(id_primero), json={"texto": "¿Cuánto tiempo tengo?"},
                                    headers=self.auth(paciente))
        self.assertEqual(editada.status_code, 200, editada.text)
        self.assertEqual(editada.json()["texto"], "¿Cuánto tiempo tengo?")
        self.assertIsNotNone(editada.json()["actualizada_en"])
        self.assertEqual(self.client.patch(ruta(id_primero), json={"texto": "   "},
                                           headers=self.auth(paciente)).status_code, 422)
        self.assertEqual(self.client.patch(ruta(999999), json={"texto": "Nada"},
                                           headers=self.auth(paciente)).status_code, 404)

        # The specialist removes any message; the author removes her own.
        borrado_esp = self.client.delete(ruta(id_primero), headers=self.auth(especialista))
        self.assertEqual(borrado_esp.status_code, 200, borrado_esp.text)
        self.assertEqual(len(self.client.get(ruta(), headers=self.auth(paciente)).json()), 1)
        id_segundo = self.client.get(ruta(), headers=self.auth(paciente)).json()[0]["id_comentario"]
        self.assertEqual(self.client.delete(ruta(id_segundo),
                                            headers=self.auth(paciente)).status_code, 200)
        self.assertEqual(self.client.get(ruta(), headers=self.auth(paciente)).json(), [])
        self.assertEqual(self.client.delete(ruta(id_segundo),
                                            headers=self.auth(paciente)).status_code, 404)

    def test_chat_stays_read_only_outside_the_active_course(self):
        especialista = self.especialista()
        taller = self.crear_taller(especialista)
        pendiente = self.paciente("Paciente Pendiente")
        chat = self.crear_actividad(especialista, taller["id"], titulo="Chat del curso", tipo="Chat",
                                    estado="Activa")
        borrador = self.crear_actividad(especialista, taller["id"], titulo="Chat oculto", tipo="Chat")
        id_chat = chat["id_actividad"]

        # A pending request is not a seat: she cannot read nor write the chat yet.
        self.assertEqual(self.solicitar(taller["id"]).status_code, 201)
        self.assertEqual(self.client.get(f"/api/v1/activities/{id_chat}/comments",
                                         headers=self.auth(pendiente)).status_code, 404)
        self.assertEqual(self.client.post(f"/api/v1/activities/{id_chat}/comments",
                                          json={"texto": "Hola"}, headers=self.auth(pendiente)).status_code, 403)
        self.assertEqual(self.inscribir(especialista, taller["id"]).status_code, 200)
        self.assertEqual(self.client.post(f"/api/v1/activities/{id_chat}/comments",
                                          json={"texto": "Ya entré"}, headers=self.auth(pendiente)).status_code, 201)

        # Draft fichas stay invisible (404) even for the enrolled patient.
        self.assertEqual(self.client.get(f"/api/v1/activities/{borrador['id_actividad']}/comments",
                                         headers=self.auth(pendiente)).status_code, 404)
        self.assertEqual(self.client.post(f"/api/v1/activities/{borrador['id_actividad']}/comments",
                                          json={"texto": "Hola"}, headers=self.auth(pendiente)).status_code, 404)

        # A finished course freezes the conversation and keeps it readable.
        with connection() as conn:
            conn.execute("UPDATE public.taller SET estado = 'Cerrado' WHERE id_taller = %s", (taller["id"],))
        cerrado = self.client.post(f"/api/v1/activities/{id_chat}/comments",
                                   json={"texto": "Una más"}, headers=self.auth(pendiente))
        self.assertEqual(cerrado.status_code, 409, cerrado.text)
        self.assertEqual(self.client.get(f"/api/v1/activities/{id_chat}/comments",
                                         headers=self.auth(pendiente)).status_code, 200)
        # The course is frozen: neither the author nor the specialist edits or removes messages.
        id_mensaje = self.client.get(f"/api/v1/activities/{id_chat}/comments",
                                     headers=self.auth(pendiente)).json()[0]["id_comentario"]
        self.assertEqual(self.client.patch(f"/api/v1/activities/{id_chat}/comments/{id_mensaje}",
                                           json={"texto": "Edito al historial"},
                                           headers=self.auth(pendiente)).status_code, 409)
        self.assertEqual(self.client.delete(f"/api/v1/activities/{id_chat}/comments/{id_mensaje}",
                                            headers=self.auth(pendiente)).status_code, 409)

        # The closed course is frozen: the ficha (and its conversation) can no longer be deleted.
        respuesta = self.client.delete(f"/api/v1/activities/{id_chat}", headers=self.auth(especialista))
        self.assertEqual(respuesta.status_code, 409, respuesta.text)
        with connection() as conn:
            restantes = conn.execute("SELECT count(*) AS n FROM public.taller_comentario "
                                     "WHERE id_actividad = %s", (id_chat,)).fetchone()["n"]
        self.assertEqual(restantes, 1)

    def test_patient_account_must_be_linked_to_google(self):
        """Activities and resources are shared by Google email, so an enrolled patient
        needs her NURA account linked to Google; the API explains how to fix it."""
        especialista = self.especialista()
        taller = self.crear_taller(especialista, estado="Publicado")
        ficha = self.crear_actividad(especialista, taller["id"], estado="Activa")
        paciente = self.paciente()
        self.assertEqual(self.inscribir(especialista, taller["id"]).status_code, 200)
        with connection() as conn:
            conn.execute("DELETE FROM public.cuenta_social WHERE id_usuario = %s",
                         (self.id_paciente(),))
        detalle = self.client.get(f"/api/v1/workshops/{taller['id']}", headers=self.auth(paciente))
        self.assertEqual(detalle.status_code, 403, detalle.text)
        self.assertIn("Google", detalle.json()["detail"])
        envio = self.enviar(paciente, ficha["id_actividad"])
        self.assertEqual(envio.status_code, 403, envio.text)
        # Salvaguarda: sin GOOGLE_CLIENT_ID no habría forma de vincular y el requisito no aplica.
        with patch.dict(os.environ, {"GOOGLE_CLIENT_ID": ""}):
            detalle = self.client.get(f"/api/v1/workshops/{taller['id']}", headers=self.auth(paciente))
            self.assertEqual(detalle.status_code, 200, detalle.text)

    def test_dossier_export_documents_and_rewrites_one_file(self):
        """The audit PDF lives in the course folder, is rewritten in place (same file id)
        by mutations and by the manual button, works on closed courses and never leaks
        sharing permissions. A duplicated edition starts without a dossier."""
        especialista = self.especialista()
        taller = self.crear_taller(especialista, estado="Publicado", nombre="Dossier Demo")
        self.crear_actividad(especialista, taller["id"], estado="Activa")
        paciente = self.paciente()
        self.assertEqual(self.inscribir(especialista, taller["id"]).status_code, 200)

        # Mutations regenerate the dossier automatically: the ficha created one upload.
        subidas = [d for d in self.drive.dossieres if d[0] == "subida"]
        self.assertEqual(len(subidas), 1, self.drive.dossieres)
        id_archivo = subidas[0][1]
        documento = dict(self.drive.dossier_bytes)[id_archivo]
        self.assertTrue(documento.startswith(b"%PDF"), "El dossier debe ser un PDF")
        with connection() as conn:
            fila = conn.execute("SELECT export_drive_file_id, export_generada_en "
                                "FROM public.taller WHERE id_taller = %s", (taller["id"],)).fetchone()
        self.assertEqual(fila["export_drive_file_id"], id_archivo)
        self.assertIsNotNone(fila["export_generada_en"])

        # Manual export: no new file, the same one is rewritten in place.
        antes = len(self.drive.dossieres)
        exportado = self.client.post(f"/api/v1/workshops/{taller['id']}/dossier", headers=self.auth(especialista))
        self.assertEqual(exportado.status_code, 200, exportado.text)
        resultado = exportado.json()
        self.assertEqual(resultado["dossier"], f"https://drive.google.com/file/d/{id_archivo}/view")
        self.assertEqual(self.drive.dossieres[antes][0], "reescritura")
        self.assertEqual(self.drive.dossieres[antes][1], id_archivo)
        # The audit document contains personal data: it never gets sharing permissions.
        self.assertNotIn(id_archivo, self.drive.publicos)
        self.assertNotIn(id_archivo, [c[0] for c in self.drive.correos])
        # The specialist's detail shows the dossier state; the patient never sees it.
        detalle = self.client.get(f"/api/v1/workshops/{taller['id']}", headers=self.auth(especialista)).json()
        self.assertEqual(detalle["dossier"], resultado["dossier"])
        self.assertIsNotNone(detalle["dossier_generada_en"])
        prohibido = self.client.get(f"/api/v1/workshops/{taller['id']}", headers=self.auth(paciente))
        self.assertNotIn("dossier", prohibido.json())
        self.assertEqual(self.client.post(f"/api/v1/workshops/{taller['id']}/dossier",
                                          headers=self.auth(paciente)).status_code, 403)

        # A closed course stays exportable: the freeze blocks edits, not audits.
        cierre = self.client.patch(f"/api/v1/workshops/{taller['id']}",
                                   json={"estado": "Cerrado"}, headers=self.auth(especialista))
        self.assertEqual(cierre.status_code, 200, cierre.text)
        exportado_cerrado = self.client.post(f"/api/v1/workshops/{taller['id']}/dossier",
                                             headers=self.auth(especialista))
        self.assertEqual(exportado_cerrado.status_code, 200, exportado_cerrado.text)
        self.assertEqual(self.drive.dossieres[-1][1], id_archivo)  # still the same file

        # A duplicated edition starts clean: no dossier, no folder, no file id.
        duplicada = self.client.post(f"/api/v1/workshops/{taller['id']}/edicion", headers=self.auth(especialista))
        self.assertEqual(duplicada.status_code, 201, duplicada.text)
        with connection() as conn:
            fila = conn.execute("SELECT export_drive_file_id, export_generada_en, carpeta_drive_id "
                                "FROM public.taller WHERE id_taller = %s",
                                (duplicada.json()["id_taller"],)).fetchone()
        self.assertIsNone(fila["export_drive_file_id"])
        self.assertIsNone(fila["export_generada_en"])
        self.assertIsNone(fila["carpeta_drive_id"])


    def test_delete_course_permissions_and_content(self):
        specialist = self.especialista()
        course = self.crear_taller(specialist)
        activity = self.crear_actividad(specialist, course['id'])
        patient = self.paciente()
        path = f"/api/v1/workshops/{course['id']}"
        self.assertEqual(self.client.delete(path).status_code, 401)
        self.assertEqual(self.client.delete(path, headers=self.auth(patient)).status_code, 403)
        resource = self.client.post(f"/api/v1/activities/{activity['id_actividad']}/resources/link",
            json={'nombre':'Guia','url':'https://example.com/guia'}, headers=self.auth(specialist))
        self.assertEqual(resource.status_code, 201, resource.text)
        before_drive = list(self.drive.borrados)
        deleted = self.client.delete(path, headers=self.auth(specialist))
        self.assertEqual(deleted.status_code, 200, deleted.text)
        self.assertEqual(deleted.json(), {'eliminado':True,'id':course['id']})
        self.assertEqual(self.client.get(path, headers=self.auth(specialist)).status_code, 404)
        self.assertEqual(self.client.delete(path, headers=self.auth(specialist)).status_code, 404)
        self.assertEqual(self.drive.borrados, before_drive)
        with connection() as conn:
            self.assertEqual(conn.execute('SELECT count(*) AS n FROM taller_actividad WHERE id_taller=%s', (course['id'],)).fetchone()['n'],0)
            self.assertEqual(conn.execute('SELECT count(*) AS n FROM taller_recurso WHERE id_actividad=%s', (activity['id_actividad'],)).fetchone()['n'],0)

    def test_delete_course_preserves_requests_payment_and_evidence(self):
        specialist, course, activity, patient = self.flujo()
        path = f"/api/v1/workshops/{course['id']}"
        for state in ['Pendiente','Aceptada','Rechazada']:
            with connection() as conn:
                conn.execute('UPDATE taller_inscripcion SET estado=%s, precio_reservado_centavos=10000 WHERE id_taller=%s', (state,course['id']))
            response = self.client.delete(path, headers=self.auth(specialist))
            self.assertEqual(response.status_code, 409, response.text)
        with connection() as conn:
            conn.execute("UPDATE taller_inscripcion SET estado='Aceptada' WHERE id_taller=%s", (course['id'],))
        self.assertEqual(self.enviar(patient, activity['id_actividad']).status_code, 200)
        self.assertEqual(self.client.delete(path+f"/participants/{self.id_paciente()}", headers=self.auth(specialist)).status_code,200)
        response = self.client.delete(path, headers=self.auth(specialist))
        self.assertEqual(response.status_code,409,response.text)
        self.assertEqual(self.client.get(path, headers=self.auth(specialist)).status_code,200)

    def test_delete_course_allows_clean_rejections_only(self):
        specialist = self.especialista()
        course = self.crear_taller(specialist)
        self.crear_actividad(specialist,course['id'])
        self.paciente()
        self.assertEqual(self.solicitar(course['id']).status_code,201)
        self.assertEqual(self.decide(specialist,course['id'],self.id_paciente(),'rechazar').status_code,200)
        response=self.client.delete(f"/api/v1/workshops/{course['id']}",headers=self.auth(specialist))
        self.assertEqual(response.status_code,200,response.text)
        with connection() as conn:
            self.assertEqual(conn.execute('SELECT count(*) AS n FROM taller_inscripcion WHERE id_taller=%s',(course['id'],)).fetchone()['n'],0)

    def test_delete_course_rejection_with_payment_traces_is_protected(self):
        from datetime import datetime,timezone
        specialist=self.especialista()
        course=self.crear_taller(specialist)
        self.paciente()
        patient_id=self.id_paciente()
        self.assertEqual(self.solicitar(course['id']).status_code,201)
        self.assertEqual(self.decide(specialist,course['id'],patient_id,'rechazar').status_code,200)
        traces={'inscrita_por':patient_id,'precio_reservado_centavos':15000,
                'reserva_pago_hasta':datetime.now(timezone.utc),'pago_desde':datetime.now(timezone.utc),
                'comprobante_estado':'confirmado','comprobante_archivo':b'fake',
                'comprobante_nombre':'ejemplo.pdf','comprobante_mime':'application/pdf',
                'comprobante_en':datetime.now(timezone.utc),'comprobante_motivo':'Revisado',
                'comprobante_version':1}
        for column,value in traces.items():
            with self.subTest(column=column):
                with connection() as conn:
                    conn.execute(f'UPDATE taller_inscripcion SET {column}=%s WHERE id_taller=%s',(value,course['id']))
                response=self.client.delete(f"/api/v1/workshops/{course['id']}",headers=self.auth(specialist))
                self.assertEqual(response.status_code,409,response.text)
                with connection() as conn:
                    conn.execute(f'UPDATE taller_inscripcion SET {column}=%s WHERE id_taller=%s',(0 if column=='comprobante_version' else None,course['id']))
        self.assertEqual(self.client.delete(f"/api/v1/workshops/{course['id']}",headers=self.auth(specialist)).status_code,200)

    def test_enrolled_patient_sees_active_preview_and_private_fichas(self):
        specialist,course,private,patient=self.flujo()
        preview=self.crear_actividad(specialist,course['id'],titulo='Practica publica',tipo='Actividad',vista_previa=True,estado='Activa')
        draft=self.crear_actividad(specialist,course['id'],titulo='Nota en borrador',tipo='Nota',estado='Borrador')
        response=self.client.get(f"/api/v1/workshops/{course['id']}",headers=self.auth(patient))
        self.assertEqual(response.status_code,200,response.text)
        visible=[x['id_actividad'] for x in response.json()['actividades']]
        self.assertIn(private['id_actividad'],visible)
        self.assertIn(preview['id_actividad'],visible)
        self.assertNotIn(draft['id_actividad'],visible)

    def test_delete_course_allows_past_reminders(self):
        specialist=self.especialista()
        course=self.crear_taller(specialist)
        self.paciente()
        with connection() as conn:
            conn.execute("CREATE TABLE IF NOT EXISTS taller_recordatorio (id_taller bigint REFERENCES taller(id_taller) ON DELETE CASCADE, id_paciente bigint REFERENCES usuario(id_usuario), inicio timestamptz NOT NULL, enviado_en timestamptz DEFAULT now(), estado text DEFAULT 'enviado', PRIMARY KEY(id_taller,id_paciente,inicio))")
            conn.execute("INSERT INTO taller_recordatorio(id_taller,id_paciente,inicio) VALUES(%s,%s,now()-interval '1 day')",(course['id'],self.id_paciente()))
        response=self.client.delete(f"/api/v1/workshops/{course['id']}",headers=self.auth(specialist))
        self.assertEqual(response.status_code,200,response.text)
        with connection() as conn:
            self.assertEqual(conn.execute('SELECT count(*) AS n FROM taller_recordatorio WHERE id_taller=%s',(course['id'],)).fetchone()['n'],0)

    def test_delete_course_preserves_future_reminders(self):
        specialist = self.especialista()
        course = self.crear_taller(specialist)
        self.paciente()
        with connection() as conn:
            conn.execute("CREATE TABLE IF NOT EXISTS taller_recordatorio (id_taller bigint REFERENCES taller(id_taller) ON DELETE CASCADE, id_paciente bigint REFERENCES usuario(id_usuario), inicio timestamptz NOT NULL, enviado_en timestamptz DEFAULT now(), estado text DEFAULT 'enviado', PRIMARY KEY(id_taller,id_paciente,inicio))")
            conn.execute("INSERT INTO taller_recordatorio(id_taller,id_paciente,inicio) VALUES(%s,%s,now()+interval '1 day')",(course['id'],self.id_paciente()))
        response = self.client.delete(f"/api/v1/workshops/{course['id']}",headers=self.auth(specialist))
        self.assertEqual(response.status_code,409,response.text)
        with connection() as conn:
            self.assertEqual(conn.execute('SELECT count(*) AS n FROM taller_recordatorio WHERE id_taller=%s',(course['id'],)).fetchone()['n'],1)

    def test_delete_course_waits_for_concurrent_history(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        specialist = self.especialista()
        self.paciente()
        patient_id = self.id_paciente()
        original = talleres_service._buscar_taller
        for kind in ['solicitud','comentario']:
            course = self.crear_taller(specialist)
            activity = self.crear_actividad(specialist, course['id'],tipo='Chat',permite_archivo=False)
            started = Event()
            def signal(*args, **kwargs):
                started.set()
                return original(*args, **kwargs)
            with connection() as conn:
                if kind == 'solicitud':
                    conn.execute("INSERT INTO taller_inscripcion(id_taller,id_paciente,estado) VALUES(%s,%s,'Pendiente')",(course['id'],patient_id))
                else:
                    conn.execute('INSERT INTO taller_comentario(id_actividad,id_autor,texto) VALUES(%s,%s,%s)',(activity['id_actividad'],patient_id,'Comentario ficticio'))
                with patch.object(talleres_service, '_buscar_taller', side_effect=signal), ThreadPoolExecutor(max_workers=1) as pool:
                    future = pool.submit(self.client.delete,f"/api/v1/workshops/{course['id']}",headers=self.auth(specialist))
                    try:
                        self.assertTrue(started.wait(10))
                        self.assertFalse(future.done())
                    finally:
                        conn.commit()
                    response = future.result(timeout=15)
                self.assertEqual(response.status_code,409,response.text)


if __name__ == "__main__":
    unittest.main()
