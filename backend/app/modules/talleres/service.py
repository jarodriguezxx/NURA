"""Business logic for talleres, actividades, inscripciones and evidencias.

Roles: only specialists (Nutrióloga / Psicóloga) administer workshops; enrolled patients
read them and upload evidence. Files travel straight to Google Drive, and only the secure
webViewLink is stored in PostgreSQL.
"""
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

from fastapi import HTTPException, UploadFile
from psycopg.types.json import Jsonb

from ..autenticacion.service import SPECIALIST_TIPOS, authenticated_user_id
from . import drive_service
from .database import connection
from .schemas import (ActividadCreate, ActividadUpdate, ComentarioCreate, ComentarioUpdate, EvidenciaUpdate,
                      OrdenActividades, RecursoCreate, RecursoUpdate, SolicitudDecision, TIPOS_EVIDENCIA,
                      TallerCreate, TallerUpdate)

MAX_BYTES = 10 * 1024 * 1024
CHUNK_BYTES = 1024 * 1024
COMENTARIO_MAX = 2000
EXTENSIONES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".pdf": "application/pdf"}
CAMPOS_PROGRAMA = ("tipo_programa", "numero_sesiones", "hora_inicio", "ponente", "calendario",
                   "precio_centavos", "sede")
CAMPOS_PROGRAMA_PRIVADOS = ("enlace",)
CAMPOS_TALLER = ("nombre", "descripcion", "palabras_clave", "fecha_inicio", "fecha_fin", "modalidad",
                 "cupo_maximo", "estado") + CAMPOS_PROGRAMA + CAMPOS_PROGRAMA_PRIVADOS
CAMPOS_ACTIVIDAD = ("titulo", "instrucciones", "tipo", "permite_archivo", "vista_previa", "estado")

_TALLER_COLUMNS = ("id_taller", "nombre", "descripcion", "palabras_clave", "fecha_inicio", "fecha_fin",
                   "modalidad", "cupo_maximo", "estado", "carpeta_drive_id", "creada_por", "creada_en") + CAMPOS_PROGRAMA + CAMPOS_PROGRAMA_PRIVADOS
_MIXTA = "En línea y presencial"
HORAS_RESERVA_PAGO = 48
RESERVA_PAGO_VIGENTE = """(i.estado = 'Pendiente' AND
    (i.reserva_pago_hasta > statement_timestamp() OR i.comprobante_estado = 'revision'))"""
OCUPA_CUPO = "(i.estado = 'Aceptada' OR " + RESERVA_PAGO_VIGENTE + ")"
ESTADO_SOLICITUD = """CASE
    WHEN i.estado = 'Pendiente' AND i.comprobante_estado = 'revision' THEN 'Pago en revisión'
    WHEN i.estado = 'Pendiente' AND i.comprobante_estado = 'reemplazo'
         AND i.reserva_pago_hasta > statement_timestamp() THEN 'Requiere otro comprobante'
    WHEN i.estado = 'Pendiente' AND i.reserva_pago_hasta > statement_timestamp() THEN 'Pendiente de pago'
    WHEN i.estado = 'Pendiente' AND i.reserva_pago_hasta IS NOT NULL THEN 'Reserva vencida'
    ELSE i.estado END"""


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


def _palabras_clave(valores):
    """Keywords as typed: trimmed, deduplicated (case-insensitive), capped at ten."""
    limpias = []
    for valor in valores or []:
        palabra = str(valor).strip()[:30]
        if not palabra:
            continue
        if any(palabra.lower() == guardada.lower() for guardada in limpias):
            continue
        limpias.append(palabra)
        if len(limpias) == 10:
            break
    return limpias


def calendario_publico(calendario):
    return [{campo: valor for campo, valor in sesion.items() if campo != "enlace"} for sesion in calendario]


def _publico(row, extra=None, *, incluye_enlace=False):
    datos = {"id": row["id_taller"], "nombre": row["nombre"], "descripcion": row["descripcion"],
             "palabras_clave": list(row["palabras_clave"] or []),
             "fecha_inicio": row["fecha_inicio"], "fecha_fin": row["fecha_fin"], "modalidad": row["modalidad"],
             "cupo_maximo": row["cupo_maximo"], "estado": row["estado"], "creada_en": row["creada_en"]}
    datos.update({campo: row[campo] for campo in CAMPOS_PROGRAMA})
    if incluye_enlace:
        datos["enlace"] = row["enlace"]
    else:
        datos["calendario"] = calendario_publico(row["calendario"])
    if extra:
        datos.update(extra)
    return datos


def _buscar_taller(id_taller, conn=None, *, lock=False):
    def consulta(cursor):
        return cursor.execute(
            "SELECT %s FROM public.taller WHERE id_taller = %%s" % ", ".join(_TALLER_COLUMNS)
            + (" FOR UPDATE" if lock else ""),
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
            "a.vista_previa, a.estado, a.carpeta_drive_id, a.creada_en, t.nombre AS taller_nombre, "
            "t.estado AS taller_estado, t.carpeta_drive_id AS taller_carpeta "
            "FROM public.taller_actividad a JOIN public.taller t ON t.id_taller = a.id_taller "
            "WHERE a.id_actividad = %s",
            (id_actividad,),
        ).fetchone()
    if row is None:
        raise HTTPException(404, "La actividad ya no existe.")
    return row


# ---------------------------------------------------------------- workshops
def list_workshops(credentials, q=None, estado=None):
    """Specialists see every workshop with their pending requests; patients see the published
    catalog plus the courses they were accepted into (never the word "Publicado" in their UI)."""
    cuenta = _cuenta(credentials)
    especialista = str(cuenta["tipo"]).strip().lower() in SPECIALIST_TIPOS
    termino = (q or "").strip().lower()
    filtro = f"%{termino}%"
    with connection() as conn:
        if especialista:
            rows = conn.execute(
                "SELECT t.id_taller, t.nombre, t.descripcion, t.palabras_clave, t.fecha_inicio, t.fecha_fin, "
                "t.modalidad, t.cupo_maximo, t.estado, t.creada_en, "
                + ", ".join(f"t.{campo}" for campo in (*CAMPOS_PROGRAMA, *CAMPOS_PROGRAMA_PRIVADOS)) + ", "
                "(SELECT count(*) FROM public.taller_inscripcion i "
                " WHERE i.id_taller = t.id_taller AND i.estado = 'Aceptada') AS inscritas, "
                "(SELECT count(*) FROM public.taller_inscripcion i "
                " WHERE i.id_taller = t.id_taller AND i.estado = 'Pendiente' AND i.reserva_pago_hasta IS NULL) AS solicitudes, "
                "(SELECT count(*) FROM public.taller_actividad a WHERE a.id_taller = t.id_taller) AS actividades "
                "FROM public.taller t "
                "WHERE (%s = '' OR lower(t.nombre) LIKE %s OR lower(coalesce(t.descripcion, '')) LIKE %s) "
                "AND (%s::text IS NULL OR t.estado = %s) "
                "ORDER BY t.creada_en DESC, t.id_taller DESC",
                (termino, filtro, filtro, estado, estado),
            ).fetchall()
        else:
            # Catalog = published courses; plus every course with an accepted enrollment
            # (the history keeps closed ones). Pending/rejected requests ride along as flags.
            rows = conn.execute(
                "SELECT t.id_taller, t.nombre, t.descripcion, t.palabras_clave, t.fecha_inicio, t.fecha_fin, "
                f"t.modalidad, t.cupo_maximo, t.estado, t.creada_en, {ESTADO_SOLICITUD} AS solicitud, "
                + ", ".join(f"t.{campo}" for campo in CAMPOS_PROGRAMA) + ", "
                "(SELECT count(*) FROM public.taller_actividad a "
                " WHERE a.id_taller = t.id_taller AND a.estado = 'Activa') AS actividades "
                "FROM public.taller t "
                "LEFT JOIN public.taller_inscripcion i ON i.id_taller = t.id_taller AND i.id_paciente = %s "
                "WHERE t.estado <> 'Borrador' "
                "AND (t.estado = 'Publicado' OR i.estado = 'Aceptada') "
                "AND (%s = '' OR lower(t.nombre) LIKE %s OR lower(coalesce(t.descripcion, '')) LIKE %s) "
                "AND (%s::text IS NULL OR t.estado = %s) "
                "ORDER BY t.creada_en DESC, t.id_taller DESC",
                (cuenta["id_usuario"], termino, filtro, filtro, estado, estado),
            ).fetchall()
    if especialista:
        return [_publico(row, {"inscritas": row["inscritas"], "solicitudes": row["solicitudes"],
                               "actividades": row["actividades"]}, incluye_enlace=True) for row in rows]
    lista = []
    for row in rows:
        solicitud = row["solicitud"]
        lista.append(_publico(row, {"actividades": row["actividades"],
                                    "inscrito": solicitud == "Aceptada",
                                    "solicitud": solicitud if solicitud != "Aceptada" else None}))
    return lista


def _enlace_sesion(valor):
    enlace = _opcion(valor)
    if enlace is None:
        return None
    try:
        url = urlparse(enlace)
        valido = url.scheme == "https" and url.hostname and not (url.username or url.password)
    except ValueError:
        valido = False
    if not valido or any(caracter.isspace() or caracter == chr(92) for caracter in enlace):
        raise HTTPException(422, "El enlace de la sesión debe ser una dirección HTTPS válida.")
    return enlace


def _preparar_programa(campos, actual=None):
    datos = {**(actual or {}), **campos}
    calendario = datos["calendario"]
    modalidad = datos["modalidad"]
    if "sede" in campos or (actual and modalidad != actual["modalidad"]):
        campos["sede"] = _opcion(datos["sede"]) if modalidad == "Presencial" else None
    if "enlace" in campos or (actual and modalidad != actual["modalidad"]):
        campos["enlace"] = _enlace_sesion(datos["enlace"]) if modalidad == "En línea" else None
    if calendario:
        fechas = sorted({str(sesion["fecha"]) for sesion in calendario})
        modalidades = {sesion["modalidad"] for sesion in calendario}
        if len(fechas) != len(calendario):
            raise HTTPException(422, "Asigna una sola modalidad a cada fecha.")
        if modalidad != _MIXTA and modalidades != {modalidad}:
            raise HTTPException(422, "Todas las sesiones deben usar la modalidad de la actividad.")
        if modalidad == _MIXTA and len(modalidades) != 2:
            raise HTTPException(422, "Agrega al menos una fecha en línea y una presencial.")
        campos["fecha_inicio"] = date.fromisoformat(fechas[0])
        campos["fecha_fin"] = date.fromisoformat(fechas[-1])
        campos["numero_sesiones"] = len(fechas)
    elif datos["modalidad"] == _MIXTA:
        if not actual or actual["modalidad"] != _MIXTA or actual["calendario"] or "calendario" in campos:
            raise HTTPException(422, "Agrega las fechas en línea y presenciales.")
    else:
        inicio, fin = datos["fecha_inicio"], datos["fecha_fin"]
        if inicio and fin and fin < inicio:
            raise HTTPException(422, "La fecha de cierre debe ser igual o posterior a la de inicio.")
    if "calendario" in campos:
        sesiones = []
        for sesion in calendario:
            fecha = {"fecha": str(sesion["fecha"]), "modalidad": sesion["modalidad"]}
            if sesion.get("hora"):
                fecha["hora"] = sesion["hora"].isoformat(timespec="minutes")
            if sesion["modalidad"] == "En línea":
                enlace = _enlace_sesion(sesion.get("enlace"))
                if enlace:
                    fecha["enlace"] = enlace
            else:
                sede = _opcion(sesion.get("sede"))
                if sede:
                    fecha["sede"] = sede
            sesiones.append(fecha)
        campos["calendario"] = Jsonb(sorted(sesiones, key=lambda sesion: sesion["fecha"]))


def create_workshop(credentials, datos: TallerCreate):
    especialista = _especialista(credentials)
    valores = datos.model_dump()
    _preparar_programa(valores)
    valores["nombre"] = datos.nombre.strip()
    valores["descripcion"] = _opcion(datos.descripcion)
    valores["palabras_clave"] = _palabras_clave(datos.palabras_clave)
    valores["ponente"] = _opcion(datos.ponente)
    valores["creada_por"] = especialista["id_usuario"]
    columnas = ", ".join(valores)
    placeholders = ", ".join(["%s"] * len(valores))
    with connection() as conn:
        row = conn.execute(
            f"INSERT INTO public.taller ({columnas}) VALUES ({placeholders}) "
            f"RETURNING {', '.join(_TALLER_COLUMNS)}",
            tuple(valores.values()),
        ).fetchone()
    return _publico(row, {"inscritas": 0, "actividades": 0, "solicitudes": 0}, incluye_enlace=True)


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
                "SELECT propia.estado, (SELECT count(*) FROM public.taller_inscripcion i "
                "WHERE i.id_taller = propia.id_taller AND i.estado = 'Aceptada') AS inscritas "
                "FROM public.taller_inscripcion propia WHERE propia.id_taller = %s AND propia.id_paciente = %s",
                (id_taller, cuenta["id_usuario"]),
            ).fetchone()
            # Only accepted enrollments open the detail; pending/rejected stay in the catalog.
            if taller["estado"] == "Borrador" or inscrito is None or inscrito["estado"] != "Aceptada":
                raise HTTPException(404, "El taller ya no existe.")
        # Only Activa activities reach patients; specialists see every state.
        actividades = conn.execute(
            "SELECT a.id_actividad, a.titulo, a.instrucciones, a.tipo, a.permite_archivo, a.vista_previa, "
            "a.estado, a.creada_en, "
            "(SELECT count(*) FROM public.taller_evidencia e WHERE e.id_actividad = a.id_actividad) AS envios "
            "FROM public.taller_actividad a "
            "WHERE a.id_taller = %s AND (%s::boolean OR a.estado = 'Activa') "
            "ORDER BY a.orden, a.creada_en, a.id_actividad",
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
        solicitudes = []
        reservas_pago = []
        if especialista:
            participantes = conn.execute(
                "SELECT u.id_usuario AS id, u.nombre, u.correo, i.inscrita_en "
                "FROM public.taller_inscripcion i JOIN public.usuario u ON u.id_usuario = i.id_paciente "
                "WHERE i.id_taller = %s AND i.estado = 'Aceptada' ORDER BY i.inscrita_en, u.nombre",
                (id_taller,),
            ).fetchall()
            solicitudes = conn.execute(
                "SELECT u.id_usuario AS id, u.nombre, u.correo, i.inscrita_en AS solicitada_en "
                "FROM public.taller_inscripcion i JOIN public.usuario u ON u.id_usuario = i.id_paciente "
                "WHERE i.id_taller = %s AND i.estado = 'Pendiente' AND i.reserva_pago_hasta IS NULL "
                "ORDER BY i.inscrita_en, u.nombre",
                (id_taller,),
            ).fetchall()
            reservas_pago = conn.execute(
                "SELECT u.id_usuario AS id, u.nombre, u.correo, i.reserva_pago_hasta, i.precio_reservado_centavos, "
                f"{ESTADO_SOLICITUD} AS estado_pago, "
                "(i.inscrita_por = %(especialista)s OR t.creada_por = %(especialista)s) IS TRUE AS puede_revisar, "
                "CASE WHEN i.inscrita_por = %(especialista)s OR t.creada_por = %(especialista)s "
                "THEN i.comprobante_nombre END AS comprobante_nombre, "
                "CASE WHEN i.inscrita_por = %(especialista)s OR t.creada_por = %(especialista)s "
                "THEN i.comprobante_mime END AS comprobante_mime, "
                "i.comprobante_en, i.comprobante_version "
                "FROM public.taller_inscripcion i JOIN public.usuario u ON u.id_usuario = i.id_paciente "
                "JOIN public.taller t ON t.id_taller = i.id_taller "
                f"WHERE i.id_taller = %(taller)s AND {RESERVA_PAGO_VIGENTE} "
                "ORDER BY i.reserva_pago_hasta, u.nombre",
                {"taller": id_taller, "especialista": cuenta["id_usuario"]},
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
                               "solicitudes": [dict(row) for row in solicitudes],
                               "reservas_pago": [dict(row) for row in reservas_pago],
                               "inscritas": len(participantes) if especialista else inscrito["inscritas"]}, incluye_enlace=True)
    detalle["puede_enviar"] = not especialista
    return detalle


def preview_workshop(credentials, id_taller):
    """What someone sees before joining: only the Activa fichas the specialist marked as
    preview, never drafts. Specialists get the exact same view their patients would."""
    cuenta = _cuenta(credentials)
    especialista = str(cuenta["tipo"]).strip().lower() in SPECIALIST_TIPOS
    with connection() as conn:
        taller = conn.execute(
            "SELECT %s FROM public.taller WHERE id_taller = %%s" % ", ".join(_TALLER_COLUMNS),
            (id_taller,),
        ).fetchone()
        if taller is None:
            raise HTTPException(404, "El taller ya no existe.")
        solicitud = None
        if not especialista:
            fila = conn.execute(
                f"SELECT {ESTADO_SOLICITUD} AS estado FROM public.taller_inscripcion i "
                "WHERE id_taller = %s AND id_paciente = %s",
                (id_taller, cuenta["id_usuario"]),
            ).fetchone()
            solicitud = fila["estado"] if fila else None
            # Drafts never preview; published courses do, enrolled ones stay open (history).
            if taller["estado"] == "Borrador" or (solicitud != "Aceptada" and taller["estado"] != "Publicado"):
                raise HTTPException(404, "El taller ya no existe.")
        fichas = conn.execute(
            "SELECT a.id_actividad, a.titulo, a.instrucciones, a.tipo, a.permite_archivo, a.vista_previa, "
            "a.estado, a.creada_en "
            "FROM public.taller_actividad a "
            "WHERE a.id_taller = %s AND a.estado = 'Activa' AND a.vista_previa "
            "ORDER BY a.orden, a.creada_en, a.id_actividad",
            (id_taller,),
        ).fetchall()
        recursos = conn.execute(
            "SELECT r.id_recurso, r.id_actividad, r.tipo, r.nombre, r.url, r.creada_en "
            "FROM public.taller_recurso r JOIN public.taller_actividad a ON a.id_actividad = r.id_actividad "
            "WHERE a.id_taller = %s ORDER BY r.creada_en, r.id_recurso",
            (id_taller,),
        ).fetchall()
    por_actividad = {}
    for recurso in recursos:
        por_actividad.setdefault(recurso["id_actividad"], []).append(dict(recurso))
    # No participants, no requests, no evidence of others: this is a teaser only.
    return _publico(taller, {
        "actividades": [dict(ficha, recursos=por_actividad.get(ficha["id_actividad"], []))
                        for ficha in fichas],
        "vista_previa": True,
        "inscrito": solicitud == "Aceptada",
        "solicitud": solicitud if solicitud != "Aceptada" else None,
    })


def update_workshop(credentials, id_taller, datos: TallerUpdate):
    _especialista(credentials)
    campos = {nombre: valor for nombre, valor in datos.model_dump(exclude_unset=True).items()
              if nombre in CAMPOS_TALLER}
    if not campos:
        raise HTTPException(422, "No se recibieron cambios para guardar.")
    with connection() as conn:
        actual = _buscar_taller(id_taller, conn, lock=True)
        if actual is None:
            raise HTTPException(404, "El taller ya no existe.")
        for obligatorio in ("nombre", "estado", "modalidad", "cupo_maximo"):
            if obligatorio in campos and campos[obligatorio] is None:
                raise HTTPException(422, f"Completa el campo {obligatorio}.")
        _preparar_programa(campos, actual)
        if "cupo_maximo" in campos:
            ocupados = _cupos_ocupados(conn, id_taller)
            if campos["cupo_maximo"] < ocupados:
                raise HTTPException(409, f"Hay {ocupados} lugares ya confirmados o reservados.")
        if "palabras_clave" in campos:
            campos["palabras_clave"] = _palabras_clave(campos["palabras_clave"])
        if "ponente" in campos:
            campos["ponente"] = _opcion(campos["ponente"])
        asignaciones = ", ".join(f"{nombre} = %s" for nombre in campos)
        row = conn.execute(
            f"UPDATE public.taller SET {asignaciones}, actualizada_en = %s WHERE id_taller = %s "
            f"RETURNING {', '.join(_TALLER_COLUMNS)}",
            (*campos.values(), datetime.now(timezone.utc), id_taller),
        ).fetchone()
    return _publico(row, incluye_enlace=True)


# ---------------------------------------------------------------- activities


def _vista_previa_por_defecto(tipo):
    """Bienvenida and Título greet every visitor, so they preview by default; the rest stay inside."""
    return tipo in ("Bienvenida", "Título")


def create_activity(credentials, id_taller, datos: ActividadCreate):
    _especialista(credentials)
    # Only Actividad/Autoevaluación accept uploads: any other ficha is stored without files.
    admite = datos.tipo in TIPOS_EVIDENCIA
    vista_previa = (datos.vista_previa if datos.vista_previa is not None
                    else _vista_previa_por_defecto(datos.tipo))
    with connection() as conn:
        if _buscar_taller(id_taller, conn) is None:
            raise HTTPException(404, "El taller ya no existe.")
        # New fichas land at the end of the flow; the specialist reorders them afterwards.
        siguiente = conn.execute(
            "SELECT coalesce(max(orden), 0) + 1 AS n FROM public.taller_actividad WHERE id_taller = %s",
            (id_taller,),
        ).fetchone()["n"]
        row = conn.execute(
            "INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, "
            "vista_previa, estado, orden) "
            "VALUES (%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id_actividad, id_taller, titulo, instrucciones, tipo, "
            "permite_archivo, vista_previa, estado, creada_en",
            (id_taller, datos.titulo.strip(), _opcion(datos.instrucciones), datos.tipo,
             datos.permite_archivo and admite, vista_previa, datos.estado, siguiente),
        ).fetchone()
    actividad = dict(row)
    actividad["envios"] = 0
    actividad["recursos"] = []
    return actividad


def reorder_activities(credentials, id_taller, datos: OrdenActividades):
    """The specialist drops the fichas into their final order in one shot (drag & drop or arrows)."""
    _especialista(credentials)
    ids = [int(identificador) for identificador in datos.ids]
    if len(set(ids)) != len(ids):
        raise HTTPException(422, "La lista de orden no puede repetir fichas.")
    with connection() as conn:
        if _buscar_taller(id_taller, conn) is None:
            raise HTTPException(404, "El taller ya no existe.")
        actuales = [fila["id_actividad"] for fila in conn.execute(
            "SELECT id_actividad FROM public.taller_actividad WHERE id_taller = %s ORDER BY orden, id_actividad",
            (id_taller,),
        ).fetchall()]
        if set(ids) != set(actuales):
            # The list the client sent no longer matches the course: ask for a reload.
            raise HTTPException(409, "El orden no coincide con las fichas actuales del curso: recarga e intenta de nuevo.")
        for posicion, id_actividad in enumerate(ids, start=1):
            conn.execute(
                "UPDATE public.taller_actividad SET orden = %s WHERE id_actividad = %s",
                (posicion, id_actividad),
            )
    return {"orden": ids}


def update_activity(credentials, id_actividad, datos: ActividadUpdate):
    _especialista(credentials)
    campos = {nombre: valor for nombre, valor in datos.model_dump(exclude_unset=True).items()
              if nombre in CAMPOS_ACTIVIDAD}
    if not campos:
        raise HTTPException(422, "No se recibieron cambios para guardar.")
    if "titulo" in campos:
        campos["titulo"] = campos["titulo"].strip()
    actual = _buscar_actividad(id_actividad)
    # The stored type wins unless this very patch changes it; uploads follow the final type.
    tipo_final = campos.get("tipo", actual["tipo"])
    if tipo_final not in TIPOS_EVIDENCIA and ("tipo" in campos or "permite_archivo" in campos):
        campos["permite_archivo"] = False
    if "vista_previa" in campos and campos["vista_previa"] is None:
        campos["vista_previa"] = _vista_previa_por_defecto(tipo_final)
    with connection() as conn:
        row = conn.execute(
            "UPDATE public.taller_actividad SET %s WHERE id_actividad = %%s "
            "RETURNING id_actividad, id_taller, titulo, instrucciones, tipo, permite_archivo, vista_previa, "
            "estado, creada_en"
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
                           "SELECT 1 FROM public.taller_inscripcion "
                           "WHERE id_taller = %s AND id_paciente = %s AND estado = 'Aceptada'",
                           (actividad["id_taller"], cuenta["id_usuario"]),
                       ).fetchone() is not None)
            if not visible:
                raise HTTPException(404, "Este recurso ya no existe.")
    if recurso is None or recurso["tipo"] != "Archivo" or not recurso["drive_file_id"]:
        raise HTTPException(404, "Este recurso no tiene archivo para mostrar.")
    mime = EXTENSIONES.get(Path(recurso["nombre"]).suffix.lower(), "application/octet-stream")
    return {"nombre": recurso["nombre"], "mime": mime,
            "contenido": drive_service.download_file(recurso["drive_file_id"], mime)}


# ---------------------------------------------------------------- join requests


def _cupos_ocupados(conn, id_taller):
    return conn.execute(
        f"SELECT count(*) AS n FROM public.taller_inscripcion i WHERE i.id_taller = %s AND {OCUPA_CUPO}",
        (id_taller,),
    ).fetchone()["n"]


def request_join(credentials, id_taller, *, upcoming_only=False):
    """A patient asks to enter a published course; the specialist decides later."""
    paciente = _paciente(credentials)
    with connection() as conn:
        taller = _buscar_taller(id_taller, conn, lock=True)
        if taller is None:
            raise HTTPException(404, "El taller ya no existe.")
        if taller["estado"] != "Publicado":
            raise HTTPException(409, "Este curso no está abierto a nuevas solicitudes.")
        actual = conn.execute(
            f"SELECT {ESTADO_SOLICITUD} AS estado, inscrita_en, reserva_pago_hasta, precio_reservado_centavos "
            "FROM public.taller_inscripcion i "
            "WHERE id_taller = %s AND id_paciente = %s",
            (id_taller, paciente["id_usuario"]),
        ).fetchone()
        if actual is not None:
            if actual["estado"] == "Aceptada":
                if upcoming_only:
                    return {"solicitud": "Aceptada", "id": id_taller}
                raise HTTPException(409, "Ya formas parte de este curso.")
            if actual["estado"] in ("Pendiente de pago", "Pago en revisión", "Requiere otro comprobante"):
                return {"solicitud": actual["estado"], "id": id_taller,
                        "reserva_pago_hasta": actual["reserva_pago_hasta"],
                        "precio_reservado_centavos": actual["precio_reservado_centavos"]}
            if actual["estado"] == "Pendiente":
                # Idempotent: the request is already waiting for a decision.
                return {"solicitud": "Pendiente", "id": id_taller, "solicitada_en": actual["inscrita_en"]}
        if upcoming_only:
            today = conn.execute("SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Mazatlan')::date AS hoy").fetchone()["hoy"]
            if taller["fecha_inicio"] is not None and taller["fecha_inicio"] < today:
                raise HTTPException(409, "Esta actividad ya comenzó.")
            occupied = _cupos_ocupados(conn, id_taller)
            if occupied >= taller["cupo_maximo"]:
                raise HTTPException(409, "Esta actividad ya no tiene lugares disponibles.")
        row = conn.execute(
            """INSERT INTO public.taller_inscripcion (id_taller, id_paciente, estado)
               VALUES (%s, %s, 'Pendiente')
               ON CONFLICT (id_taller, id_paciente) DO UPDATE
               SET estado = 'Pendiente', inscrita_en = now(), inscrita_por = NULL,
                   reserva_pago_hasta = NULL, precio_reservado_centavos = NULL,
                   comprobante_estado = NULL, comprobante_motivo = NULL, comprobante_nombre = NULL,
                   comprobante_mime = NULL, comprobante_archivo = NULL, comprobante_en = NULL
               RETURNING inscrita_en""",
            (id_taller, paciente["id_usuario"]),
        ).fetchone()
    return {"solicitud": "Pendiente", "id": id_taller, "solicitada_en": row["inscrita_en"]}



def decide_request(credentials, id_taller, id_paciente, datos: SolicitudDecision):
    """Accept (capacity checked) or reject a pending request; only specialists may."""
    especialista = _especialista(credentials)
    with connection() as conn:
        taller = _buscar_taller(id_taller, conn, lock=True)
        if taller is None:
            raise HTTPException(404, "El taller ya no existe.")
        solicitud = conn.execute(
            f"SELECT id_inscripcion, {ESTADO_SOLICITUD} AS estado, reserva_pago_hasta, precio_reservado_centavos "
            "FROM public.taller_inscripcion i "
            "WHERE id_taller = %s AND id_paciente = %s",
            (id_taller, id_paciente),
        ).fetchone()
        if solicitud and solicitud["estado"] == "Pendiente de pago" and datos.accion == "aceptar":
            return {"solicitud": solicitud["estado"], "id": id_paciente,
                    "reserva_pago_hasta": solicitud["reserva_pago_hasta"],
                    "precio_reservado_centavos": solicitud["precio_reservado_centavos"]}
        if solicitud is None or solicitud["estado"] != "Pendiente":
            raise HTTPException(404, "No hay una solicitud pendiente de esa paciente.")
        if datos.accion == "aceptar":
            if _cupos_ocupados(conn, id_taller) >= taller["cupo_maximo"]:
                raise HTTPException(409, "Todos los lugares de esta actividad están confirmados o reservados.")
            if (taller["precio_centavos"] or 0) > 0:
                reserva = conn.execute(
                    "UPDATE public.taller_inscripcion SET reserva_pago_hasta = "
                    "statement_timestamp() + %s * interval '1 hour', precio_reservado_centavos = %s, inscrita_por = %s "
                    "WHERE id_inscripcion = %s RETURNING reserva_pago_hasta, precio_reservado_centavos",
                    (HORAS_RESERVA_PAGO, taller["precio_centavos"], especialista["id_usuario"], solicitud["id_inscripcion"]),
                ).fetchone()
                return {"solicitud": "Pendiente de pago", "id": id_paciente, **reserva}
            inscritas = conn.execute(
                "SELECT count(*) AS n FROM public.taller_inscripcion "
                "WHERE id_taller = %s AND estado = 'Aceptada'",
                (id_taller,),
            ).fetchone()["n"]
            conn.execute(
                "UPDATE public.taller_inscripcion SET estado = 'Aceptada', inscrita_por = %s "
                "WHERE id_inscripcion = %s",
                (especialista["id_usuario"], solicitud["id_inscripcion"]),
            )
            return {"solicitud": "Aceptada", "id": id_paciente, "inscritas": inscritas + 1}
        conn.execute(
            "UPDATE public.taller_inscripcion SET estado = 'Rechazada' WHERE id_inscripcion = %s",
            (solicitud["id_inscripcion"],),
        )
        return {"solicitud": "Rechazada", "id": id_paciente}


def unroll(credentials, id_taller, id_paciente):
    _especialista(credentials)
    with connection() as conn:
        if _buscar_taller(id_taller, conn) is None:
            raise HTTPException(404, "El taller ya no existe.")
        eliminada = conn.execute(
            "DELETE FROM public.taller_inscripcion WHERE id_taller = %s AND id_paciente = %s AND estado = 'Aceptada' "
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
    if actividad["tipo"] not in TIPOS_EVIDENCIA:
        raise HTTPException(409, "Esta ficha no admite evidencias: solo Actividad y Autoevaluación.")
    if not actividad["permite_archivo"]:
        raise HTTPException(409, "Esta actividad no admite archivos; solo se registra la reflexión.")
    comentario = _opcion(comentario)
    if comentario and len(comentario) > COMENTARIO_MAX:
        raise HTTPException(422, f"El comentario no puede pasar de {COMENTARIO_MAX} caracteres.")
    if archivo is None or not (archivo.filename or "").strip():
        raise HTTPException(422, "Adjunta tu archivo (imagen o PDF) para enviar la actividad.")
    with connection() as conn:
        inscrito = conn.execute(
            "SELECT 1 FROM public.taller_inscripcion "
            "WHERE id_taller = %s AND id_paciente = %s AND estado = 'Aceptada'",
            (actividad["id_taller"], paciente["id_usuario"]),
        ).fetchone()
    if inscrito is None:
        raise HTTPException(403, "Solo las participantes aceptadas en el taller pueden enviar evidencias.")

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


# ---------------------------------------------------------------- chat comments


def _solo_chat(actividad):
    """Comments live in Chat fichas only: everything else answers with a clear 409."""
    if actividad["tipo"] != "Chat":
        raise HTTPException(409, "Esta ficha no es un chat: los comentarios viven en las fichas Chat.")


def _visible_para_paciente(cuenta, actividad):
    """Same visibility as the workshop detail: published course, active ficha, accepted seat."""
    if actividad["taller_estado"] == "Borrador" or actividad["estado"] != "Activa":
        return False
    with connection() as conn:
        return conn.execute(
            "SELECT 1 FROM public.taller_inscripcion "
            "WHERE id_taller = %s AND id_paciente = %s AND estado = 'Aceptada'",
            (actividad["id_taller"], cuenta["id_usuario"]),
        ).fetchone() is not None


def list_comments(credentials, id_actividad):
    """Flat history of one Chat ficha, newest last: participants and the specialist."""
    cuenta = _cuenta(credentials)
    especialista = str(cuenta["tipo"]).strip().lower() in SPECIALIST_TIPOS
    actividad = _buscar_actividad(id_actividad)
    _solo_chat(actividad)
    if not especialista and not _visible_para_paciente(cuenta, actividad):
        raise HTTPException(404, "Esta ficha ya no existe.")
    with connection() as conn:
        rows = conn.execute(
            "SELECT c.id_comentario, c.id_autor, c.texto, c.creada_en, c.actualizada_en, u.nombre AS autor "
            "FROM public.taller_comentario c JOIN public.usuario u ON u.id_usuario = c.id_autor "
            "WHERE c.id_actividad = %s ORDER BY c.creada_en, c.id_comentario",
            (id_actividad,),
        ).fetchall()
    return [dict(row, propio=row["id_autor"] == cuenta["id_usuario"]) for row in rows]


def add_comment(credentials, id_actividad, datos: ComentarioCreate):
    """Only accepted participants write in the course chat."""
    paciente = _paciente(credentials)
    actividad = _buscar_actividad(id_actividad)
    _solo_chat(actividad)
    if actividad["taller_estado"] == "Borrador" or actividad["estado"] != "Activa":
        # Invisible to patients, exactly like the rest of the course content.
        raise HTTPException(404, "Esta ficha ya no existe.")
    if actividad["taller_estado"] == "Cerrado":
        raise HTTPException(409, "Este curso ya cerró: la conversación queda solo de lectura.")
    texto = _opcion(datos.texto)
    if not texto:
        raise HTTPException(422, "Escribe tu comentario antes de enviarlo.")
    with connection() as conn:
        inscrito = conn.execute(
            "SELECT 1 FROM public.taller_inscripcion "
            "WHERE id_taller = %s AND id_paciente = %s AND estado = 'Aceptada'",
            (actividad["id_taller"], paciente["id_usuario"]),
        ).fetchone()
        if inscrito is None:
            raise HTTPException(403, "Solo las participantes aceptadas pueden comentar en el curso.")
        row = conn.execute(
            "INSERT INTO public.taller_comentario (id_actividad, id_autor, texto) VALUES (%s, %s, %s) "
            "RETURNING id_comentario, texto, creada_en, actualizada_en",
            (id_actividad, paciente["id_usuario"], texto),
        ).fetchone()
    return dict(row, id_autor=paciente["id_usuario"], autor=paciente["nombre"], propio=True)


def update_comment(credentials, id_actividad, id_comentario, datos: ComentarioUpdate):
    """The author alone rewrites her message (the edit date records the change)."""
    paciente = _paciente(credentials)
    texto = _opcion(datos.texto)
    if not texto:
        raise HTTPException(422, "El comentario no puede quedar vacío.")
    with connection() as conn:
        fila = conn.execute(
            "SELECT id_autor FROM public.taller_comentario WHERE id_comentario = %s AND id_actividad = %s",
            (id_comentario, id_actividad),
        ).fetchone()
    if fila is None:
        raise HTTPException(404, "Este comentario ya no existe.")
    if fila["id_autor"] != paciente["id_usuario"]:
        raise HTTPException(403, "Solo quien escribió el comentario puede editarlo.")
    with connection() as conn:
        row = conn.execute(
            "UPDATE public.taller_comentario SET texto = %s, actualizada_en = now() "
            "WHERE id_comentario = %s RETURNING id_comentario, id_autor, texto, creada_en, actualizada_en",
            (texto, id_comentario),
        ).fetchone()
    return dict(row, autor=paciente["nombre"], propio=True)


def delete_comment(credentials, id_actividad, id_comentario):
    """The author deletes her own message; the specialist may remove any of them."""
    cuenta = _cuenta(credentials)
    especialista = str(cuenta["tipo"]).strip().lower() in SPECIALIST_TIPOS
    if not especialista:
        cuenta = _paciente(credentials)  # any other role is turned away with 403
    with connection() as conn:
        fila = conn.execute(
            "SELECT id_autor FROM public.taller_comentario WHERE id_comentario = %s AND id_actividad = %s",
            (id_comentario, id_actividad),
        ).fetchone()
        if fila is None:
            raise HTTPException(404, "Este comentario ya no existe.")
        if not especialista and fila["id_autor"] != cuenta["id_usuario"]:
            raise HTTPException(403, "Solo quien escribió el comentario puede borrarlo.")
        conn.execute("DELETE FROM public.taller_comentario WHERE id_comentario = %s", (id_comentario,))
    return {"comentario": False, "id": id_comentario}
