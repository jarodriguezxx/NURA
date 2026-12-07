"""Business logic for talleres, actividades, inscripciones and evidencias.

Roles: only specialists (Nutrióloga / Psicóloga) administer workshops; enrolled patients
read them and upload evidence. Files travel straight to Google Drive, and only the secure
webViewLink is stored in PostgreSQL.
"""
from app.upload_limits import upload_limit
import logging
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

from fastapi import HTTPException, UploadFile
from psycopg.types.json import Jsonb

from ..autenticacion.service import SPECIALIST_TIPOS, authenticated_user_id, _demo_mode
from ..autenticacion import google_service as google
from . import drive_service
from .database import connection
from .schemas import (ActividadCreate, ActividadUpdate, ComentarioCreate, ComentarioUpdate, EvidenciaUpdate,
                      OrdenActividades, RecursoCreate, RecursoUpdate, SolicitudDecision, TIPOS_EVIDENCIA,
                      TallerCreate, TallerUpdate)

MAX_BYTES = upload_limit(10)
CHUNK_BYTES = 1024 * 1024
COMENTARIO_MAX = 2000
EXTENSIONES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".pdf": "application/pdf"}
logger = logging.getLogger("nura.talleres")
CAMPOS_PROGRAMA = ("tipo_programa", "numero_sesiones", "hora_inicio", "ponente", "calendario",
                   "precio_centavos", "confirmacion_automatica", "sede", "fecha_pago_inicio", "fecha_pago_fin")
CAMPOS_PROGRAMA_PRIVADOS = ("enlace",)
CAMPOS_TALLER = ("nombre", "descripcion", "palabras_clave", "fecha_inicio", "fecha_fin", "modalidad",
                 "cupo_maximo", "estado") + CAMPOS_PROGRAMA + CAMPOS_PROGRAMA_PRIVADOS
CAMPOS_ACTIVIDAD = ("titulo", "instrucciones", "tipo", "permite_archivo", "vista_previa", "estado")

_TALLER_COLUMNS = ("id_taller", "nombre", "descripcion", "palabras_clave", "fecha_inicio", "fecha_fin",
                   "modalidad", "cupo_maximo", "estado", "carpeta_drive_id", "creada_por", "creada_en",
                   "export_drive_file_id", "export_generada_en") + CAMPOS_PROGRAMA + CAMPOS_PROGRAMA_PRIVADOS
_MIXTA = "En línea y presencial"
ZONA_HORARIA = "America/Mazatlan"
HORAS_RESERVA_PAGO = 48

HORAS_MINIMAS_PAGO_ANTES_INICIO = 3


def _parse_hora(hora):
    valor = str(hora or "00:00").strip() or "00:00"
    if len(valor) == 5:
        valor = f"{valor}:00"
    partes = [int(x) for x in valor.split(":")[:3]]
    while len(partes) < 3:
        partes.append(0)
    return partes[0], partes[1], partes[2]


def _inicio_actividad_utc(curso):
    """Primer inicio real de la actividad (UTC). Usa calendario; fallback a fecha/hora."""
    calendario = curso.get("calendario") or []
    if isinstance(calendario, str):
        try:
            import json
            calendario = json.loads(calendario)
        except Exception:
            calendario = []
    tz = ZoneInfo(ZONA_HORARIA)
    momentos = []
    for sesion in calendario:
        if not isinstance(sesion, dict):
            continue
        fecha = str(sesion.get("fecha") or "").strip()[:10]
        if not fecha:
            continue
        try:
            dia = date.fromisoformat(fecha)
            hh, mm, ss = _parse_hora(sesion.get("hora"))
            momentos.append(datetime(dia.year, dia.month, dia.day, hh, mm, ss, tzinfo=tz).astimezone(timezone.utc))
        except Exception:
            continue
    if momentos:
        return min(momentos)
    inicio = curso.get("fecha_inicio")
    if not inicio:
        return None
    try:
        dia = inicio if hasattr(inicio, "year") and not isinstance(inicio, str) else date.fromisoformat(str(inicio)[:10])
        hh, mm, ss = _parse_hora(curso.get("hora_inicio"))
        return datetime(dia.year, dia.month, dia.day, hh, mm, ss, tzinfo=tz).astimezone(timezone.utc)
    except Exception:
        return None


def _limite_pago_efectivo(curso, momento=None, *, origen=None):
    """Límite real para enviar pago.

    Regla de actividades:
    - Nunca después de 3 horas antes de la primera sesión.
    - Si la reserva se originó antes del día de inicio, se libera al inicio del
      día de la actividad (cierre del día previo).
    - Si la reserva se tomó/liberó el mismo día de inicio, se permite hasta 3
      horas antes del inicio (si aún hay margen).
    - También respeta el periodo configurado/legado.
    `origen` es el momento en que se aprobó/tomó la reserva; si es None se asume
    reserva previa (conservador) para liberar cupos existentes.
    """
    base = momento.astimezone(timezone.utc) if momento else datetime.now(timezone.utc)
    inicio, fin = curso.get("fecha_pago_inicio"), curso.get("fecha_pago_fin")
    tz = ZoneInfo(ZONA_HORARIA)
    if inicio and fin:
        limite_periodo = datetime(fin.year, fin.month, fin.day, tzinfo=tz) + timedelta(days=1)
        candidatos = [limite_periodo.astimezone(timezone.utc)]
    else:
        candidatos = [base + timedelta(hours=HORAS_RESERVA_PAGO)]
    inicio_utc = _inicio_actividad_utc(curso)
    if inicio_utc:
        candidatos.append(inicio_utc - timedelta(hours=HORAS_MINIMAS_PAGO_ANTES_INICIO))
        dia_inicio_local = inicio_utc.astimezone(tz).date()
        cierre_dia_previo = datetime(dia_inicio_local.year, dia_inicio_local.month, dia_inicio_local.day, tzinfo=tz).astimezone(timezone.utc)
        origen_dt = origen
        if origen_dt is not None and getattr(origen_dt, "tzinfo", None) is None:
            origen_dt = origen_dt.replace(tzinfo=timezone.utc)
        origen_mismo_dia = bool(origen_dt and origen_dt.astimezone(tz).date() >= dia_inicio_local)
        if not origen_mismo_dia:
            candidatos.append(cierre_dia_previo)
    return min(candidatos)


def _actividad_sin_margen_pago(curso, momento=None):
    inicio_utc = _inicio_actividad_utc(curso)
    if not inicio_utc:
        return False
    base = momento.astimezone(timezone.utc) if momento else datetime.now(timezone.utc)
    return base > (inicio_utc - timedelta(hours=HORAS_MINIMAS_PAGO_ANTES_INICIO))
RESERVA_PAGO_VIGENTE = """(i.estado = 'Pendiente' AND
    (i.reserva_pago_hasta > statement_timestamp() OR i.comprobante_estado = 'revision')
    AND (i.comprobante_estado = 'revision' OR t.fecha_inicio IS NULL OR (
        statement_timestamp() < ((t.fecha_inicio::timestamp + coalesce(t.hora_inicio, '00:00'::time)) AT TIME ZONE 'America/Mazatlan') - interval '3 hours'
        AND (
            (i.inscrita_en AT TIME ZONE 'America/Mazatlan')::date >= t.fecha_inicio
            OR statement_timestamp() < (t.fecha_inicio::timestamp AT TIME ZONE 'America/Mazatlan')
        )
    )))"""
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


MENSAJE_GOOGLE = ("Vincula tu cuenta con Google desde tu perfil (Cuentas conectadas) "
                  "para acceder a las actividades y recursos.")


def _google_disponible():
    """El requisito solo se exige cuando vincular con Google es realmente posible:
    en modo demo o sin GOOGLE_CLIENT_ID no existe forma de vincular y bloquearían a todos."""
    try:
        return not _demo_mode() and bool(google.client_id())
    except Exception:
        return False


def _exige_cuenta_google(conn, id_usuario):
    """Paciente con cuenta NURA vinculada a Google. Garantiza que su correo sea una cuenta
    Google real, así el permiso de lector en Drive siempre funciona."""
    if not _google_disponible():
        return
    vinculada = conn.execute(
        "SELECT 1 FROM public.cuenta_social WHERE id_usuario = %s AND proveedor = 'google'",
        (id_usuario,),
    ).fetchone()
    if vinculada is None:
        raise HTTPException(403, MENSAJE_GOOGLE)


def _curso_congelado(estado):
    """Un curso Cerrado queda congelado: el historial de la paciente muestra exactamente
    lo que vivió. Toda edición se rechaza; para retomar el material se crea una nueva edición."""
    if estado == "Cerrado":
        raise HTTPException(409, "Este curso está cerrado y su historial queda congelado: no se puede editar. "
                                 "Crea una nueva edición para retomarlo.")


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
    datos["confirmacion_automatica"] = False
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
                "(SELECT count(*) FROM public.taller_inscripcion i "
                " WHERE i.id_taller = t.id_taller AND i.comprobante_estado = 'revision' "
                " AND (i.inscrita_por = %s OR t.creada_por = %s)) AS comprobantes_pendientes, "
                "(SELECT count(*) FROM public.taller_actividad a WHERE a.id_taller = t.id_taller) AS actividades "
                "FROM public.taller t "
                "WHERE (%s = '' OR lower(t.nombre) LIKE %s OR lower(coalesce(t.descripcion, '')) LIKE %s) "
                "AND (%s::text IS NULL OR t.estado = %s) "
                "ORDER BY t.creada_en DESC, t.id_taller DESC",
                (cuenta["id_usuario"], cuenta["id_usuario"], termino, filtro, filtro, estado, estado),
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
                               "comprobantes_pendientes": row["comprobantes_pendientes"],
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
    campos["confirmacion_automatica"] = False
    calendario = datos["calendario"]
    modalidad = datos["modalidad"]
    if "sede" in campos or (actual and modalidad != actual["modalidad"]):
        campos["sede"] = _opcion(datos["sede"]) if modalidad == "Presencial" else None
    if "enlace" in campos or (actual and modalidad != actual["modalidad"]):
        campos["enlace"] = _enlace_sesion(datos["enlace"]) if modalidad == "En línea" else None
    if calendario:
        # Conservar el inicio explicito; clientes anteriores pueden derivarlo
        # de las sesiones cuando no enviaron una fecha de inicio.
        fechas = sorted({str(sesion["fecha"]) for sesion in calendario})
        modalidades = {sesion["modalidad"] for sesion in calendario}
        if len(fechas) != len(calendario):
            raise HTTPException(422, "Asigna una sola modalidad a cada fecha.")
        if datos["modalidad"] == _MIXTA:
            if len(modalidades) != 2:
                raise HTTPException(422, "Agrega al menos una fecha en línea y una presencial.")
        elif any(modalidad != datos["modalidad"] for modalidad in modalidades):
            raise HTTPException(422, "Las sesiones deben usar la modalidad de la actividad.")
        primera_sesion = date.fromisoformat(fechas[0])
        inicio_programa = datos.get("fecha_inicio") or primera_sesion
        if inicio_programa > primera_sesion:
            raise HTTPException(422, "Las sesiones no pueden ser anteriores al inicio del curso.")
        campos["fecha_inicio"] = inicio_programa
        campos["fecha_fin"] = date.fromisoformat(fechas[-1])
        campos["numero_sesiones"] = len(fechas)
    elif datos["modalidad"] == _MIXTA:
        if not actual or actual["modalidad"] != _MIXTA or actual["calendario"] or "calendario" in campos:
            raise HTTPException(422, "Agrega las fechas en línea y presenciales.")
    else:
        inicio, fin = datos["fecha_inicio"], datos["fecha_fin"]
        if inicio and fin and fin < inicio:
            raise HTTPException(422, "La fecha de cierre debe ser igual o posterior a la de inicio.")
    apertura, cierre = datos.get('fecha_pago_inicio'), datos.get('fecha_pago_fin')
    if (datos.get('precio_centavos') or 0) <= 0:
        campos['confirmacion_automatica'] = False
        if apertura or cierre or (actual and (actual.get('fecha_pago_inicio') or actual.get('fecha_pago_fin'))):
            campos['fecha_pago_inicio'] = campos['fecha_pago_fin'] = None
    else:
        if bool(apertura) != bool(cierre):
            raise HTTPException(422, 'Completa el inicio y la fecha límite de pago.')
        if apertura and cierre < apertura:
            raise HTTPException(422, 'La fecha límite de pago debe ser igual o posterior al inicio de pagos.')
        primera = campos.get('fecha_inicio', datos.get('fecha_inicio'))
        if cierre and primera and cierre > primera:
            raise HTTPException(422, 'La fecha límite de pago no puede ser posterior al inicio de la actividad.')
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
            _exige_cuenta_google(conn, cuenta["id_usuario"])
        # Only Activa activities reach patients; specialists see every state.
        actividades = conn.execute(
            "SELECT a.id_actividad, a.titulo, a.instrucciones, a.tipo, a.permite_archivo, a.vista_previa, "
            "a.estado, a.activada_en, a.creada_en, "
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
                "e.drive_file_id, e.drive_enlace, e.enviada_en "
                "FROM public.taller_evidencia e JOIN public.taller_actividad a "
                "ON a.id_actividad = e.id_actividad "
                "WHERE e.id_paciente = %s AND a.id_taller = %s ORDER BY e.enviada_en DESC",
                (cuenta["id_usuario"], id_taller),
            ).fetchall()
            for enviada in enviadas:
                propios.setdefault(enviada["id_actividad"], []).append(dict(enviada))
            # Lazy sharing: resources of private fichas and her own evidence open in Drive
            # because the backend grants her Google email reader access (idempotent).
            for fila in conn.execute(
                "SELECT r.drive_file_id FROM public.taller_recurso r "
                "JOIN public.taller_actividad a ON a.id_actividad = r.id_actividad "
                "WHERE a.id_taller = %s AND a.vista_previa = false AND r.drive_file_id IS NOT NULL",
                (id_taller,),
            ).fetchall():
                drive_service.asegurar_lectura_correo(fila["drive_file_id"], cuenta["correo"])
            for enviada in enviadas:
                drive_service.asegurar_lectura_correo(enviada["drive_file_id"], cuenta["correo"])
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
                "i.comprobante_en, i.comprobante_version, "
                "i.comprobante_estado = 'revision' AS comprobante_pendiente "
                "FROM public.taller_inscripcion i JOIN public.usuario u ON u.id_usuario = i.id_paciente "
                "JOIN public.taller t ON t.id_taller = i.id_taller "
                f"WHERE i.id_taller = %(taller)s AND ({RESERVA_PAGO_VIGENTE} "
                "OR (i.estado = 'Aceptada' AND i.comprobante_estado = 'revision')) "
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
    if especialista:
        # Audit dossier state so the screen shows the button with its last generation.
        detalle["dossier"] = drive_service.enlace_archivo(taller["export_drive_file_id"])
        detalle["dossier_generada_en"] = taller["export_generada_en"]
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
            "a.estado, a.activada_en, a.creada_en "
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


def delete_workshop(credentials, id_taller):
    """Delete unused course content; retain Drive files reused by other editions."""
    _especialista(credentials)
    with connection() as conn:
        taller = _buscar_taller(id_taller, conn, lock=True)
        if taller is None:
            raise HTTPException(404, "El curso ya no existe. Actualiza la lista de actividades.")
        # Block FK inserts into activities while checking participant history.
        conn.execute("SELECT id_actividad FROM public.taller_actividad "
                     "WHERE id_taller = %s ORDER BY id_actividad FOR UPDATE", (id_taller,)).fetchall()
        historial = conn.execute(
            "SELECT EXISTS (SELECT 1 FROM public.taller_inscripcion WHERE id_taller = %s AND ("
            "estado <> 'Rechazada' OR inscrita_por IS NOT NULL OR reserva_pago_hasta IS NOT NULL "
            "OR pago_desde IS NOT NULL OR precio_reservado_centavos IS NOT NULL "
            "OR comprobante_estado IS NOT NULL OR comprobante_archivo IS NOT NULL "
            "OR comprobante_nombre IS NOT NULL OR comprobante_mime IS NOT NULL "
            "OR comprobante_en IS NOT NULL OR comprobante_motivo IS NOT NULL OR comprobante_version > 0)) "
            "OR EXISTS (SELECT 1 FROM public.taller_evidencia e JOIN public.taller_actividad a "
            "ON a.id_actividad = e.id_actividad WHERE a.id_taller = %s) "
            "OR EXISTS (SELECT 1 FROM public.taller_comentario c JOIN public.taller_actividad a "
            "ON a.id_actividad = c.id_actividad WHERE a.id_taller = %s) AS existe",
            (id_taller, id_taller, id_taller),
        ).fetchone()['existe']
        # Past reminders are administrative remnants, not participant/payment history.
        # Future sessions remain protected; legacy installations may not have this table.
        if conn.execute("SELECT to_regclass('public.taller_recordatorio') AS tabla").fetchone()['tabla']:
            historial = historial or conn.execute(
                "SELECT EXISTS (SELECT 1 FROM public.taller_recordatorio WHERE id_taller = %s "
                "AND inicio > statement_timestamp()) AS existe",
                (id_taller,),
            ).fetchone()['existe']
        if historial:
            raise HTTPException(409, "Este curso tiene solicitudes pendientes, inscripciones o historial que no se puede eliminar. "
                                     "Consérvalo cerrado para mantener su información.")
        conn.execute("DELETE FROM public.taller WHERE id_taller = %s", (id_taller,))
    return {"eliminado": True, "id": id_taller}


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
        _curso_congelado(actual["estado"])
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
    _regenerar_dossier(id_taller)
    return _publico(row, incluye_enlace=True)


def duplicate_workshop(credentials, id_taller):
    """New edition: same material, fresh course. The frozen history of the original stays
    untouched; fichas and recursos are copied, Drive files are reused by id (no bytes copied),
    and enrollments, evidence and chat start empty. The copy is born in Borrador."""
    especialista = _especialista(credentials)
    with connection() as conn:
        origen = _buscar_taller(id_taller, conn, lock=True)
        if origen is None:
            raise HTTPException(404, "El taller ya no existe.")
        nuevo_nombre = f"{origen['nombre']} (nueva edición)"
        nuevo = conn.execute(
            "INSERT INTO public.taller (nombre, descripcion, palabras_clave, fecha_inicio, fecha_fin, "
            "modalidad, cupo_maximo, estado, carpeta_drive_id, creada_por, creada_en, "
            "tipo_programa, numero_sesiones, hora_inicio, ponente, calendario, precio_centavos, "
            "confirmacion_automatica, sede, enlace) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, 'Borrador', NULL, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) "
            "RETURNING id_taller, nombre",
            (nuevo_nombre, origen["descripcion"], list(origen["palabras_clave"] or []),
             origen["fecha_inicio"], origen["fecha_fin"], origen["modalidad"], origen["cupo_maximo"],
             especialista["id_usuario"], datetime.now(timezone.utc), origen["tipo_programa"],
             origen["numero_sesiones"], origen["hora_inicio"], origen["ponente"],
             Jsonb(origen["calendario"] or []), origen["precio_centavos"],
             False, origen["sede"], origen["enlace"]),
        ).fetchone()
        fichas = conn.execute(
            "SELECT id_actividad, titulo, instrucciones, tipo, permite_archivo, vista_previa, estado, orden "
            "FROM public.taller_actividad WHERE id_taller = %s ORDER BY orden, id_actividad",
            (id_taller,),
        ).fetchall()
        mapa = {}
        for ficha in fichas:
            copia = conn.execute(
                "INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, "
                "vista_previa, estado, orden, creada_en) "
                "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, now()) RETURNING id_actividad",
                (nuevo["id_taller"], ficha["titulo"], ficha["instrucciones"], ficha["tipo"],
                 ficha["permite_archivo"], ficha["vista_previa"], ficha["estado"], ficha["orden"]),
            ).fetchone()
            mapa[ficha["id_actividad"]] = copia["id_actividad"]
        recursos = 0
        for vieja, nueva in mapa.items():
            recursos += conn.execute(
                "INSERT INTO public.taller_recurso (id_actividad, tipo, nombre, url, drive_file_id, creada_en) "
                "SELECT %s, tipo, nombre, url, drive_file_id, now() FROM public.taller_recurso "
                "WHERE id_actividad = %s",
                (nueva, vieja),
            ).rowcount
    return {"id_taller": nuevo["id_taller"], "nombre": nuevo["nombre"],
            "fichas": len(mapa), "recursos": recursos}


# ------------------------------------------------------------------ dossier
#
# Audit PDF for the person managing the course. It lives inside the course's own
# Drive folder and is always rewritten in place (same drive_file_id), so its link
# never changes and Drive keeps the previous contents as versions. It contains
# personal data of participants, so it never gets sharing permissions.

NOMBRE_DOSSIER = "Dossier del curso.pdf"
MIME_DOSSIER = "application/pdf"


def _regenerar_dossier(id_taller):
    """Best effort: rebuild the dossier after a content/participants change. A Drive
    failure never breaks the mutation; the manual export button is the retry path."""
    try:
        _subir_dossier(id_taller)
    except Exception:
        logger.warning("No se pudo regenerar el dossier del taller %s", id_taller, exc_info=True)


def _datos_dossier(id_taller):
    """Everything the dossier documents, read fresh in one connection."""
    with connection() as conn:
        taller = conn.execute(
            "SELECT * FROM public.taller WHERE id_taller = %s",
            (id_taller,),
        ).fetchone()
        if taller is None:
            raise HTTPException(404, "El taller ya no existe.")
        fichas = conn.execute(
            "SELECT id_actividad, titulo, instrucciones, tipo, permite_archivo, vista_previa, estado, orden, creada_en "
            "FROM public.taller_actividad WHERE id_taller = %s ORDER BY orden, creada_en, id_actividad",
            (id_taller,),
        ).fetchall()
        recursos = conn.execute(
            "SELECT r.id_actividad, r.tipo, r.nombre, r.url, r.creada_en "
            "FROM public.taller_recurso r JOIN public.taller_actividad a ON a.id_actividad = r.id_actividad "
            "WHERE a.id_taller = %s ORDER BY r.creada_en, r.id_recurso",
            (id_taller,),
        ).fetchall()
        inscritas = conn.execute(
            "SELECT u.nombre, u.correo, i.inscrita_en FROM public.taller_inscripcion i "
            "JOIN public.usuario u ON u.id_usuario = i.id_paciente "
            "WHERE i.id_taller = %s AND i.estado = 'Aceptada' ORDER BY i.inscrita_en, u.nombre",
            (id_taller,),
        ).fetchall()
        solicitudes = conn.execute(
            "SELECT u.nombre, u.correo, i.inscrita_en AS solicitada_en FROM public.taller_inscripcion i "
            "JOIN public.usuario u ON u.id_usuario = i.id_paciente "
            "WHERE i.id_taller = %s AND i.estado = 'Pendiente' ORDER BY i.inscrita_en, u.nombre",
            (id_taller,),
        ).fetchall()
        evidencias = conn.execute(
            "SELECT a.id_actividad, u.nombre AS paciente, e.archivo_nombre, e.comentario, e.enviada_en "
            "FROM public.taller_evidencia e "
            "JOIN public.taller_actividad a ON a.id_actividad = e.id_actividad "
            "JOIN public.usuario u ON u.id_usuario = e.id_paciente "
            "WHERE a.id_taller = %s ORDER BY e.enviada_en DESC",
            (id_taller,),
        ).fetchall()
    return taller, fichas, recursos, inscritas, solicitudes, evidencias


def _latin(texto):
    """fpdf2 core fonts are latin-1: replace anything outside (em dashes, emojis...)."""
    return str(texto).encode("latin-1", "replace").decode("latin-1")


def _o(valor, sustituto="—"):
    if valor in (None, ""):
        return sustituto
    return valor


def _fecha(valor):
    if valor in (None, ""):
        return "—"
    if isinstance(valor, datetime):
        return valor.strftime("%d/%m/%Y %H:%M")
    if hasattr(valor, "strftime"):
        return valor.strftime("%d/%m/%Y")
    return str(valor)


def _moneda(centavos):
    """Etiqueta de inscripción: por confirmar (unset), Gratuita (0) o precio."""
    if centavos is None:
        return "Inscripción por confirmar"
    return "Gratuita" if centavos == 0 else f"${centavos / 100:,.2f} MXN"


def _generar_dossier_pdf(taller, fichas, recursos, inscritas, solicitudes, evidencias):
    """Bytes of the audit PDF. Section per topic, fichas in their current order."""
    from fpdf import FPDF
    from fpdf.enums import XPos, YPos

    def siguiente():
        return {"new_x": XPos.LMARGIN, "new_y": YPos.NEXT}

    por_ficha = {}
    for recurso in recursos:
        por_ficha.setdefault(recurso["id_actividad"], []).append(dict(recurso))
    envios_por_ficha = {}
    for envio in evidencias:
        envios_por_ficha.setdefault(envio["id_actividad"], []).append(dict(envio))

    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=16)
    pdf.add_page()

    # Encabezado y datos generales del curso.
    pdf.set_font("helvetica", "B", 10)
    pdf.set_text_color(122, 66, 110)
    pdf.cell(0, 6, _latin("NURA · Dossier del curso"), **siguiente())
    pdf.set_text_color(0)
    pdf.set_font("helvetica", "B", 18)
    pdf.multi_cell(0, 9, _latin(taller["nombre"]), **siguiente())
    pdf.set_font("helvetica", "", 11)
    pdf.multi_cell(0, 6, _latin(f"Documento generado el "
                                f"{datetime.now(timezone.utc).strftime('%d/%m/%Y %H:%M')} (UTC)"), **siguiente())
    pdf.ln(2)

    def titulo_seccion(texto):
        pdf.ln(3)
        pdf.set_font("helvetica", "B", 13)
        pdf.set_fill_color(241, 236, 239)
        pdf.cell(0, 8, _latin(texto), fill=True, **siguiente())
        pdf.ln(1)
        pdf.set_font("helvetica", "", 10)

    def linea(etiqueta, valor):
        pdf.multi_cell(0, 6, _latin(f"{etiqueta}: {_o(valor)}"), **siguiente())

    titulo_seccion("Datos del curso")

    def linea_si(etiqueta, valor, formato=None):
        """Print only the form fields the specialist actually filled: an empty optional
        field simply does not exist in the PDF instead of printing a wall of '—'."""
        if valor in (None, ""):
            return
        pdf.multi_cell(0, 6, _latin(f"{etiqueta}: {formato(valor) if formato else valor}"), **siguiente())

    # Same fields, order and labels as TallerForm.jsx: ponente only for Conferencia
    # and one block per session in every modality. Legacy activities without a calendar
    # keep their original single-date fields, just as the edit form synthesizes them.
    linea_si("Tipo de actividad", taller["tipo_programa"])
    linea_si("Descripción", taller["descripcion"])
    if taller["palabras_clave"]:
        linea_si("Palabras clave", ", ".join(taller["palabras_clave"]))
    if taller["tipo_programa"] == "Conferencia":
        linea_si("Ponente", taller["ponente"])
    linea_si("Modalidad", taller["modalidad"])
    linea_si("Cupo total", taller["cupo_maximo"])
    linea("Inscripción", _moneda(taller["precio_centavos"]))
    if (taller['precio_centavos'] or 0) > 0:
        linea_si('Inicio de pagos', taller.get('fecha_pago_inicio'), lambda valor: f"{_fecha(valor)} 00:00")
        linea_si('Fecha límite de pago', taller.get('fecha_pago_fin'), lambda valor: f"{_fecha(valor)} 23:59")

    linea_si("Estado", taller["estado"])

    titulo_seccion("Fechas y sesiones")
    sesiones = taller["calendario"] or []
    if not sesiones:
        linea_si("Fecha de inicio", taller["fecha_inicio"], _fecha)
        linea_si("Fecha de cierre", taller["fecha_fin"], _fecha)
        linea_si("Número de sesiones", taller["numero_sesiones"])
        linea_si("Hora de inicio", taller["hora_inicio"], lambda hora: hora.strftime("%H:%M"))
        if taller["modalidad"] == "Presencial":
            linea_si("Sede o dirección", taller["sede"])
        else:
            linea_si("Enlace para inscritas", taller["enlace"])
    for indice, sesion in enumerate(sesiones, start=1):
        partes = [f"Sesión {indice}: {_fecha(sesion.get('fecha'))}"]
        if sesion.get("hora"):
            partes.append(f"Hora: {str(sesion['hora'])[:5]}")
        partes.append(f"Modalidad: {sesion.get('modalidad') or '—'}")
        if sesion.get("sede"):
            partes.append(f"Sede: {sesion['sede']}")
        if sesion.get("enlace"):
            partes.append(f"Enlace: {sesion['enlace']}")
        pdf.multi_cell(0, 6, _latin(" · ".join(partes)), **siguiente())

    titulo_seccion(f"Fichas ({len(fichas)})")
    if not fichas:
        pdf.multi_cell(0, 6, _latin("Este curso todavía no tiene fichas."), **siguiente())
    for indice, ficha in enumerate(fichas, start=1):
        detalles = [ficha["tipo"], ficha["estado"],
                    "Vista previa" if ficha["vista_previa"] else "Sin vista previa",
                    "Admite archivo" if ficha["permite_archivo"] else "Sin archivo"]
        pdf.set_font("helvetica", "B", 10)
        pdf.multi_cell(0, 7, _latin(f"{indice}. {ficha['titulo']}"),
                       **siguiente())
        pdf.set_font("helvetica", "", 9)
        pdf.multi_cell(0, 5, _latin(" · ".join(str(d) for d in detalles if d)), **siguiente())
        if ficha["instrucciones"]:
            pdf.multi_cell(0, 5, _latin(ficha["instrucciones"]), **siguiente())
        lista = por_ficha.get(ficha["id_actividad"], [])
        if lista:
            pdf.set_font("helvetica", "", 9)
            for recurso in lista:
                enlace = f" — {recurso['url']}" if recurso["url"] else ""
                pdf.multi_cell(0, 5, _latin(f"   Recurso ({recurso['tipo']}): {recurso['nombre']}{enlace}"),
                               **siguiente())
        envios = envios_por_ficha.get(ficha["id_actividad"], [])
        pdf.multi_cell(0, 5, _latin(f"   Evidencias recibidas: {len(envios)}"), **siguiente())
        pdf.ln(1)

    titulo_seccion(f"Participantes inscritas ({len(inscritas)})")
    if not inscritas:
        pdf.multi_cell(0, 6, _latin("Nadie está inscrita todavía."), **siguiente())
    for inscrita in inscritas:
        pdf.multi_cell(0, 6, _latin(f"{inscrita['nombre']} <{inscrita['correo']}> · "
                                    f"inscrita el {_fecha(inscrita['inscrita_en'])}"), **siguiente())

    titulo_seccion(f"Solicitudes pendientes ({len(solicitudes)})")
    if not solicitudes:
        pdf.multi_cell(0, 6, _latin("No hay solicitudes pendientes."), **siguiente())
    for solicitud in solicitudes:
        pdf.multi_cell(0, 6, _latin(f"{solicitud['nombre']} <{solicitud['correo']}> · "
                                    f"solicitó el {_fecha(solicitud['solicitada_en'])}"), **siguiente())

    titulo_seccion(f"Evidencias ({len(evidencias)})")
    if not evidencias:
        pdf.multi_cell(0, 6, _latin("Todavía no hay evidencias enviadas."), **siguiente())
    titulos = {ficha["id_actividad"]: ficha["titulo"] for ficha in fichas}
    for envio in evidencias:
        comentario = f" — «{envio['comentario']}»" if envio["comentario"] else ""
        pdf.multi_cell(0, 6, _latin(f"{envio['paciente']} · {titulos.get(envio['id_actividad'], 'Ficha')} · "
                                    f"archivo: {_o(envio['archivo_nombre'], 'solo reflexión')} · "
                                    f"{_fecha(envio['enviada_en'])}{comentario}"), **siguiente())

    return bytes(pdf.output())


def _subir_dossier(id_taller):
    """Generate the PDF and rewrite it in the course folder, reusing the stored id."""
    taller, fichas, recursos, inscritas, solicitudes, evidencias = _datos_dossier(id_taller)
    documento = _generar_dossier_pdf(taller, fichas, recursos, inscritas, solicitudes, evidencias)
    carpeta = drive_service.child_folder(drive_service.root_folder(), taller["nombre"],
                                         taller["carpeta_drive_id"])
    if carpeta != taller["carpeta_drive_id"]:
        with connection() as conn:
            conn.execute("UPDATE public.taller SET carpeta_drive_id = %s WHERE id_taller = %s",
                         (carpeta, id_taller))
    if taller["export_drive_file_id"]:
        archivo_id, enlace = drive_service.update_file(taller["export_drive_file_id"], NOMBRE_DOSSIER,
                                                       MIME_DOSSIER, documento)
    else:
        archivo_id, enlace = drive_service.upload_file(carpeta, NOMBRE_DOSSIER, MIME_DOSSIER, documento)
    generada = datetime.now(timezone.utc)
    with connection() as conn:
        conn.execute("UPDATE public.taller SET export_drive_file_id = %s, export_generada_en = %s "
                     "WHERE id_taller = %s", (archivo_id, generada, id_taller))
    return {"dossier": enlace, "generada_en": generada}


def exportar_dossier(credentials, id_taller):
    """Manual export from the course screen: allowed in any state, even a closed course
    (generating the audit PDF is a read; the freeze only blocks content edits)."""
    _especialista(credentials)
    return _subir_dossier(id_taller)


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
        taller = _buscar_taller(id_taller, conn)
        if taller is None:
            raise HTTPException(404, "El taller ya no existe.")
        _curso_congelado(taller["estado"])
        # New fichas land at the end of the flow; the specialist reorders them afterwards.
        siguiente = conn.execute(
            "SELECT coalesce(max(orden), 0) + 1 AS n FROM public.taller_actividad WHERE id_taller = %s",
            (id_taller,),
        ).fetchone()["n"]
        hoy = conn.execute(
            "SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Mazatlan')::date AS hoy"
        ).fetchone()["hoy"]
        columnas = ("id_taller, titulo, instrucciones, tipo, permite_archivo, vista_previa, estado, orden")
        marcadores = "%s,%s,%s,%s,%s,%s,%s,%s"
        valores = [id_taller, datos.titulo.strip(), _opcion(datos.instrucciones), datos.tipo,
                   datos.permite_archivo and admite, vista_previa, datos.estado, siguiente]
        if datos.estado == "Activa":
            # Nace abierta: el día de apertura es el de alta, en hora de Mazatlán.
            columnas += ", activada_en"
            marcadores += ", %s"
            valores.append(hoy)
        row = conn.execute(
            f"INSERT INTO public.taller_actividad ({columnas}) VALUES ({marcadores}) "
            "RETURNING id_actividad, id_taller, titulo, instrucciones, tipo, "
            "permite_archivo, vista_previa, estado, activada_en, creada_en",
            tuple(valores),
        ).fetchone()
    actividad = dict(row)
    actividad["envios"] = 0
    actividad["recursos"] = []
    _regenerar_dossier(id_taller)
    return actividad


def reorder_activities(credentials, id_taller, datos: OrdenActividades):
    """The specialist drops the fichas into their final order in one shot (drag & drop or arrows)."""
    _especialista(credentials)
    ids = [int(identificador) for identificador in datos.ids]
    if len(set(ids)) != len(ids):
        raise HTTPException(422, "La lista de orden no puede repetir fichas.")
    with connection() as conn:
        taller = _buscar_taller(id_taller, conn)
        if taller is None:
            raise HTTPException(404, "El taller ya no existe.")
        _curso_congelado(taller["estado"])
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
    _regenerar_dossier(id_taller)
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
    _curso_congelado(actual["taller_estado"])
    # The stored type wins unless this very patch changes it; uploads follow the final type.
    tipo_final = campos.get("tipo", actual["tipo"])
    if tipo_final not in TIPOS_EVIDENCIA and ("tipo" in campos or "permite_archivo" in campos):
        campos["permite_archivo"] = False
    if "vista_previa" in campos and campos["vista_previa"] is None:
        campos["vista_previa"] = _vista_previa_por_defecto(tipo_final)
    with connection() as conn:
        if campos.get("estado") == "Activa" and actual["estado"] != "Activa":
            # Se abre hoy; si luego se deshabilita, el valor histórico se conserva.
            campos["activada_en"] = conn.execute(
                "SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Mazatlan')::date AS hoy"
            ).fetchone()["hoy"]
        row = conn.execute(
            "UPDATE public.taller_actividad SET %s WHERE id_actividad = %%s "
            "RETURNING id_actividad, id_taller, titulo, instrucciones, tipo, permite_archivo, vista_previa, "
            "estado, activada_en, creada_en"
            % ", ".join(f"{nombre} = %s" for nombre in campos),
            (*campos.values(), id_actividad),
        ).fetchone()
        if "vista_previa" in campos:
            # The preview flag decides who may open the ficha's resource links in Drive.
            publicar = bool(campos["vista_previa"])
            for fila in conn.execute(
                "SELECT drive_file_id FROM public.taller_recurso "
                "WHERE id_actividad = %s AND drive_file_id IS NOT NULL", (id_actividad,)
            ).fetchall():
                if publicar:
                    drive_service.asegurar_lectura_publica(fila["drive_file_id"])
                else:
                    drive_service.quitar_lectura_publica(fila["drive_file_id"])
    actividad = dict(row)
    actividad["envios"] = _envios(id_actividad)
    actividad["recursos"] = _recursos(id_actividad)
    _regenerar_dossier(actividad["id_taller"])
    return actividad


def delete_activity(credentials, id_actividad):
    """Remove an activity that never received evidence; drafts and disabled ones disappear for good."""
    _especialista(credentials)
    actividad = _buscar_actividad(id_actividad)
    _curso_congelado(actividad["taller_estado"])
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
    _regenerar_dossier(actividad["id_taller"])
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
    _curso_congelado(actividad["taller_estado"])
    nombre, mime = _archivo_permitido(archivo)
    datos = _leer(archivo)
    carpeta_taller, carpeta_actividad = _carpetas(actividad)
    archivo_id, enlace = drive_service.upload_file(carpeta_actividad, nombre, mime, datos)
    if actividad["vista_previa"]:
        # Preview visitors are not enrolled: the direct link stays public (reader).
        drive_service.asegurar_lectura_publica(archivo_id)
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
    _regenerar_dossier(actividad["id_taller"])
    return dict(recurso)


def add_resource_link(credentials, id_actividad, datos: RecursoCreate):
    """Store an external video/link (YouTube, TikTok, corto, sitio...)."""
    _especialista(credentials)
    actividad = _buscar_actividad(id_actividad)
    _curso_congelado(actividad["taller_estado"])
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
    _regenerar_dossier(actividad["id_taller"])
    return dict(recurso)


def delete_resource(credentials, id_actividad, id_recurso):
    _especialista(credentials)
    actividad = _buscar_actividad(id_actividad)
    _curso_congelado(actividad["taller_estado"])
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
    _regenerar_dossier(actividad["id_taller"])
    return {"recurso": False, "id": id_recurso}


def update_resource(credentials, id_actividad, id_recurso, datos: RecursoUpdate):
    """Specialists may rename a resource or fix its external link after a mistake."""
    _especialista(credentials)
    actividad = _buscar_actividad(id_actividad)
    _curso_congelado(actividad["taller_estado"])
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
    _regenerar_dossier(actividad["id_taller"])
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
            _exige_cuenta_google(conn, cuenta["id_usuario"])
    if recurso is None or recurso["tipo"] != "Archivo" or not recurso["drive_file_id"]:
        raise HTTPException(404, "Este recurso no tiene archivo para mostrar.")
    mime = EXTENSIONES.get(Path(recurso["nombre"]).suffix.lower(), "application/octet-stream")
    drive_service.asegurar_lectura_correo(recurso["drive_file_id"], cuenta["correo"])
    return {"nombre": recurso["nombre"], "mime": mime,
            "contenido": drive_service.download_file(recurso["drive_file_id"], mime)}


# ---------------------------------------------------------------- join requests


def _cupos_ocupados(conn, id_taller):
    return conn.execute(
        f"""SELECT count(*) AS n
            FROM public.taller_inscripcion i
            JOIN public.taller t ON t.id_taller = i.id_taller
            WHERE i.id_taller = %s AND {OCUPA_CUPO}""",
        (id_taller,),
    ).fetchone()["n"]


def _plazo_pago(conn, taller, momento=None, *, origen=None):
    """Devuelve (desde, hasta_efectivo) para una reserva de actividad pagada.

    Regla (actividades): el límite efectivo es el mínimo entre el periodo
    configurado/legado, el cierre del día previo al inicio (00:00 local del día
    de inicio) y 3 horas antes de la primera sesión. Se aplica en tiempo real,
    por lo que también protege reservas existentes sin migración.
    """
    ahora = momento.astimezone(timezone.utc) if momento else datetime.now(timezone.utc)
    if _actividad_sin_margen_pago(taller, ahora):
        raise HTTPException(409, 'Esta actividad ya no admite pagos porque faltan menos de 3 horas para iniciar o ya inició.')
    hasta = _limite_pago_efectivo(taller, ahora, origen=origen)
    if hasta <= ahora:
        raise HTTPException(409, 'El plazo de pago venció. Los lugares se liberan al cierre del día previo al inicio y, el mismo día, solo hasta 3 horas antes de la primera sesión.')
    if taller.get('fecha_pago_inicio') or taller.get('fecha_pago_fin'):
        row = conn.execute(
            "SELECT (%s::date::timestamp AT TIME ZONE 'America/Mazatlan') AS desde",
            (taller.get('fecha_pago_inicio') or taller.get('fecha_pago_fin'),),
        ).fetchone()
        desde = row['desde']
    else:
        desde = None
    return desde, hasta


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
        if (taller['precio_centavos'] or 0) > 0:
            _plazo_pago(conn, taller)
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
                   reserva_pago_hasta = NULL, pago_desde = NULL, precio_reservado_centavos = NULL,
                   comprobante_estado = NULL, comprobante_motivo = NULL, comprobante_nombre = NULL,
                   comprobante_mime = NULL, comprobante_archivo = NULL, comprobante_en = NULL
               RETURNING inscrita_en""",
            (id_taller, paciente["id_usuario"]),
        ).fetchone()
    _regenerar_dossier(id_taller)
    return {"solicitud": "Pendiente", "id": id_taller, "solicitada_en": row["inscrita_en"]}



def decide_request(credentials, id_taller, id_paciente, datos: SolicitudDecision):
    """Accept (capacity checked) or reject a pending request; only specialists may."""
    especialista = _especialista(credentials)
    with connection() as conn:
        taller = _buscar_taller(id_taller, conn, lock=True)
        if taller is None:
            raise HTTPException(404, "El taller ya no existe.")
        solicitud = conn.execute(
            f"SELECT id_inscripcion, {ESTADO_SOLICITUD} AS estado, reserva_pago_hasta, pago_desde, precio_reservado_centavos "
            "FROM public.taller_inscripcion i "
            "WHERE id_taller = %s AND id_paciente = %s",
            (id_taller, id_paciente),
        ).fetchone()
        if solicitud and solicitud["estado"] == "Pendiente de pago" and datos.accion == "aceptar":
            return {"solicitud": solicitud["estado"], "id": id_paciente,
                    "reserva_pago_hasta": solicitud["reserva_pago_hasta"], "pago_desde": solicitud["pago_desde"],
                    "precio_reservado_centavos": solicitud["precio_reservado_centavos"]}
        if solicitud is None or solicitud["estado"] != "Pendiente":
            raise HTTPException(404, "No hay una solicitud pendiente de esa paciente.")
        if datos.accion == "aceptar":
            if _cupos_ocupados(conn, id_taller) >= taller["cupo_maximo"]:
                raise HTTPException(409, "Todos los lugares de esta actividad están confirmados o reservados.")
            if (taller["precio_centavos"] or 0) > 0:
                desde, hasta = _plazo_pago(conn, taller, origen=datetime.now(timezone.utc))
                cuenta = conn.execute(
                    "SELECT c.banco, c.titular, c.clabe, c.actualizada_en "
                    "FROM public.especialistas e LEFT JOIN public.cuenta_transferencia_especialista c "
                    "ON c.id_especialista=e.id_especialista WHERE e.id_usuario=%s",
                    (taller["creada_por"],),
                ).fetchone()
                reserva = conn.execute(
                    "UPDATE public.taller_inscripcion SET reserva_pago_hasta = %s, pago_desde = %s, "
                    "precio_reservado_centavos = %s, inscrita_por = %s "
                    ", transferencia_banco = %s, transferencia_titular = %s, transferencia_clabe = %s, "
                    "transferencia_actualizada_en = %s "
                    "WHERE id_inscripcion = %s RETURNING reserva_pago_hasta, pago_desde, precio_reservado_centavos",
                    (hasta, desde, taller["precio_centavos"], especialista["id_usuario"],
                     cuenta["banco"] if cuenta else None, cuenta["titular"] if cuenta else None,
                     cuenta["clabe"] if cuenta else None, cuenta["actualizada_en"] if cuenta else None,
                     solicitud["id_inscripcion"]),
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
            respuesta = {"solicitud": "Aceptada", "id": id_paciente, "inscritas": inscritas + 1}
        else:
            conn.execute(
                "UPDATE public.taller_inscripcion SET estado = 'Rechazada' WHERE id_inscripcion = %s",
                (solicitud["id_inscripcion"],),
            )
            respuesta = {"solicitud": "Rechazada", "id": id_paciente}
    # Outside the locked transaction: the dossier update touches this same taller row
    # and would deadlock against the FOR UPDATE still held inside the block.
    _regenerar_dossier(id_taller)
    return respuesta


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
        if eliminada is not None:
            # She no longer belongs to the course: revoke the reader granted to her email
            # on the private ficha resources (Drive best effort).
            fila = conn.execute(
                "SELECT correo FROM public.usuario WHERE id_usuario = %s", (id_paciente,)
            ).fetchone()
            recursos = conn.execute(
                "SELECT r.drive_file_id FROM public.taller_recurso r "
                "JOIN public.taller_actividad a ON a.id_actividad = r.id_actividad "
                "WHERE a.id_taller = %s AND a.vista_previa = false AND r.drive_file_id IS NOT NULL",
                (id_taller,),
            ).fetchall()
    if eliminada is None:
        raise HTTPException(404, "Esa paciente no está inscrita en este taller.")
    if fila is not None:
        for recurso in recursos:
            drive_service.quitar_lectura_correo(recurso["drive_file_id"], fila["correo"])
    _regenerar_dossier(id_taller)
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
            raise HTTPException(413, f"El archivo supera los {MAX_BYTES // (1024 * 1024)} MB permitidos.")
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
        _exige_cuenta_google(conn, paciente["id_usuario"])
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
    # Her own upload opens from "Mis actividades": reader for her Google email.
    drive_service.asegurar_lectura_correo(archivo_id, paciente["correo"])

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
    _regenerar_dossier(actividad["id_taller"])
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
            "SELECT e.id_evidencia, e.drive_file_id, t.estado AS taller_estado, a.id_taller "
            "FROM public.taller_evidencia e JOIN public.taller_actividad a ON a.id_actividad = e.id_actividad "
            "JOIN public.taller t ON t.id_taller = a.id_taller "
            "WHERE e.id_evidencia = %s AND e.id_actividad = %s AND e.id_paciente = %s",
            (id_evidencia, id_actividad, paciente["id_usuario"]),
        ).fetchone()
    if fila is None:
        raise HTTPException(404, "Esta evidencia ya no existe.")
    _curso_congelado(fila["taller_estado"])
    if fila["drive_file_id"]:
        # Drive first: a failure keeps the file and the row, never a dead link.
        drive_service.delete_file(fila["drive_file_id"], silencioso=False)
    with connection() as conn:
        conn.execute("DELETE FROM public.taller_evidencia WHERE id_evidencia = %s", (id_evidencia,))
    _regenerar_dossier(fila["id_taller"])
    return {"evidencia": False, "id": id_evidencia}


def update_evidence(credentials, id_actividad, id_evidencia, datos: EvidenciaUpdate):
    """The owner fixes (or clears) her own comment; nobody else can touch it."""
    paciente = _paciente(credentials)
    campos = datos.model_dump(exclude_unset=True)
    if not campos:
        raise HTTPException(422, "No se recibieron cambios para guardar.")
    comentario = _opcion(campos["comentario"]) if "comentario" in campos else None
    with connection() as conn:
        estado_taller = conn.execute(
            "SELECT t.estado, a.id_taller FROM public.taller_evidencia e JOIN public.taller_actividad a "
            "ON a.id_actividad = e.id_actividad JOIN public.taller t ON t.id_taller = a.id_taller "
            "WHERE e.id_evidencia = %s AND e.id_actividad = %s AND e.id_paciente = %s",
            (id_evidencia, id_actividad, paciente["id_usuario"]),
        ).fetchone()
        if estado_taller is None:
            raise HTTPException(404, "Esta evidencia ya no existe.")
        _curso_congelado(estado_taller["estado"])
        fila = conn.execute(
            "UPDATE public.taller_evidencia SET comentario = %s "
            "WHERE id_evidencia = %s AND id_actividad = %s AND id_paciente = %s "
            "RETURNING id_evidencia, id_actividad, comentario, archivo_nombre, drive_enlace, enviada_en",
            (comentario, id_evidencia, id_actividad, paciente["id_usuario"]),
        ).fetchone()
    if fila is None:
        raise HTTPException(404, "Esta evidencia ya no existe.")
    _regenerar_dossier(estado_taller["id_taller"])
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
    if not especialista:  # her own file: the stored link opens in Drive for her
        drive_service.asegurar_lectura_correo(fila["drive_file_id"], cuenta["correo"])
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
            "SELECT c.id_autor, t.estado AS taller_estado "
            "FROM public.taller_comentario c JOIN public.taller_actividad a ON a.id_actividad = c.id_actividad "
            "JOIN public.taller t ON t.id_taller = a.id_taller "
            "WHERE c.id_comentario = %s AND c.id_actividad = %s",
            (id_comentario, id_actividad),
        ).fetchone()
    if fila is None:
        raise HTTPException(404, "Este comentario ya no existe.")
    if fila["id_autor"] != paciente["id_usuario"]:
        raise HTTPException(403, "Solo quien escribió el comentario puede editarlo.")
    if fila["taller_estado"] == "Cerrado":
        raise HTTPException(409, "Este curso ya cerró: tus mensajes quedan congelados en el historial.")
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
            "SELECT c.id_autor, t.estado AS taller_estado "
            "FROM public.taller_comentario c JOIN public.taller_actividad a ON a.id_actividad = c.id_actividad "
            "JOIN public.taller t ON t.id_taller = a.id_taller "
            "WHERE c.id_comentario = %s AND c.id_actividad = %s",
            (id_comentario, id_actividad),
        ).fetchone()
        if fila is None:
            raise HTTPException(404, "Este comentario ya no existe.")
        if not especialista and fila["id_autor"] != cuenta["id_usuario"]:
            raise HTTPException(403, "Solo quien escribió el comentario puede borrarlo.")
        if fila["taller_estado"] == "Cerrado":
            # Frozen history: nobody rewrites or removes messages of a closed course.
            raise HTTPException(409, "Este curso ya cerró: la conversación queda solo de lectura.")
        conn.execute("DELETE FROM public.taller_comentario WHERE id_comentario = %s", (id_comentario,))
    return {"comentario": False, "id": id_comentario}
