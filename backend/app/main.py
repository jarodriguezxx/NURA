import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Carga backend/.env antes de importar cualquier mÃ³dulo que lea variables al
# importarse (p. ej. JWT_SECRET en app/modules/autenticacion/service.py).
load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from app.cloud_jobs import router as cloud_jobs_router
from app.modules.calendario.routes import router as calendar_router
from app.modules.calendario.google_calendar import router as google_calendar_router
from app.modules.autenticacion.routes import router as auth_router
from app.modules.diario.routes import router as diary_router
from app.modules.diario.sharing import router as diary_sharing_router
from app.modules.paciente.routes import router as patients_router
from app.modules.paciente.assignments import router as assignments_router

from app.modules.talleres.routes import router as talleres_router
from app.modules.comunidad.routes import router as community_router
from app.modules.comunidad.forum_routes import router as forum_router
from app.modules.comunidad.moderation_routes import router as moderation_router
from app.modules.resenas.routes import router as reviews_router
from app.modules.actividades.routes import router as upcoming_router
from app.modules.chatbot.routes import router as chatbot_router


app = FastAPI(title="NURA API", version="0.2.0")
app.add_middleware(CORSMiddleware, allow_origins=[
                       origin.strip().rstrip("/")
                       for origin in os.getenv("FRONTEND_ORIGINS", os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")).split(",")
                       if origin.strip()
                   ], allow_credentials=True,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                   allow_headers=["Authorization", "Content-Type", "X-Nura-Tab"])
app.include_router(auth_router)
app.include_router(calendar_router)
app.include_router(google_calendar_router)
app.include_router(cloud_jobs_router)
app.include_router(diary_sharing_router)
app.include_router(diary_router)
app.include_router(patients_router)
app.include_router(assignments_router)

app.include_router(talleres_router)
app.include_router(community_router)
app.include_router(forum_router)
app.include_router(moderation_router)
app.include_router(reviews_router)
app.include_router(upcoming_router)
app.include_router(chatbot_router)

@app.get("/health")
def health():
    return {"status": "ok", "backend": "FastAPI", "proyecto": "NURA"}
