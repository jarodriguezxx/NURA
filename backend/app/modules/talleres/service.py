"""Business logic for talleres, actividades, inscripciones and evidencias.

Roles: only specialists (Nutrióloga / Psicóloga) administer workshops; enrolled patients
read them and upload evidence. Files travel straight to Google Drive, and only the secure
webViewLink is stored in PostgreSQL.
"""
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

from fastapi import HTTPException, UploadFile

from ..autenticacion.service import SPECIALIST_TIPOS, authenticated_user_id
from . import drive_service
from .database import connection
from .schemas import (ActividadCreate, ActividadUpdate, EvidenciaUpdate, InscripcionCreate, RecursoCreate,
                      RecursoUpdate, TallerCreate, TallerUpdate)

MAX_BYTES = 10 * 1024 * 1024
CHUNK_BYTES = 1024 * 1024
COMENTARIO_MAX = 2000
EXTENSIONES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".pdf": "application/pdf"}
CAMPOS_TALLER = ("nombre", "descripcion", "tema", "fecha_inicio", "fecha_fin", "modalidad",
                 "cupo_maximo", "estado")
CAMPOS_ACTIVIDAD = ("titulo", "instrucciones", "tipo", "permite_archivo", "estado")

_TALLER_COLUMNS = ("id_taller", "nombre", "descripcion", "tema", "edicion", "fecha_inicio", "fecha_fin",
                   "modalidad", "cupo_maximo", "estado", "carpeta_drive_id", "creada_por", "creada_en")


def _cuenta(credentials):
    user_id = authenticated_user_id(credentials)
    with connection() as conn:
        row = conn.execute(
            "SELECT id_usuario, nombre, correo, tipo FROM public.usuario WHERE id_usuario = %s",
            (user_id,),
        ).fetchone()
    if row is None:
        raise HTTPException(401, "Sesión inválida o expirada", headers={"WWW-Authenticate": "Bearer"})
    return row


def _especialista(credentials):
    row = _cuenta(credentials)
    if str(row["tipo"]).strip().lower() not in SPECIALIST_TIPOS:
        raise HTTPException(403, "Esta sección es solo para las especialistas.")
    return row


def _paciente(credentials):
    row = _cuenta(credentials)
    if str(row["tipo"]).strip().lower() != "paciente":
        raise HTTPException(403, "Esta acción es solo para las participantes del taller.")
    return row


def _serie(tema, edicion):
    """Human label for successive editions: "Alimentación · Edición 2"."""
    if tema and edicion:
        return f"{tema} · Edición {edicion}"
    return None


def _publico(row, extra=None):
    datos = {"id": row["id_taller"], "nombre": row["nombre"], "descripcion": row["descripcion"],
             "tema": row["tema"], "edicion": row["edicion"], "serie": _serie(row["tema"], row["edicion"]),
             "fecha_inicio": row["fecha_inicio"], "fecha_fin": row["fecha_fin"], "modalidad": row["modalidad"],
             "cupo_maximo": row["cupo_maximo"], "estado": row["estado"], "creada_en": row["creada_en"]}
    if extra:
        datos.update(extra)
    return datos


def _buscar_taller(id_taller, conn=None):
    def consulta(cursor):
        return cursor.execute(
            "SELECT %s FROM public.taller WHERE id_taller = %%s" % ", ".join(_TALLER_COLUMNS),
            (id_taller,),
        ).fetchone()

    if conn is not None:
        return consulta(conn)
    with connection() as own:
        row = consulta(own)
    if row is None:
        raise HTTPException(404, "El taller ya no existe.")
    return row


def _buscar_actividad(id_actividad):
    with connection() as conn:
        row = conn.execute(
            "SELECT a.id_actividad, a.id_taller, a.titulo, a.instrucciones, a.tipo, a.permite_archivo, "
            "a.estado, a.carpeta_drive_id, a.creada_en, t.nombre AS taller_nombre, t.estado AS taller_estado, "
            "t.carpeta_drive_id AS taller_carpeta "
            "FROM public.taller_actividad a JOIN public.taller t ON t.id_taller = a.id_taller "
            "WHERE a.id_actividad = %s",
            (id_actividad,),
        ).fetchone()
    if row is None:
        raise HTTPException(404, "La actividad ya no existe.")
    return row


def _edicion(conn, tema):
    """Next edition number for a theme (case-insensitive); None when the workshop has no theme."""
    if not tema:
        return None
    fila = conn.execute(
        "SELECT coalesce(max(edicion), 0) + 1 AS n FROM public.taller WHERE lower(tema) = lower(%s)",
        (tema,),
    ).fetchone()
    return fila["n"]


# ---------------------------------------------------------------- workshops


def list_workshops(credentials, q=None, estado=None):
    """Specialists see every workshop; patients only the published ones they belong to."""
    cuenta = _cuenta(credentials)
    especialista = str(cuenta["tipo"]).strip().lower() in SPECIALIST_TIPOS
    termino = (q or "").strip().lower()
    filtro = f"%{termino}%"
    with connection() as conn:
        if especialista:
            rows = conn.execute(
                "SELECT t.id_taller, t.nombre, t.descripcion, t.tema, t.edicion, t.fecha_inicio, t.fecha_fin, "
                "t.modalidad, t.cupo_maximo, t.estado, t.creada_en, "
                "(SELECT count(*) FROM public.taller_inscripcion i WHERE i.id_taller = t.id_taller) AS inscritas, "
                "(SELECT count(*) FROM public.taller_actividad a WHERE a.id_taller = t.id_taller) AS actividades "
                "FROM public.taller t "
                "WHERE (%s = '' OR lower(t.nombre) LIKE %s OR lower(coalesce(t.descripcion, '')) LIKE %s) "
                "AND (%s::text IS NULL OR t.estado = %s) "
                "ORDER BY t.creada_en DESC, t.id_taller DESC",
                (termino, filtro, filtro, estado, estado),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT t.id_taller, t.nombre, t.descripcion, t.tema, t.edicion, t.fecha_inicio, t.fecha_fin, "
                "t.modalidad, t.cupo_maximo, t.estado, t.creada_en, i.inscrita_en, "
                "(SELECT count(*) FROM public.taller_actividad a "
                " WHERE a.id_taller = t.id_taller AND a.estado = 'Activa') AS actividades "
                "FROM public.taller t JOIN public.taller_inscripcion i ON i.id_taller = t.id_taller "
                "WHERE i.id_paciente = %s AND t.estado <> 'Borrador' "
                "AND (%s = '' OR lower(t.nombre) LIKE %s OR lower(coalesce(t.descripcion, '')) LIKE %s) "
                "AND (%s::text IS NULL OR t.estado = %s) "
                "ORDER BY t.creada_en DESC, t.id_taller DESC",
                (cuenta["id_usuario"], termino, filtro, filtro, estado, estado),
            ).fetchall()
    return [_publico(row, {"inscritas": row["inscritas"] if especialista else 1,
                           "actividades": row["actividades"],
                           "inscrito": not especialista}) for row in rows]


def create_workshop(credentials, datos: TallerCreate):
    especialista = _especialista(credentials)
    tema = _opcion(datos.tema)
    with connection() as conn:
        edicion = _edicion(conn, tema)
        row = conn.execute(
            "INSERT INTO public.taller (nombre, descripcion, tema, edicion, fecha_inicio, fecha_fin, modalidad, "
            "cupo_maximo, estado, creada_por) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) "
            "RETURNING id_taller, nombre, descripcion, tema, edicion, fecha_inicio, fecha_fin, modalidad, "
            "cupo_maximo, estado, creada_en",
            (datos.nombre.strip(), _opcion(datos.descripcion), tema, edicion, datos.fecha_inicio, datos.fecha_fin,
             datos.modalidad, datos.cupo_maximo, datos.estado, especialista["id_usuario"]),
        ).fetchone()
    return _publico(row, {"inscritas": 0, "actividades": 0})


def _opcion(valor):
    if valor is None:
        return None
    valor = str(valor).strip()
    return valor or None


def get_workshop(credentials, id_taller):
    cuenta = _cuenta(credentials)
    especialista = str(cuenta["tipo"]).strip().lower() in SPECIALIST_TIPOS
    with connection() as conn:
        taller = conn.execute(
            "SELECT %s FROM public.taller WHERE id_taller = %%s" % ", ".join(_TALLER_COLUMNS),
            (id_taller,),
        ).fetchone()
        if taller is None:
            raise HTTPException(404, "El taller ya no existe.")
        if not especialista:
            inscrito = conn.execute(
                "SELECT 1 FROM public.taller_inscripcion WHERE id_taller = %s AND id_paciente = %s",
                (id_taller, cuenta["id_usuario"]),
            ).fetchone()
            if taller["estado"] == "Borrador" or inscrito is None:
                raise HTTPException(404, "El taller ya no existe.")
        # Only Activa activities reach patients; specialists see every state.
        actividades = conn.execute(
            "SELECT a.id_actividad, a.titulo, a.instrucciones, a.tipo, a.permite_archivo, a.estado, a.creada_en, "
            "(SELECT count(*) FROM public.taller_evidencia e WHERE e.id_actividad = a.id_actividad) AS envios "
            "FROM public.taller_actividad a "
            "WHERE a.id_taller = %s AND (%s::boolean OR a.estado = 'Activa') "
            "ORDER BY a.creada_en, a.id_actividad",
            (id_taller, especialista),
        ).fetchall()
        recursos = conn.execute(
            "SELECT r.id_recurso, r.id_actividad, r.tipo, r.nombre, r.url, r.creada_en "
            "FROM public.taller_recurso r JOIN public.taller_actividad a ON a.id_actividad = r.id_actividad "
            "WHERE a.id_taller = %s ORDER BY r.creada_en, r.id_recurso",
            (id_taller,),
        ).fetchall()
        propios = {}
        if not especialista:
            # The patient sees her own evidence per activity, never other participants'.
            enviadas = conn.execute(
                "SELECT e.id_actividad, e.id_evidencia, e.comentario, e.archivo_nombre, e.archivo_mime, "
                "e.drive_enlace, e.enviada_en "
                "FROM public.taller_evidencia e JOIN public.taller_actividad a "
                "ON a.id_actividad = e.id_actividad "
                "WHERE e.id_paciente = %s AND a.id_taller = %s ORDER BY e.enviada_en DESC",
                (cuenta["id_usuario"], id_taller),
            ).fetchall()
            for enviada in enviadas:
                propios.setdefault(enviada["id_actividad"], []).append(dict(enviada))
        participantes = []
        if especialista:
            participantes = conn.execute(
                "SELECT u.id_usuario AS id, u.nombre, u.correo, i.inscrita_en "
                "FROM public.taller_inscripcion i JOIN public.usuario u ON u.id_usuario = i.id_paciente "
                "WHERE i.id_taller = %s ORDER BY i.inscrita_en, u.nombre",
                (id_taller,),
            ).fetchall()
    por_actividad = {}
    for recurso in recursos:
        por_actividad.setdefault(recurso["id_actividad"], []).append(dict(recurso))
    lista_actividades = []
    for actividad in actividades:
        item = dict(actividad)
        item["recursos"] = por_actividad.get(actividad["id_actividad"], [])
        if not especialista:
            item["mis_envios"] = propios.get(actividad["id_actividad"], [])
        lista_actividades.append(item)
    detalle = _publico(taller, {"actividades": lista_actividades,
                               "participantes": [dict(row) for row in participantes],
                               "inscritas": len(participantes) if especialista else None})
    detalle["puede_enviar"] = not especialista
    return detalle


def update_workshop(credentials, id_taller, datos: TallerUpdate):
    _especialista(credentials)
    campos = {nombre: valor for nombre, valor in datos.model_dump(exclude_unset=True).items()
              if nombre in CAMPOS_TALLER}
    if not campos:
        raise HTTPException(422, "No se recibieron cambios para guardar.")
    if "cupo_maximo" in campos:
        with connection() as conn:
            inscritas = conn.execute(
                "SELECT count(*) AS n FROM public.taller_inscripcion WHERE id_taller = %s", (id_taller,)
            ).fetchone()["n"]
        if campos["cupo_maximo"] < inscritas:
            raise HTTPException(409, f"El cupo no puede bajar de las {inscritas} participantes ya inscritas.")
    with connection() as conn:
        actual = _buscar_taller(id_taller, conn)
        if actual is None:
            raise HTTPException(404, "El taller ya no existe.")
        if "tema" in campos:
            # The edition only changes when the theme really changes, so re-saving never renumbers it.
            nuevo = _opcion(campos["tema"])
            if (actual["tema"] or "").strip().lower() == (nuevo or "").strip().lower():
                del campos["tema"]
            else:
                campos["tema"] = nuevo
                campos["edicion"] = _edicion(conn, nuevo)
            if not campos:
                raise HTTPException(422, "No se recibieron cambios para guardar.")
        row = conn.execute(
            "UPDATE public.taller SET %s, actualizada_en = %%s WHERE id_taller = %%s "
            "RETURNING id_taller, nombre, descripcion, tema, edicion, fecha_inicio, fecha_fin, modalidad, "
            "cupo_maximo, estado, creada_en"
            % ", ".join(f"{nombre} = %s" for nombre in campos),
            (*campos.values(), datetime.now(timezone.utc), id_taller),
        ).fetchone()
    return _publico(row)


# ---------------------------------------------------------------- activities


def create_activity(credentials, id_taller, datos: ActividadCreate):
    _especialista(credentials)
    with connection() as conn:
        if _buscar_taller(id_taller, conn) is None:
            raise HTTPException(404, "El taller ya no existe.")
        row = conn.execute(
            "INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado) "
            "VALUES (%s,%s,%s,%s,%s,%s) RETURNING id_actividad, id_taller, titulo, instrucciones, tipo, "
            "permite_archivo, estado, creada_en",
            (id_taller, datos.titulo.strip(), _opcion(datos.instrucciones), datos.tipo, datos.permite_archivo,
             datos.estado),
        ).fetchone()
    actividad = dict(row)
    actividad["envios"] = 0
    actividad["recursos"] = []
    return actividad


def update_activity(credentials, id_actividad, datos: ActividadUpdate):
    _especialista(credentials)
    campos = {nombre: valor for nombre, valor in datos.model_dump(exclude_unset=True).items()
              if nombre in CAMPOS_ACTIVIDAD}
    if not campos:
        raise HTTPException(422, "No se recibieron cambios para guardar.")
    if "titulo" in campos:
        campos["titulo"] = campos["titulo"].strip()
    _buscar_actividad(id_actividad)
    with connection() as conn:
        row = conn.execute(
            "UPDATE public.taller_actividad SET %s WHERE id_actividad = %%s "
            "RETURNING id_actividad, id_taller, titulo, instrucciones, tipo, permite_archivo, estado, creada_en"
            % ", ".join(f"{nombre} = %s" for nombre in campos),
            (*campos.values(), id_actividad),
        ).fetchone()
    actividad = dict(row)
    actividad["envios"] = _envios(id_actividad)
    actividad["recursos"] = _recursos(id_actividad)
    return actividad


def delete_activity(credentials, id_actividad):
    """Remove an activity that never received evidence; drafts and disabled ones disappear for good."""
    _especialista(credentials)
    actividad = _buscar_actividad(id_actividad)
    if _envios(id_actividad) > 0:
        raise HTTPException(409, "Esta actividad ya tiene evidencias: deshabílitala para ocultarla sin perder los envíos.")
    # Drive first: deleting the activity folder also removes every file inside it
    # (verified against the live API: Drive cascades to the contents, asynchronously
    # but surely), so a single call replaces the per-file loop and any failure aborts
    # before the database moves: never half-deleted, never an orphan on either side.
    if actividad["carpeta_drive_id"]:
        drive_service.delete_file(actividad["carpeta_drive_id"], silencioso=False)
    with connection() as conn:
        eliminada = conn.execute(
            "DELETE FROM public.taller_actividad WHERE id_actividad = %s RETURNING id_actividad",
            (id_actividad,),
        ).fetchone()
    if eliminada is None:
        raise HTTPException(404, "La actividad ya no existe.")
    return {"actividad": False, "id": id_actividad}


def _envios(id_actividad):
    with connection() as conn:
        return conn.execute(
            "SELECT count(*) AS n FROM public.taller_evidencia WHERE id_actividad = %s", (id_actividad,)
        ).fetchone()["n"]


def _recursos(id_actividad):
    with connection() as conn:
        filas = conn.execute(
            "SELECT id_recurso, id_actividad, tipo, nombre, url, creada_en FROM public.taller_recurso "
            "WHERE id_actividad = %s ORDER BY creada_en, id_recurso",
            (id_actividad,),
        ).fetchall()
    return [dict(fila) for fila in filas]


# ---------------------------------------------------------------- resources


def add_resource_file(credentials, id_actividad, archivo: UploadFile):
    """Upload a PDF/image as a support resource inside the activity's Drive folder."""
    _especialista(credentials)
    actividad = _buscar_actividad(id_actividad)
    nombre, mime = _archivo_permitido(archivo)
    datos = _leer(archivo)
    carpeta_taller, carpeta_actividad = _carpetas(actividad)
    archivo_id, enlace = drive_service.upload_file(carpeta_actividad, nombre, mime, datos)
    try:
        with connection() as conn:
            _guardar_carpetas(conn, actividad, carpeta_taller, carpeta_actividad)
            recurso = conn.execute(
                "INSERT INTO public.taller_recurso (id_actividad, tipo, nombre, url, drive_file_id) "
                "VALUES (%s, 'Archivo', %s, %s, %s) "
                "RETURNING id_recurso, id_actividad, tipo, nombre, url, creada_en",
                (id_actividad, nombre, enlace, archivo_id),
            ).fetchone()
    except HTTPException:
        drive_service.delete_file(archivo_id)
        raise
    except Exception:
        # Never keep a file in Drive without its database row.
        drive_service.delete_file(archivo_id)
        raise HTTPException(503, "No se pudo registrar el recurso. Intenta de nuevo en unos momentos.") from None
    return dict(recurso)


def add_resource_link(credentials, id_actividad, datos: RecursoCreate):
    """Store an external video/link (YouTube, TikTok, corto, sitio...)."""
    _especialista(credentials)
    _buscar_actividad(id_actividad)
    url = (datos.url or "").strip()
    try:
        parsed = urlparse(url)
    except ValueError:
        parsed = None
    if parsed is None or parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(422, "El enlace debe empezar con http:// o https:// y apuntar a un sitio válido.")
    with connection() as conn:
        recurso = conn.execute(
            "INSERT INTO public.taller_recurso (id_actividad, tipo, nombre, url) VALUES (%s, 'Enlace', %s, %s) "
            "RETURNING id_recurso, id_actividad, tipo, nombre, url, creada_en",
            (id_actividad, datos.nombre.strip(), url),
        ).fetchone()
    return dict(recurso)


def delete_resource(credentials, id_actividad, id_recurso):
    _especialista(credentials)
    _buscar_actividad(id_actividad)
    with connection() as conn:
        recurso = conn.execute(
            "SELECT id_recurso, drive_file_id FROM public.taller_recurso "
            "WHERE id_recurso = %s AND id_actividad = %s",
            (id_recurso, id_actividad),
        ).fetchone()
    if recurso is None:
        raise HTTPException(404, "Ese recurso ya no existe.")
    if recurso["drive_file_id"]:
        # Drive first: a failure keeps both the file and the row, never a broken link.
        drive_service.delete_file(recurso["drive_file_id"], silencioso=False)
    with connection() as conn:
        conn.execute("DELETE FROM public.taller_recurso WHERE id_recurso = %s", (id_recurso,))
    return {"recurso": False, "id": id_recurso}


def update_resource(credentials, id_actividad, id_recurso, datos: RecursoUpdate):
    """Specialists may rename a resource or fix its external link after a mistake."""
    _especialista(credentials)
    _buscar_actividad(id_actividad)
    campos = datos.model_dump(exclude_unset=True)
    if not campos:
        raise HTTPException(422, "No se recibieron cambios para guardar.")
    with connection() as conn:
        recurso = conn.execute(
            "SELECT id_recurso, tipo, nombre, url, drive_file_id FROM public.taller_recurso "
            "WHERE id_recurso = %s AND id_actividad = %s",
            (id_recurso, id_actividad),
        ).fetchone()
    if recurso is None:
        raise HTTPException(404, "Ese recurso ya no existe.")
    if "nombre" in campos:
        campos["nombre"] = (campos["nombre"] or "").strip()
        if len(campos["nombre"]) < 2:
            raise HTTPException(422, "El nombre del recurso necesita al menos 2 caracteres.")
    if "url" in campos:
        if recurso["tipo"] != "Enlace":
            raise HTTPException(422, "Este recurso es un archivo: solo se puede renombrar.")
        url = (campos["url"] or "").strip()
        try:
            parsed = urlparse(url)
        except ValueError:
            parsed = None
        if parsed is None or parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise HTTPException(422, "El enlace debe empezar con http:// o https:// y apuntar a un sitio válido.")
        campos["url"] = url
    with connection() as conn:
        fila = conn.execute(
            "UPDATE public.taller_recurso SET %s WHERE id_recurso = %%s "
            "RETURNING id_recurso, id_actividad, tipo, nombre, url, creada_en"
            % ", ".join(f"{nombre} = %s" for nombre in campos),
            (*campos.values(), id_recurso),
        ).fetchone()
    if "nombre" in campos and recurso["tipo"] == "Archivo":
        drive_service.rename_file(recurso["drive_file_id"], campos["nombre"])  # best effort
    return dict(fila)


def resource_file(credentials, id_actividad, id_recurso):
    """Bytes of a file resource for the inline preview: specialists and enrolled patients."""
    cuenta = _cuenta(credentials)
    especialista = str(cuenta["tipo"]).strip().lower() in SPECIALIST_TIPOS
    actividad = _buscar_actividad(id_actividad)
    with connection() as conn:
        recurso = conn.execute(
            "SELECT id_recurso, tipo, nombre, drive_file_id FROM public.taller_recurso "
            "WHERE id_recurso = %s AND id_actividad = %s",
            (id_recurso, id_actividad),
        ).fetchone()
        if not especialista:
            # Same visibility as the workshop detail: enrolled, active, not a draft.
            visible = (actividad["estado"] == "Activa" and actividad["taller_estado"] != "Borrador"
                       and conn.execute(
                           "SELECT 1 FROM public.taller_inscripcion WHERE id_taller = %s AND id_paciente = %s",
                           (actividad["id_taller"], cuenta["id_usuario"]),
                       ).fetchone() is not None)
            if not visible:
                raise HTTPException(404, "Este recurso ya no existe.")
    if recurso is None or recurso["tipo"] != "Archivo" or not recurso["drive_file_id"]:
        raise HTTPException(404, "Este recurso no tiene archivo para mostrar.")
    mime = EXTENSIONES.get(Path(recurso["nombre"]).suffix.lower(), "application/octet-stream")
    return {"nombre": recurso["nombre"], "mime": mime,
            "contenido": drive_service.download_file(recurso["drive_file_id"], mime)}


# ---------------------------------------------------------------- enrollments


def _paciente_por(datos: InscripcionCreate):
    correo = (datos.correo or "").strip().lower() if datos.correo else None
    if datos.id_paciente is None and not correo:
        raise HTTPException(422, "Elige a una paciente de la lista o escribe su correo.")
    with connection() as conn:
        if datos.id_paciente is not None:
            row = conn.execute(
                "SELECT id_usuario, nombre, correo, tipo FROM public.usuario WHERE id_usuario = %s",
                (datos.id_paciente,),
            ).fetchone()
            if row is None or str(row["tipo"]).strip().lower() != "paciente":
                raise HTTPException(404, "No existe ninguna paciente con ese identificador.")
            return row
        row = conn.execute(
            "SELECT id_usuario, nombre, correo, tipo FROM public.usuario WHERE lower(correo) = %s",
            (correo,),
        ).fetchone()
    if row is None or str(row["tipo"]).strip().lower() != "paciente":
        raise HTTPException(404, "No existe ninguna paciente registrada con ese correo.")
    return row


def enroll(credentials, id_taller, datos: InscripcionCreate):
    especialista = _especialista(credentials)
    paciente = _paciente_por(datos)
    with connection() as conn:
        taller = _buscar_taller(id_taller, conn)
        if taller is None:
            raise HTTPException(404, "El taller ya no existe.")
        if taller["estado"] == "Cerrado":
            raise HTTPException(409, "Este taller ya cerró; no admite nuevas inscripciones.")
        inscritas = conn.execute(
            "SELECT count(*) AS n FROM public.taller_inscripcion WHERE id_taller = %s", (id_taller,)
        ).fetchone()["n"]
        if inscritas >= taller["cupo_maximo"]:
            raise HTTPException(409, f"El taller ya alcanzó su cupo de {taller['cupo_maximo']} participantes.")
        nueva = conn.execute(
            "INSERT INTO public.taller_inscripcion (id_taller, id_paciente, inscrita_por) VALUES (%s,%s,%s) "
            "ON CONFLICT (id_taller, id_paciente) DO NOTHING RETURNING id_inscripcion, inscrita_en",
            (id_taller, paciente["id_usuario"], especialista["id_usuario"]),
        ).fetchone()
    if nueva is None:
        raise HTTPException(409, "Esa paciente ya está inscrita en este taller.")
    return {"inscrita": True, "id": paciente["id_usuario"], "nombre": paciente["nombre"],
            "correo": paciente["correo"], "inscrita_en": nueva["inscrita_en"]}


def unroll(credentials, id_taller, id_paciente):
    _especialista(credentials)
    with connection() as conn:
        if _buscar_taller(id_taller, conn) is None:
            raise HTTPException(404, "El taller ya no existe.")
        eliminada = conn.execute(
            "DELETE FROM public.taller_inscripcion WHERE id_taller = %s AND id_paciente = %s "
            "RETURNING id_inscripcion",
            (id_taller, id_paciente),
        ).fetchone()
    if eliminada is None:
        raise HTTPException(404, "Esa paciente no está inscrita en este taller.")
    return {"inscrita": False, "id": id_paciente}


def list_patients(credentials):
    """Directory for the enrollment search: name, email and alias (pseudonym)."""
    _especialista(credentials)
    with connection() as conn:
        rows = conn.execute(
            "SELECT id_usuario AS id, nombre, correo, pseudonimo FROM public.usuario "
            "WHERE lower(tipo) = 'paciente' ORDER BY nombre, correo"
        ).fetchall()
    return [dict(row) for row in rows]


# ---------------------------------------------------------------- evidence


def _archivo_permitido(archivo: UploadFile):
    nombre = Path(archivo.filename or "").name.strip()[:255]
    extension = Path(nombre).suffix.lower()
    mime = EXTENSIONES.get(extension)
    if mime is None:
        raise HTTPException(422, "Adjunta una imagen PNG o JPG, o un archivo PDF: solo se admiten esos formatos.")
    declarado = (archivo.content_type or "").split(";")[0].strip().lower()
    if declarado and not (declarado.startswith("image/") or declarado in ("application/pdf", "application/x-pdf")):
        raise HTTPException(422, "El archivo adjunto no parece una imagen ni un PDF.")
    if not nombre:
        nombre = "archivo" + extension
    return nombre, mime


def _leer(archivo: UploadFile):
    contenido = bytearray()
    while True:
        bloque = archivo.file.read(CHUNK_BYTES)
        if not bloque:
            break
        contenido.extend(bloque)
        if len(contenido) > MAX_BYTES:
            raise HTTPException(413, "El archivo supera los 10 MB permitidos.")
    if not contenido:
        raise HTTPException(422, "El archivo llegó vacío. Intenta de nuevo.")
    return bytes(contenido)


def _carpetas(actividad):
    """Resolve NURA / <taller> / <actividad> reusing the ids already stored in the database."""
    carpeta_taller = drive_service.child_folder(drive_service.root_folder(), actividad["taller_nombre"],
                                                actividad["taller_carpeta"])
    carpeta_actividad = drive_service.child_folder(carpeta_taller, actividad["titulo"],
                                                   actividad["carpeta_drive_id"])
    return carpeta_taller, carpeta_actividad


def _guardar_carpetas(conn, actividad, carpeta_taller, carpeta_actividad):
    """Persist new folder ids so the next upload reuses the same hierarchy."""
    if carpeta_taller != actividad["taller_carpeta"]:
        conn.execute("UPDATE public.taller SET carpeta_drive_id = %s WHERE id_taller = %s",
                     (carpeta_taller, actividad["id_taller"]))
    if carpeta_actividad != actividad["carpeta_drive_id"]:
        conn.execute("UPDATE public.taller_actividad SET carpeta_drive_id = %s WHERE id_actividad = %s",
                     (carpeta_actividad, actividad["id_actividad"]))


def submit_evidence(credentials, id_actividad, archivo: UploadFile | None, comentario=None):
    paciente = _paciente(credentials)
    actividad = _buscar_actividad(id_actividad)
    if actividad["taller_estado"] == "Cerrado":
        raise HTTPException(409, "Este taller ya cerró; no se aceptan más evidencias.")
    if actividad["estado"] != "Activa":
        raise HTTPException(409, "Esta actividad aún no está habilitada para enviar evidencias.")
    if not actividad["permite_archivo"]:
        raise HTTPException(409, "Esta actividad no admite archivos; solo se registra la reflexión.")
    comentario = _opcion(comentario)
    if comentario and len(comentario) > COMENTARIO_MAX:
        raise HTTPException(422, f"El comentario no puede pasar de {COMENTARIO_MAX} caracteres.")
    if archivo is None or not (archivo.filename or "").strip():
        raise HTTPException(422, "Adjunta tu archivo (imagen o PDF) para enviar la actividad.")
    with connection() as conn:
        inscrito = conn.execute(
            "SELECT 1 FROM public.taller_inscripcion WHERE id_taller = %s AND id_paciente = %s",
            (actividad["id_taller"], paciente["id_usuario"]),
        ).fetchone()
    if inscrito is None:
        raise HTTPException(403, "Solo las participantes inscritas en el taller pueden enviar evidencias.")

    nombre, mime = _archivo_permitido(archivo)
    datos = _leer(archivo)

    # Drive hierarchy: NURA / <taller> / <actividad>; ids are reused once stored.
    carpeta_taller, carpeta_actividad = _carpetas(actividad)
    archivo_id, enlace = drive_service.upload_file(carpeta_actividad, nombre, mime, datos)

    try:
        with connection() as conn:
            _guardar_carpetas(conn, actividad, carpeta_taller, carpeta_actividad)
            evidencia = conn.execute(
                "INSERT INTO public.taller_evidencia (id_actividad, id_paciente, comentario, archivo_nombre, "
                "archivo_mime, archivo_bytes, drive_file_id, drive_enlace) "
                "VALUES (%s,%s,%s,%s,%s,%s,%s,%s) "
                "RETURNING id_evidencia, archivo_nombre, drive_enlace, enviada_en",
                (id_actividad, paciente["id_usuario"], comentario, nombre, mime, len(datos), archivo_id, enlace),
            ).fetchone()
    except HTTPException:
        drive_service.delete_file(archivo_id)
        raise
    except Exception:
        # Never keep a file in Drive without its database row.
        drive_service.delete_file(archivo_id)
        raise HTTPException(503, "No se pudo registrar tu evidencia. Intenta de nuevo en unos momentos.") from None
    return {"enviada": True, "id": evidencia["id_evidencia"], "archivo": nombre,
            "enlace": evidencia["drive_enlace"], "enviada_en": evidencia["enviada_en"]}


def list_submissions(credentials, id_actividad):
    _especialista(credentials)
    _buscar_actividad(id_actividad)
    with connection() as conn:
        rows = conn.execute(
            "SELECT e.id_evidencia, e.comentario, e.archivo_nombre, e.archivo_mime, e.archivo_bytes, "
            "e.drive_enlace, e.enviada_en, u.id_usuario AS paciente_id, u.nombre AS paciente, u.correo "
            "FROM public.taller_evidencia e JOIN public.usuario u ON u.id_usuario = e.id_paciente "
            "WHERE e.id_actividad = %s ORDER BY e.enviada_en DESC, e.id_evidencia DESC",
            (id_actividad,),
        ).fetchall()
    return [dict(row) for row in rows]


def delete_evidence(credentials, id_actividad, id_evidencia):
    """Remove one mistaken upload. Only the owner may; Drive first, then the row."""
    paciente = _paciente(credentials)
    with connection() as conn:
        fila = conn.execute(
            "SELECT id_evidencia, drive_file_id FROM public.taller_evidencia "
            "WHERE id_evidencia = %s AND id_actividad = %s AND id_paciente = %s",
            (id_evidencia, id_actividad, paciente["id_usuario"]),
        ).fetchone()
    if fila is None:
        raise HTTPException(404, "Esta evidencia ya no existe.")
    if fila["drive_file_id"]:
        # Drive first: a failure keeps the file and the row, never a dead link.
        drive_service.delete_file(fila["drive_file_id"], silencioso=False)
    with connection() as conn:
        conn.execute("DELETE FROM public.taller_evidencia WHERE id_evidencia = %s", (id_evidencia,))
    return {"evidencia": False, "id": id_evidencia}


def update_evidence(credentials, id_actividad, id_evidencia, datos: EvidenciaUpdate):
    """The owner fixes (or clears) her own comment; nobody else can touch it."""
    paciente = _paciente(credentials)
    campos = datos.model_dump(exclude_unset=True)
    if not campos:
        raise HTTPException(422, "No se recibieron cambios para guardar.")
    comentario = _opcion(campos["comentario"]) if "comentario" in campos else None
    with connection() as conn:
        fila = conn.execute(
            "UPDATE public.taller_evidencia SET comentario = %s "
            "WHERE id_evidencia = %s AND id_actividad = %s AND id_paciente = %s "
            "RETURNING id_evidencia, id_actividad, comentario, archivo_nombre, drive_enlace, enviada_en",
            (comentario, id_evidencia, id_actividad, paciente["id_usuario"]),
        ).fetchone()
    if fila is None:
        raise HTTPException(404, "Esta evidencia ya no existe.")
    return dict(fila)


def evidence_file(credentials, id_actividad, id_evidencia):
    """Bytes of one evidence file for the inline preview: owner and specialists only."""
    cuenta = _cuenta(credentials)
    especialista = str(cuenta["tipo"]).strip().lower() in SPECIALIST_TIPOS
    with connection() as conn:
        fila = conn.execute(
            "SELECT id_paciente, archivo_nombre, archivo_mime, drive_file_id "
            "FROM public.taller_evidencia WHERE id_evidencia = %s AND id_actividad = %s",
            (id_evidencia, id_actividad),
        ).fetchone()
    if fila is None or (not especialista and fila["id_paciente"] != cuenta["id_usuario"]):
        raise HTTPException(404, "Esta evidencia ya no existe.")
    if not fila["drive_file_id"]:
        raise HTTPException(404, "Esta evidencia no tiene archivo para mostrar.")
    mime = fila["archivo_mime"] or "application/pdf"
    return {"nombre": fila["archivo_nombre"], "mime": mime,
            "contenido": drive_service.download_file(fila["drive_file_id"], mime)}
