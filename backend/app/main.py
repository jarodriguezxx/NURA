import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.modules.autenticacion.routes import router as auth_router

app = FastAPI(title="NURA API", version="0.2.0")
app.add_middleware(CORSMiddleware, allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").rstrip("/")], allow_credentials=True,
                   allow_methods=["GET", "POST"],
                   allow_headers=["Authorization", "Content-Type"])
app.include_router(auth_router)

@app.get("/health")
def health():
    return {"status": "ok", "backend": "FastAPI", "proyecto": "NURA"}
