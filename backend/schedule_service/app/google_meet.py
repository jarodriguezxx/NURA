"""Cliente de conferencias reales por evento; aún no crea reservas en NURA."""
import json
import os

from dataclasses import dataclass
from datetime import datetime, timezone
import re
from uuid import UUID

from google.auth.transport.requests import AuthorizedSession

from app.google_calendar_auth import cargar_token, comprobar_credencial, credenciales_desde_datos, GoogleSetupError

EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"


class GoogleMeetError(ValueError):
    """Error público sin credenciales, códigos OAuth ni respuesta privada de Google."""


@dataclass(frozen=True)
class ResultadoMeet:
    evento_id: str
    estado: str
    enlace: str | None = None


def datos_evento(reserva_id, inicio, fin, prueba):
    try:
        key = UUID(str(reserva_id))
    except (ValueError, TypeError, AttributeError):
        raise GoogleMeetError("Se requiere un identificador UUID estable para reintentar sin duplicados.") from None
    if (not isinstance(inicio, datetime) or not isinstance(fin, datetime)
            or inicio.utcoffset() is None or fin.utcoffset() is None):
        raise GoogleMeetError("El evento necesita inicio y fin con desplazamiento horario explícito.")
    inicio, fin = inicio.astimezone(timezone.utc), fin.astimezone(timezone.utc)
    if fin <= inicio:
        raise GoogleMeetError("El final del evento debe ser posterior a su inicio.")
    event_id = "nura" + key.hex  # Caracteres válidos base32hex para Calendar.
    marker = {"nura_reserva": str(key), "nura_tipo": "prueba" if prueba else "cita"}
    return event_id, marker, inicio, fin


class GoogleMeetClient:
    def __init__(self, credentials):
        comprobar_credencial(credentials)
        self.session = AuthorizedSession(credentials)

    @classmethod
    def desde_token(cls, path):
        return cls(cargar_token(path))

    @classmethod
    def desde_entorno(cls):
        raw = os.getenv("GOOGLE_MEET_TOKEN_JSON", "")
        if raw:
            try:
                if len(raw) > 65536:
                    raise ValueError()
                return cls(credenciales_desde_datos(json.loads(raw)))
            except (TypeError, ValueError):
                raise GoogleSetupError("Revisa la autorizacion privada de Calendar en el servidor.") from None
        path = os.getenv("GOOGLE_MEET_TOKEN", "")
        if not path:
            raise GoogleSetupError("Falta configurar la autorizacion de Calendar en el servidor.")
        return cls.desde_token(path)

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        self.session.close()

    def _request(self, method, url, **kwargs):
        try:
            return self.session.request(method, url, timeout=20, allow_redirects=False, **kwargs)
        except Exception:
            raise GoogleMeetError("Google no confirmó el resultado. Conserva el mismo identificador al consultar o reintentar.") from None

    def _json(self, response):
        try:
            data = response.json()
            if not isinstance(data, dict):
                raise ValueError()
            return data
        except (ValueError, TypeError):
            raise GoogleMeetError("Google devolvió un resultado que no se pudo verificar.") from None

    def _validar_evento(self, data, event_id, marker, inicio, fin):
        try:
            valid = (data["id"] == event_id
                     and all(data["extendedProperties"]["private"].get(k) == v for k, v in marker.items())
                     and datetime.fromisoformat(data["start"]["dateTime"]) == inicio
                     and datetime.fromisoformat(data["end"]["dateTime"]) == fin
                     and data.get("status") != "cancelled")
        except (KeyError, TypeError, ValueError, AttributeError):
            valid = False
        if not valid:
            raise GoogleMeetError("El evento no coincide con la operación solicitada; no se modificó ni reutilizó.")

    def _resultado(self, data, event_id, marker, inicio, fin):
        self._validar_evento(data, event_id, marker, inicio, fin)
        conference = data.get("conferenceData") or {}
        try:
            status = conference.get("createRequest", {}).get("status", {}).get("statusCode")
            if status == "failure":
                return ResultadoMeet(event_id, "fallida")
            if status == "pending":
                return ResultadoMeet(event_id, "pendiente")
            solution = conference.get("conferenceSolution", {}).get("key", {}).get("type")
            for entry in conference.get("entryPoints", []):
                uri = entry.get("uri", "")
                if (solution == "hangoutsMeet" and entry.get("entryPointType") == "video"
                        and isinstance(uri, str) and re.fullmatch(r"https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}", uri)):
                    return ResultadoMeet(event_id, "lista", uri)
        except (TypeError, AttributeError):
            raise GoogleMeetError("La conferencia devuelta no tiene un formato verificable.") from None
        if status == "success":
            raise GoogleMeetError("Google indicó éxito pero no devolvió un enlace Meet válido.")
        return ResultadoMeet(event_id, "pendiente")

    def crear(self, reserva_id, inicio, fin, *, prueba=False):
        event_id, marker, inicio, fin = datos_evento(reserva_id, inicio, fin, prueba)
        payload = {
            "id": event_id,
            "summary": "NURA - prueba tecnica sin pacientes" if prueba else "NURA - cita",
            "start": {"dateTime": inicio.isoformat()}, "end": {"dateTime": fin.isoformat()},
            "visibility": "private", "transparency": "transparent" if prueba else "opaque",
            "guestsCanInviteOthers": False, "guestsCanSeeOtherGuests": False,
            "reminders": {"useDefault": False},
            "extendedProperties": {"private": marker},
            "conferenceData": {"createRequest": {"requestId": event_id,
                               "conferenceSolutionKey": {"type": "hangoutsMeet"}}},
        }
        response = self._request("POST", EVENTS_URL, params={"conferenceDataVersion": 1, "sendUpdates": "none"}, json=payload)
        if response.status_code == 409:
            return self.consultar(reserva_id, inicio, fin, prueba=prueba)
        if response.status_code not in (200, 201):
            raise GoogleMeetError("No se confirmó la creación en Google. Revisa autorización y límites; conserva el identificador para reintentar.")
        return self._resultado(self._json(response), event_id, marker, inicio, fin)

    def consultar(self, reserva_id, inicio, fin, *, prueba=False):
        event_id, marker, inicio, fin = datos_evento(reserva_id, inicio, fin, prueba)
        response = self._request("GET", f"{EVENTS_URL}/{event_id}")
        if response.status_code != 200:
            raise GoogleMeetError("No se pudo verificar el evento de Google; no se generó otra conferencia.")
        return self._resultado(self._json(response), event_id, marker, inicio, fin)

    def eliminar_prueba(self, reserva_id, inicio, fin):
        event_id, marker, inicio, fin = datos_evento(reserva_id, inicio, fin, True)
        response = self._request("GET", f"{EVENTS_URL}/{event_id}")
        if response.status_code in (404, 410):
            return
        if response.status_code != 200:
            raise GoogleMeetError("No se pudo verificar la prueba antes de eliminarla.")
        self._validar_evento(self._json(response), event_id, marker, inicio, fin)
        response = self._request("DELETE", f"{EVENTS_URL}/{event_id}", params={"sendUpdates": "none"})
        if response.status_code not in (204, 404, 410):
            raise GoogleMeetError("No se confirmó la eliminación de la prueba en Google.")

    def eliminar_cita(self, reserva_id, inicio, fin):
        """Retira solo el evento de cita identificado y verificado; admite reintentos.

        La coordinación con una creación en curso corresponde a la cola persistente:
        un 404 por sí solo no impide que otro worker cree el evento más tarde.
        """
        event_id, marker, inicio, fin = datos_evento(reserva_id, inicio, fin, False)
        response = self._request("GET", f"{EVENTS_URL}/{event_id}")
        if response.status_code in (404, 410):
            return "ausente"
        if response.status_code != 200:
            raise GoogleMeetError("No se pudo verificar el evento de la cita antes de retirarlo.")
        data = self._json(response)
        if data.get("status") == "cancelled":
            if data.get("id") != event_id:
                raise GoogleMeetError("El evento cancelado no coincide con la operación solicitada.")
            return "ausente"
        self._validar_evento(data, event_id, marker, inicio, fin)
        response = self._request("DELETE", f"{EVENTS_URL}/{event_id}", params={"sendUpdates": "none"})
        if response.status_code not in (204, 404, 410):
            raise GoogleMeetError("No se confirmó la retirada del evento de la cita en Google.")
        return "retirado" if response.status_code == 204 else "ausente"
