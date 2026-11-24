"""Intención «mis citas»: consulta al servicio de agenda con el mismo token de la persona.

Este módulo NO lee la base de citas. Le pide la lista al servicio de agenda
(GET /api/agenda/citas), que ya filtra por la cuenta autenticada: una paciente solo recibe sus
citas y una especialista solo las suyas. Así el chat nunca puede mostrar citas ajenas, porque
no hace ese filtro por su cuenta. Usa la biblioteca estándar (urllib): sin dependencias nuevas.

Lo que se muestra: fecha y hora, con quién, modalidad y el estado en palabras. Nunca el enlace
virtual, el comprobante de pago ni la dirección completa.
"""
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

ZONA_POR_DEFECTO = "America/Mazatlan"
MAX_CITAS = 5
TIMEOUT_SEGUNDOS = 8
DIAS = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")
MESES = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
         "septiembre", "octubre", "noviembre", "diciembre")


class AgendaNoDisponible(Exception):
    """El servicio de agenda no respondió o rechazó la petición; el mensaje es apto para mostrar."""

    def __init__(self, mensaje):
        super().__init__(mensaje)
        self.mensaje = mensaje


def _base():
    value = os.getenv('AGENDA_URL', 'http://127.0.0.1:8001').rstrip('/')
    parsed = urllib.parse.urlsplit(value)
    if (parsed.scheme not in ('http', 'https') or not parsed.netloc or parsed.username or parsed.password
        or parsed.query or parsed.fragment or (parsed.scheme == 'http' and parsed.hostname not in ('localhost', '127.0.0.1'))):
        raise AgendaNoDisponible('La conexión de Agenda necesita configuración. Consulta tus citas en la pestaña Agenda.')
    return value


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _pedir_agenda(ruta, token, parametros=None):
    url = _base() + ruta
    if parametros:
        url += "?" + urllib.parse.urlencode(parametros)
    peticion = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
    try:
        with urllib.request.build_opener(_NoRedirect).open(peticion, timeout=TIMEOUT_SEGUNDOS) as respuesta:
            raw = respuesta.read(524289)
            if len(raw) > 524288:
                raise ValueError('Respuesta de Agenda demasiado grande')
            data = json.loads(raw.decode('utf-8'))
            if not isinstance(data, dict):
                raise ValueError('Respuesta de Agenda inválida')
            return data
    except urllib.error.HTTPError as error:
        if error.code in (401, 403):
            raise AgendaNoDisponible('No pude consultar tus citas con esta sesión. Vuelve a iniciar sesión o abre Agenda.') from None
        raise AgendaNoDisponible("La agenda no pudo responder en este momento. Inténtalo de nuevo más tarde.") from None
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        raise AgendaNoDisponible("No pude consultar la agenda en este momento. Inténtalo de nuevo o abre la pestaña Agenda.") from None


def _zona(nombre):
    """(nombre IANA válido, tzinfo). Si la zona enviada no sirve, se usa la de la clínica."""
    for candidato in (nombre, ZONA_POR_DEFECTO):
        if not candidato:
            continue
        try:
            return candidato, ZoneInfo(candidato)
        except Exception:
            continue
    return ZONA_POR_DEFECTO, timezone.utc


def _instante(valor):
    """Fecha ISO 8601 con zona -> datetime con zona, o None si no se puede leer."""
    if not valor:
        return None
    try:
        resultado = datetime.fromisoformat(str(valor).replace("Z", "+00:00"))
    except ValueError:
        return None
    return resultado if resultado.tzinfo else None


def _vigente(cita, inicio, ahora):
    """Cita futura y no cancelada, completada ni vencida (mismo criterio que la agenda de la especialista)."""
    estado = cita.get("estado")
    if estado in ("cancelada", "completada") or inicio <= ahora:
        return False
    campo = {"pendiente": "solicitud_vence", "pendiente_pago": "pago_vence"}.get(estado)
    if campo:
        vence = _instante(cita.get(campo))
        if vence is None or vence <= ahora:
            return False
    return True


def _etiqueta_estado(cita):
    """El estado de la cita en palabras; combina estado y estado_pago como la pantalla de Agenda."""
    estado, pago = cita.get("estado"), cita.get("estado_pago")
    if estado == "pendiente_pago":
        return {"pendiente": "Pendiente de pago", "revision": "Comprobante en revisión",
                "reemplazo": "Se necesita otro comprobante"}.get(pago, "Pendiente de pago")
    if estado == "confirmada":
        return "Cita confirmada · pago validado" if pago == "confirmado" else "Cita confirmada"
    return {"preparando": "Preparando la videollamada", "pendiente": "Solicitud pendiente de respuesta",
            "cancelada": "Cancelada", "completada": "Completada"}.get(estado, "Estado por confirmar")


def _nombres_especialistas(token):
    """id_especialista -> nombre, del catálogo de la agenda. Si falla, la respuesta sale sin nombres."""
    try:
        datos = _pedir_agenda("/api/agenda/especialistas", token)
    except AgendaNoDisponible:
        return {}
    lista = datos.get("especialistas", []) if isinstance(datos, dict) and isinstance(datos.get("especialistas", []), list) else []
    return {e["id_especialista"]: e["nombre"] for e in lista
            if isinstance(e, dict) and e.get("id_especialista") is not None and e.get("nombre")}


def _linea(inicio, fin, cita, nombres, es_paciente):
    partes = [f"{DIAS[inicio.weekday()]} {inicio.day} de {MESES[inicio.month - 1]}, {inicio:%H:%M}–{fin:%H:%M}"]
    if es_paciente:
        nombre = nombres.get(cita.get("id_especialista"))
        if nombre:
            partes.append(f"con {nombre}")
    else:
        partes.append(f"con {cita.get('nombre_paciente') or 'una paciente'}")
    modalidad = "Virtual" if cita.get("modalidad") == "virtual" else "Presencial"
    if modalidad == "Presencial" and cita.get("ubicacion"):
        modalidad += f" ({cita['ubicacion']})"
    partes += [modalidad, _etiqueta_estado(cita)]
    return "• " + " · ".join(partes)


def listar_citas(cuenta, texto, contexto):
    """Próximas citas propias; «mañana» y «hoy» filtran por día, «próxima» muestra solo la primera."""
    contexto = contexto or {}
    token = contexto.get("token")
    if not token:
        return "No pude validar tu sesión para consultar la agenda.", False
    zona_nombre, zona = _zona(contexto.get("zona"))
    es_paciente = str(cuenta["tipo"]).strip().lower() == "paciente"

    try:
        datos = _pedir_agenda("/api/agenda/citas", token, {"zona_horaria": zona_nombre, "limite": 100})
        ahora = datetime.now(timezone.utc)
        futuras = []
        if not isinstance(datos.get('citas', []), list):
            raise AgendaNoDisponible('La agenda no pudo responder en este momento.')
        for cita in datos.get("citas", []):
            if not isinstance(cita, dict):
                continue
            inicio, fin = _instante(cita.get("inicio_utc")), _instante(cita.get("fin_utc"))
            if inicio is not None and fin is not None and _vigente(cita, inicio, ahora):
                futuras.append((inicio.astimezone(zona), fin.astimezone(zona), cita))
        futuras.sort(key=lambda item: item[0])

        palabras = set(re.findall(r"[a-z]+", texto))
        hoy = ahora.astimezone(zona).date()
        dia = etiqueta_dia = None
        if "manana" in palabras:
            dia, etiqueta_dia = hoy + timedelta(days=1), "mañana"
        elif "hoy" in palabras:
            dia, etiqueta_dia = hoy, "hoy"
        seleccion = [item for item in futuras if item[0].date() == dia] if dia else futuras

        if not seleccion:
            vacio = f"No tienes citas para {etiqueta_dia}." if dia else "No tienes citas próximas registradas en la agenda."
            return vacio, False

        solo_proxima = dia is None and bool({"proxima", "siguiente"} & palabras)
        total = len(seleccion)
        seleccion = seleccion[:1] if solo_proxima else seleccion[:MAX_CITAS]
        nombres = _nombres_especialistas(token) if es_paciente else {}
    except AgendaNoDisponible as problema:
        return problema.mensaje, False

    encabezado = "Tu próxima cita es:" if solo_proxima else (f"Tus citas de {etiqueta_dia}:" if dia else "Tus próximas citas:")
    respuesta = encabezado + "\n" + "\n".join(_linea(i, f, c, nombres, es_paciente) for i, f, c in seleccion)
    if not solo_proxima and total > MAX_CITAS:
        respuesta += "\nTienes más citas; consúltalas todas en la pestaña Agenda."
    return respuesta, True