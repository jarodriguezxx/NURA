"""Workshops API under /api/v1: administration for specialists, evidence upload for patients."""
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile
from fastapi.security import HTTPAuthorizationCredentials

from ..autenticacion.service import security
from . import service
from .schemas import (ActividadCreate, ActividadUpdate, EvidenciaUpdate, InscripcionCreate, RecursoCreate,
                      RecursoUpdate, TallerCreate, TallerUpdate)

router = APIRouter(prefix="/api/v1", tags=["Talleres"])


def _descarga(archivo):
    """Inline bytes with a safe filename; the browser renders images/PDFs in place."""
    nombre = quote(archivo["nombre"] or "archivo", safe="")
    return Response(content=archivo["contenido"], media_type=archivo["mime"],
                    headers={"Content-Disposition": f"inline; filename*=UTF-8''{nombre}"})


@router.get("/workshops")
def listar_talleres(q: str | None = None, estado: str | None = None,
                    credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.list_workshops(credentials, q, estado)


@router.post("/workshops", status_code=201)
def crear_taller(datos: TallerCreate, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.create_workshop(credentials, datos)


@router.get("/workshops/{id_taller}")
def ver_taller(id_taller: int, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.get_workshop(credentials, id_taller)


@router.patch("/workshops/{id_taller}")
def editar_taller(id_taller: int, datos: TallerUpdate,
                  credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.update_workshop(credentials, id_taller, datos)


@router.post("/workshops/{id_taller}/activities", status_code=201)
def crear_actividad(id_taller: int, datos: ActividadCreate,
                    credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.create_activity(credentials, id_taller, datos)


@router.post("/workshops/{id_taller}/participants", status_code=201)
def inscribir(id_taller: int, datos: InscripcionCreate,
              credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.enroll(credentials, id_taller, datos)


@router.delete("/workshops/{id_taller}/participants/{id_paciente}")
def desinscribir(id_taller: int, id_paciente: int,
                 credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.unroll(credentials, id_taller, id_paciente)


@router.get("/patients")
def listar_pacientes(credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.list_patients(credentials)


@router.patch("/activities/{id_actividad}")
def editar_actividad(id_actividad: int, datos: ActividadUpdate,
                     credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.update_activity(credentials, id_actividad, datos)


@router.delete("/activities/{id_actividad}")
def eliminar_actividad(id_actividad: int,
                       credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.delete_activity(credentials, id_actividad)


@router.post("/activities/{id_actividad}/resources", status_code=201)
def adjuntar_recurso(id_actividad: int, archivo: UploadFile = File(...),
                     credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.add_resource_file(credentials, id_actividad, archivo)


@router.post("/activities/{id_actividad}/resources/link", status_code=201)
def adjuntar_enlace(id_actividad: int, datos: RecursoCreate,
                    credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.add_resource_link(credentials, id_actividad, datos)


@router.delete("/activities/{id_actividad}/resources/{id_recurso}")
def eliminar_recurso(id_actividad: int, id_recurso: int,
                     credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.delete_resource(credentials, id_actividad, id_recurso)


@router.patch("/activities/{id_actividad}/resources/{id_recurso}")
def editar_recurso(id_actividad: int, id_recurso: int, datos: RecursoUpdate,
                   credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.update_resource(credentials, id_actividad, id_recurso, datos)


@router.get("/activities/{id_actividad}/resources/{id_recurso}/archivo")
def archivo_recurso(id_actividad: int, id_recurso: int,
                    credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return _descarga(service.resource_file(credentials, id_actividad, id_recurso))


@router.post("/activities/{id_actividad}/submit")
def enviar_actividad(id_actividad: int, archivo: UploadFile | None = File(None),
                     comentario: str | None = Form(None),
                     credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.submit_evidence(credentials, id_actividad, archivo, comentario)


@router.get("/activities/{id_actividad}/submissions")
def evidencias(id_actividad: int, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.list_submissions(credentials, id_actividad)


@router.delete("/activities/{id_actividad}/evidencias/{id_evidencia}")
def eliminar_evidencia(id_actividad: int, id_evidencia: int,
                       credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.delete_evidence(credentials, id_actividad, id_evidencia)


@router.patch("/activities/{id_actividad}/evidencias/{id_evidencia}")
def editar_evidencia(id_actividad: int, id_evidencia: int, datos: EvidenciaUpdate,
                     credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.update_evidence(credentials, id_actividad, id_evidencia, datos)


@router.get("/activities/{id_actividad}/evidencias/{id_evidencia}/archivo")
def archivo_evidencia(id_actividad: int, id_evidencia: int,
                      credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return _descarga(service.evidence_file(credentials, id_actividad, id_evidencia))
