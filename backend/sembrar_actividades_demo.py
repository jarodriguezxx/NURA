"""Siembra actividades de demostración usando la API real, no inserciones directas.

Uso (con la API principal en 8000):
    .venv/Scripts/python.exe sembrar_actividades_demo.py

Solo escribe en la base local de trabajo. Las cuentas son las públicas de la demo
y se pueden cambiar con variables de entorno NURA_DEMO_*_CORREO / NURA_DEMO_*_PASSWORD.
"""

import json
import os
from datetime import date, timedelta
from urllib import error, request

API = os.getenv("NURA_API_URL", "http://localhost:8000").rstrip("/")
PRO_CORREO = os.getenv("NURA_DEMO_PRO_CORREO", "nutriologa@nura.com")
PRO_PASSWORD = os.getenv("NURA_DEMO_PRO_PASSWORD", "demo123")
PACIENTE_CORREO = os.getenv("NURA_DEMO_PACIENTE_CORREO", "demo@nura.com")
PACIENTE_PASSWORD = os.getenv("NURA_DEMO_PACIENTE_PASSWORD", "demo123")
PREFIJO = "Demo cliente: "
FICHAS_DEMO = (
    ("Actividad", "Demo: práctica de alimentación consciente"),
    ("Autoevaluación", "Demo: autoevaluación de hábitos"),
    ("Chat", "Demo: foro del curso"),
)


def llamar(metodo, ruta, token=None, cuerpo=None):
    datos = json.dumps(cuerpo).encode("utf-8") if cuerpo is not None else None
    cabeceras = {"Content-Type": "application/json"}
    if token:
        cabeceras["Authorization"] = "Bearer " + token
    peticion = request.Request(API + ruta, data=datos, headers=cabeceras, method=metodo)
    try:
        with request.urlopen(peticion, timeout=20) as respuesta:
            crudo = respuesta.read()
            return json.loads(crudo) if crudo else None
    except error.HTTPError as fallo:
        detalle = fallo.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"{metodo} {ruta} → {fallo.code}: {detalle}") from fallo


def entrar(correo, password):
    return llamar("POST", "/login", cuerpo={"correo": correo, "password": password})["access_token"]


def definiciones():
    hoy = date.today()
    return [
        {
            "nombre": PREFIJO + "Curso de alimentación consciente",
            "tipo": "Curso",
            "inicio": hoy + timedelta(days=5),
            "fin": hoy + timedelta(days=19),
            "dias": (0, 7, 14),
            "modalidad": "En línea",
            "sede": None,
            "descripcion": "Tres encuentros para reconocer señales de hambre y construir hábitos sin prisa.",
        },
        {
            "nombre": PREFIJO + "Taller de recetas rápidas",
            "tipo": "Taller",
            "inicio": hoy + timedelta(days=6),
            "fin": hoy + timedelta(days=13),
            "dias": (0, 7),
            "modalidad": "Presencial",
            "sede": "Sede Flor de higo · Mazatlán",
            "descripcion": "Prepara comidas sencillas en menos de 30 minutos con ingredientes de temporada.",
        },
        {
            "nombre": PREFIJO + "Evento de bienestar en comunidad",
            "tipo": "Evento",
            "inicio": hoy + timedelta(days=9),
            "fin": hoy + timedelta(days=9),
            "dias": (0,),
            "modalidad": "En línea",
            "sede": None,
            "descripcion": "Encuentro abierto de bienestar con dinámicas breves y preguntas de la comunidad.",
        },
        {
            "nombre": PREFIJO + "Conferencia de descanso y energía",
            "tipo": "Conferencia",
            "inicio": hoy + timedelta(days=16),
            "fin": hoy + timedelta(days=16),
            "dias": (0,),
            "modalidad": "En línea",
            "sede": None,
            "descripcion": "Charla sobre sueño, descanso y energía durante el día.",
        },
    ]


def crear_o_reutilizar(item, token):
    existentes = llamar("GET", "/api/v1/workshops", token)
    actual = next((taller for taller in existentes if taller["nombre"] == item["nombre"]), None)
    cuerpo = {
        "nombre": item["nombre"],
        "descripcion": item["descripcion"],
        "tipo_programa": item["tipo"],
        "fecha_inicio": str(item["inicio"]),
        "fecha_fin": str(item["fin"]),
        "modalidad": item["modalidad"],
        "sede": item["sede"],
        "cupo_maximo": 20,
        "precio_centavos": 0,
        "numero_sesiones": len(item["dias"]),
        "hora_inicio": "10:00:00",
        "ponente": "Equipo Flor de higo",
        "palabras_clave": ["demo", "cliente", item["tipo"].lower()],
        "estado": "Borrador",
    }
    if actual is None:
        actual = llamar("POST", "/api/v1/workshops", token, cuerpo)
        creado = True
    else:
        creado = False
    if actual.get("estado") != "Publicado":
        actual = llamar("PATCH", "/api/v1/workshops/" + str(actual["id"]), token, {"estado": "Publicado"})
    if len(item["dias"]) > 1:
        # La API solo guarda calendarios en modalidad mixta y exige al menos una
        # fecha en línea y una presencial. Es el precio de ver sesiones reales.
        calendario = []
        for posicion, desfasamiento in enumerate(item["dias"]):
            presencial = posicion == len(item["dias"]) - 1
            sesion = {
                "fecha": str(item["inicio"] + timedelta(days=desfasamiento)),
                "hora": "10:00",
                "modalidad": "Presencial" if presencial else "En línea",
            }
            if presencial:
                sesion["sede"] = item["sede"] or "Sede Flor de higo · Mazatlán"
            else:
                sesion["enlace"] = f"https://meet.google.com/nura-demo-{item['tipo'].lower()}-{posicion + 1}"
            calendario.append(sesion)
        if (actual.get("modalidad") != "En línea y presencial"
                or len(actual.get("calendario") or []) != len(calendario)):
            actual = llamar("PATCH", "/api/v1/workshops/" + str(actual["id"]), token, {
                "modalidad": "En línea y presencial", "calendario": calendario,
            })
    return actual, creado


def asegurar_fichas(actividad, token_pro):
    """Fichas abiertas de la demo: se crean por API y `activada_en` queda en hoy."""
    detalle = llamar("GET", "/api/v1/workshops/" + str(actividad["id"]), token_pro)
    existentes = {ficha["titulo"]: ficha for ficha in detalle.get("actividades", [])}
    for tipo, titulo in FICHAS_DEMO:
        ficha = existentes.get(titulo)
        if ficha is None:
            ficha = llamar("POST", f"/api/v1/workshops/{actividad['id']}/activities", token_pro, {
                "titulo": titulo,
                "instrucciones": "Ficha de demostración: se abre el día en que pasa a Activa.",
                "tipo": tipo,
                "permite_archivo": tipo in ("Actividad", "Autoevaluación"),
                "estado": "Activa",
            })
        elif ficha.get("estado") != "Activa":
            ficha = llamar("PATCH", "/api/v1/activities/" + str(ficha["id_actividad"]), token_pro,
                           {"estado": "Activa"})
        print(f"  ficha {ficha['id_actividad']}: {tipo} · abierta el {ficha.get('activada_en')}")


def inscribir(actividad, id_paciente, token_pro, token_paciente):
    lista = llamar("GET", "/api/v1/workshops", token_paciente)
    propia = next((t for t in lista if t["id"] == actividad["id"]), None)
    estado = propia.get("solicitud") or ("Aceptada" if propia.get("inscrito") else "")
    if estado in ("Aceptada", "Pendiente de pago", "Pago en revisión", "Requiere otro comprobante"):
        return estado
    if not estado:
        respuesta = llamar("POST", f"/api/v1/workshops/{actividad['id']}/requests", token_paciente)
        estado = respuesta.get("solicitud", "Pendiente")
    if estado == "Pendiente":
        respuesta = llamar("PATCH", f"/api/v1/workshops/{actividad['id']}/requests/{id_paciente}",
                           token_pro, {"accion": "aceptar"})
        estado = respuesta.get("solicitud", "Pendiente")
    return estado


def main():
    token_pro = entrar(PRO_CORREO, PRO_PASSWORD)
    token_paciente = entrar(PACIENTE_CORREO, PACIENTE_PASSWORD)
    pacientes = llamar("GET", "/api/v1/patients", token_pro)
    paciente = next((p for p in pacientes if p["correo"].lower() == PACIENTE_CORREO.lower()), None)
    if paciente is None:
        raise RuntimeError(f"No hay perfil de paciente para {PACIENTE_CORREO}.")

    print(f"API: {API} · profesional: {PRO_CORREO} · paciente: {PACIENTE_CORREO}")
    creadas = []
    for item in definiciones():
        actividad, creado = crear_o_reutilizar(item, token_pro)
        creadas.append((actividad, item))
        accion = "creada" if creado else "reutilizada"
        print(f"  {actividad['id']}: {actividad['nombre']} ({actividad['tipo_programa']}, "
              f"{actividad.get('fecha_inicio')} → {actividad.get('fecha_fin')}) · {accion}")

    # Dos inscripciones reales para recorrer el flujo completo en el Inicio.
    for actividad, _ in creadas[:2]:
        estado = inscribir(actividad, paciente["id"], token_pro, token_paciente)
        print(f"  inscripción {actividad['id']}: {estado}")
        asegurar_fichas(actividad, token_pro)

    print("Listo. Actividades publicadas con sesiones y fichas abiertas por API.")


if __name__ == "__main__":
    main()
