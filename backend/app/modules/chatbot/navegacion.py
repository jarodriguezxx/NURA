"""Saludos y navegación: el asistente te lleva a la pestaña que buscas. No consulta la base de datos.

La navegación no devuelve enlaces, sino un `destino` lógico («agenda», «comunidad»…). Cada panel
(paciente, especialista) lo traduce a su propia pestaña, y si no la tiene, el botón no se dibuja.
Aquí solo se decide qué destinos tienen sentido para cada tipo de cuenta, para no ofrecerle a una
paciente una pestaña de «pacientes».
"""
import re

from .resultado import Resultado, boton, negrita

# ------------------------------------------------------------------ saludos y cortesía
NUCLEO_SALUDO = {"hola", "holi", "hey", "buenas", "buenos", "buen", "saludos", "hi", "hello"}
NUCLEO_GRACIAS = {"gracias", "agradezco"}
NUCLEO_DESPEDIDA = {"adios", "chao", "chau", "bye", "luego", "pronto"}
# Palabras que acompañan un saludo sin cambiar su sentido («buenos días, ¿cómo estás?»).
RELLENO = {"buen", "buenos", "buenas", "dia", "dias", "tarde", "tardes", "noche", "noches", "que", "tal", "como",
           "estas", "esta", "tu", "usted", "a", "todos", "todas", "muy", "mil", "muchas", "mucho", "te", "lo",
           "hasta", "nos", "vemos", "por", "favor", "un", "una", "saludo", "cordial", "amigo", "asistente", "nura",
           "bot", "chatbot", "gusto", "ok"}


def _palabras(texto):
    return set(re.findall(r"[a-z0-9]+", texto))


def tipo_de_cortesia(texto):
    """«saludo», «gracias», «despedida» o None. Solo si el mensaje es únicamente eso: «hola, ¿qué cursos hay?» no cuenta."""
    palabras = _palabras(texto)
    if not palabras:
        return None
    if palabras & NUCLEO_DESPEDIDA and palabras <= NUCLEO_DESPEDIDA | NUCLEO_GRACIAS | RELLENO:
        return "despedida"
    if palabras & NUCLEO_GRACIAS and palabras <= NUCLEO_GRACIAS | RELLENO:
        return "gracias"
    if palabras & NUCLEO_SALUDO and palabras <= NUCLEO_SALUDO | RELLENO:
        return "saludo"
    return None


def _grupo(cuenta):
    return "paciente" if str(cuenta["tipo"]).strip().lower() == "paciente" else "especialista"


def saludar(cuenta, texto, contexto=None):
    tipo = tipo_de_cortesia(texto) or "saludo"  # si la IA la eligió y las palabras no, se trata como saludo
    if tipo == "gracias":
        return Resultado(f"¡Con gusto! Si tienes otra duda sobre {negrita('Flor de higo')}, aquí estoy.", True)
    if tipo == "despedida":
        return Resultado(f"¡Hasta pronto! Aquí estaré cuando necesites algo de {negrita('Flor de higo')}.", True)

    palabras = _palabras(texto)
    if "tardes" in palabras:
        saludo = "Buenas tardes"
    elif "noches" in palabras:
        saludo = "Buenas noches"
    elif "dias" in palabras or "dia" in palabras:
        saludo = "Buenos días"
    else:
        saludo = "Hola"
    nombre = str(cuenta.get("nombre") or "").split()[0:1]
    nombre = nombre[0] if nombre else ""
    temas = ("tu agenda, tus pacientes, las actividades y cómo moverte por la plataforma"
             if _grupo(cuenta) == "especialista"
             else "tus citas, las actividades, las especialistas y cómo moverte por la plataforma")
    nombre_negrita = f", {negrita(nombre)}" if nombre else ""
    return Resultado(
        f"¡{saludo}{nombre_negrita}! Es un gusto saludarte.\n"
        f"Estoy aquí para resolver tus dudas sobre {negrita('Flor de higo')}: {temas}.", True)


# ------------------------------------------------------------------ navegación
# Qué destinos existen para cada tipo de cuenta y qué decir de cada uno.
AYUDA = {
    "paciente": {
        "inicio": f"Vuelve a {negrita('Inicio')} para ver el resumen de tu espacio.",
        "agenda": f"En {negrita('Agenda')} puedes ver tus citas, agendar una nueva y enviar tu comprobante de pago.",
        "diario": f"En {negrita('Diario')} puedes registrar un momento y consultar tu historial.",
        "comunidad": f"En {negrita('Comunidad')} puedes leer las publicaciones y compartir las tuyas.",
        "actividades": f"En {negrita('Actividades próximas')} encuentras los cursos, talleres y eventos disponibles.",
        "mis_actividades": f"En {negrita('Mis actividades')} ves los cursos y talleres en los que te inscribiste.",
        "perfil": f"En {negrita('Mi perfil')} puedes editar tus datos y cambiar tu contraseña.",
    },
    "especialista": {
        "inicio": f"Vuelve a {negrita('Inicio')} para ver el resumen de tu panel.",
        "agenda": f"En {negrita('Agenda y Citas')} ves tus citas, tus horarios y los pagos por revisar.",
        "pacientes": f"En {negrita('Pacientes')} consultas a tus pacientes y sus expedientes.",
        "actividades": f"En {negrita('Actividades')} administras tus cursos, talleres y eventos.",
        "comunidad": f"En {negrita('Comunidad')} lees las publicaciones y atiendes los reportes del Foro.",
        "perfil": f"En {negrita('Perfil')} puedes editar tus datos y cambiar tu contraseña.",
    },
}

# Frases que piden ir a algún lugar («¿cómo veo…?», «llévame a…»). Sin acentos: el texto ya viene normalizado.
RE_NAVEGAR = re.compile(
    r"\b(llevame|redirigeme|abre|abrir|navegar|ir a|ir al|quiero ir|quiero entrar|"
    r"como (veo|accedo|entro|llego|encuentro|consulto|reviso|uso|hago para|"
    r"cambio|edito|actualizo|modifico|publico|registro|me inscribo|pago|envio|subo|"
    r"puedo (ver|entrar|acceder|consultar|revisar))|"
    r"donde (veo|esta|estan|encuentro|administro|gestiono|reviso|consulto|publico|registro|subo|pago|cambio|edito|"
    r"puedo (ver|encontrar|entrar|consultar))|"
    r"(ver|abrir|revisar|consultar|entrar a) (mi|la|el) (agenda|diario|comunidad|foro|perfil|cuenta)|"
    r"en que (seccion|pestana|parte)|que (seccion|pestana))\b")

# Acciones que implican un destino aunque no digan «cómo veo»: «quiero agendar una cita» -> agenda.
ACCIONES = [
    (re.compile(r"\b(agendar|agendo|agende|reservar|reservo|programar (una )?cita|sacar (una )?cita|pedir (una )?cita|"
                r"solicitar (una )?cita|hacer (una )?cita|quiero (una )?cita|necesito (una )?cita|comprobante|"
                r"pagar (mi )?cita)\b"), "agenda"),
    (re.compile(r"\b(inscribirme|inscribo|inscribir|apuntarme|tomar un (curso|taller))\b"), "actividades"),
    (re.compile(r"\b(registrar (mi|una) (comida|momento|dia)|escribir en mi diario|hacer un registro|anotar (mi )?comida)\b"), "diario"),
    (re.compile(r"\b(publicar|escribir en el foro|compartir (algo|una publicacion))\b"), "comunidad"),
    (re.compile(r"\b(cambiar (mi )?(contrasena|telefono|nombre|foto)|editar (mi )?perfil|actualizar (mis )?datos)\b"), "perfil"),
]

# Palabras que nombran un destino. El orden es la prioridad: «mis cursos» gana a «cursos».
PALABRAS_DESTINO = [
    ("mis_actividades", re.compile(r"\b(mis (actividades|cursos|talleres|inscripciones)|inscrit[ao]s?)\b")),
    ("perfil", re.compile(r"\b(perfil|mi cuenta|contrasena|datos personales)\b")),
    ("diario", re.compile(r"\b(diario|bitacora)\b")),
    ("comunidad", re.compile(r"\b(comunidad|foros?|publicaciones|testimonios?|moderacion|reportes)\b")),
    ("pacientes", re.compile(r"\b(pacientes?|expedientes?)\b")),
    ("agenda", re.compile(r"\b(agenda|citas?|consultas?|horarios?|disponibilidad|pagos?)\b")),
    ("actividades", re.compile(r"\b(actividades|cursos?|talleres?|eventos?|conferencias?)\b")),
    ("inicio", re.compile(r"\b(inicio|principal)\b")),
]


def es_navegacion(texto):
    return RE_NAVEGAR.search(texto) is not None or any(patron.search(texto) for patron, _ in ACCIONES)


def _destino(texto, grupo):
    disponibles = AYUDA[grupo]
    for patron, clave in ACCIONES:
        if clave in disponibles and patron.search(texto):
            return clave
    for clave, patron in PALABRAS_DESTINO:
        if clave in disponibles and patron.search(texto):
            return clave
    return None


def navegar(cuenta, texto, contexto=None):
    grupo = _grupo(cuenta)
    clave = _destino(texto, grupo)
    if clave:
        return Resultado(AYUDA[grupo][clave], True, botones=(boton(clave),))
    # No quedó claro a dónde: se ofrecen las secciones de este tipo de cuenta.
    menu = tuple(boton(clave) for clave in AYUDA[grupo] if clave != "inicio")
    return Resultado("Puedo llevarte a cualquiera de estas secciones. Elige a dónde quieres ir:", True, botones=menu)