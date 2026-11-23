"""Workshops API under /api/v1: administration for specialists, evidence upload for patients."""
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile
from fastapi.security import HTTPAuthorizationCredentials

from ..autenticacion.service import security
from . import service
from .schemas import (ActividadCreate, ActividadUpdate, ComentarioCreate, ComentarioUpdate, EvidenciaUpdate,
                      OrdenActividades, RecursoCreate, RecursoUpdate, SolicitudDecision, TallerCreate,
                      TallerUpdate)

router = APIRouter(prefix="/api/v1", tags=["Talleres"])


def _descarga(archivo):
    """Inline bytes with a safe filename; the browser renders images/PDFs in place."""
    nombre = quote(archivo["nombre"] or "archivo", safe="")
    return Response(content=archivo["contenido"], media_type=archivo["mime"],
                    headers={"Content-Disposition": f"inline; filename*=UTF-8''{nombre}"})


@router.get("/workshops")
def listar_talleres(response: Response, q: str | None = None, estado: str | None = None,
                    credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    response.headers["Cache-Control"] = "no-store"
    return service.list_workshops(credentials, q, estado)


@router.post("/workshops", status_code=201)
def crear_taller(datos: TallerCreate, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.create_workshop(credentials, datos)


@router.post("/workshops/{id_taller}/edicion", status_code=201)
def crear_nueva_edicion(id_taller: int, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    """Duplicate a (usually closed) course into a fresh Borrador: a new edition."""
    return service.duplicate_workshop(credentials, id_taller)


@router.post("/workshops/{id_taller}/dossier")
def exportar_dossier(id_taller: int, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    """Regenerate the course's audit PDF inside its own Drive folder and return its link."""
    return service.exportar_dossier(credentials, id_taller)


@router.get("/workshops/{id_taller}")
def ver_taller(id_taller: int, response: Response, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    response.headers["Cache-Control"] = "no-store"
    return service.get_workshop(credentials, id_taller)


@router.get("/workshops/{id_taller}/preview")
def vista_previa_taller(id_taller: int, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.preview_workshop(credentials, id_taller)


@router.delete("/workshops/{id_taller}")
def eliminar_taller(id_taller: int, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.delete_workshop(credentials, id_taller)


@router.patch("/workshops/{id_taller}")
def editar_taller(id_taller: int, datos: TallerUpdate,
                  credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.update_workshop(credentials, id_taller, datos)


@router.post("/workshops/{id_taller}/activities", status_code=201)
def crear_actividad(id_taller: int, datos: ActividadCreate,
                    credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.create_activity(credentials, id_taller, datos)


@router.put("/workshops/{id_taller}/activities/order")
def reordenar_actividades(id_taller: int, datos: OrdenActividades,
                          credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.reorder_activities(credentials, id_taller, datos)


@router.post("/workshops/{id_taller}/requests", status_code=201)
def solicitar_ingreso(id_taller: int, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.request_join(credentials, id_taller)


@router.patch("/workshops/{id_taller}/requests/{id_paciente}")
def decidir_solicitud(id_taller: int, id_paciente: int, datos: SolicitudDecision,
                      credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.decide_request(credentials, id_taller, id_paciente, datos)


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


@router.get("/activities/{id_actividad}/comments")
def listar_comentarios(id_actividad: int, credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.list_comments(credentials, id_actividad)


@router.post("/activities/{id_actividad}/comments", status_code=201)
def crear_comentario(id_actividad: int, datos: ComentarioCreate,
                     credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.add_comment(credentials, id_actividad, datos)


@router.patch("/activities/{id_actividad}/comments/{id_comentario}")
def editar_comentario(id_actividad: int, id_comentario: int, datos: ComentarioUpdate,
                      credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.update_comment(credentials, id_actividad, id_comentario, datos)


@router.delete("/activities/{id_actividad}/comments/{id_comentario}")
def eliminar_comentario(id_actividad: int, id_comentario: int,
                        credentials: HTTPAuthorizationCredentials | None = Depends(security)):
    return service.delete_comment(credentials, id_actividad, id_comentario)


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
