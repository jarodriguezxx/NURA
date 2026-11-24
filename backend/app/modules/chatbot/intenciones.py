"""Intenciones del asistente NURA.

Cada intención es una función con SQL fijo y parametrizado. La pregunta del usuario
NUNCA se convierte en SQL: solo sirve para elegir una de estas funciones. Cada intención
declara qué roles pueden usarla; esa es la matriz de permisos del chatbot.

Etapa actual: reconocimiento por palabras clave (sin IA). Más adelante un modelo podrá elegir
la intención, pero siempre dentro de INTENCIONES y pasando por la misma validación de roles.
"""
import re
import unicodedata

from app.modules.actividades.routes import UPCOMING
from app.modules.talleres.database import connection
from app.modules.talleres.service import OCUPA_CUPO
from app.modules.diario.sharing import nutritionist

from .citas import listar_citas

# Roles que pueden usar el chat (el administrador queda fuera del alcance inicial).
ROLES_CHAT = {"paciente", "nutriologa", "psicologa"}

MAX_RESULTADOS = 6
MESES = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
         "septiembre", "octubre", "noviembre", "diciembre")
# (palabra en la pregunta, valor de taller.tipo_programa, plural para la respuesta)
TIPOS = (
    ("curso", "Curso", "cursos"),
    ("taller", "Taller", "talleres"),
    ("evento", "Evento", "eventos"),
    ("conferencia", "Conferencia", "conferencias"),
)
PALABRAS_ACTIVIDADES = ("curso", "taller", "evento", "conferencia", "actividad", "programa")

# Especialidades: clave normalizada -> (singular, plural). La especialidad sale de usuario.tipo.
ESPECIALIDADES = {"nutriologa": ("Nutrióloga", "Nutriólogas"), "psicologa": ("Psicóloga", "Psicólogas")}
RE_PACIENTES = re.compile(r"\bpacientes?\b")
# Para no confundir «cursos para pacientes» con «¿cuántos pacientes tengo?».
PALABRAS_MIS_PACIENTES = {"mis", "tengo", "asignados", "asignadas", "seguimiento", "cuantos", "cuantas", "total"}
PALABRAS_NUMERO = {"cuantos", "cuantas", "total"}
MAX_PACIENTES = 10
RE_CITA = re.compile(r"\b(citas?|consultas?)\b")
RE_ESPECIALISTA = re.compile(r"\b(especialistas?|nutriolog[ao]s?|psicolog[ao]s?)\b")
RE_NUTRIOLOGA = re.compile(r"\bnutriolog[ao]s?\b")
RE_PSICOLOGA = re.compile(r"\bpsicolog[ao]s?\b")
RE_MI_ESPECIALISTA = re.compile(r"\bmi (especialista|nutriolog[ao]|psicolog[ao])\b")
# Palabras de apellidos compuestos que no deben confundirse con parte de la pregunta.
PALABRAS_SIN_NOMBRE = {"del", "los", "las", "por", "con", "una", "uno", "mis", "que", "dos"}
MAX_ESPECIALISTAS = 50


def normalizar(texto):
    """Minúsculas y sin acentos, para comparar sin depender de cómo escribió la persona."""
    descompuesto = unicodedata.normalize("NFKD", texto.lower())
    return "".join(c for c in descompuesto if not unicodedata.combining(c))


def _fecha(valor):
    return f"{valor.day} de {MESES[valor.month - 1]}"


def _precio(centavos):
    if centavos is None:
        return "costo por confirmar"
    if centavos == 0:
        return "gratuita"
    pesos = centavos / 100
    return f"${pesos:,.0f} MXN" if centavos % 100 == 0 else f"${pesos:,.2f} MXN"


def _lugares(cantidad):
    if cantidad <= 0:
        return "sin lugares"
    return "1 lugar" if cantidad == 1 else f"{cantidad} lugares"


def listar_actividades(cuenta, texto, contexto=None):
    """Cursos, talleres, eventos y conferencias publicados y vigentes.

    Usa la misma regla de visibilidad que la pestaña «Actividades próximas» (UPCOMING) y
    solo columnas que ese catálogo ya muestra (incluida la sede). Nunca el enlace de inscritas,
    las carpetas de Drive ni creada_por.
    """
    preguntan_lugar = re.search(r"\b(donde|lugar|sede|direccion|ubicacion)\b", texto) is not None
    coincidencias = [(valor, plural) for clave, valor, plural in TIPOS if clave in texto]
    tipo, plural = coincidencias[0] if len(coincidencias) == 1 else (None, "actividades")

    with connection() as conn:
        filas = conn.execute(
            f"""SELECT t.nombre, t.tipo_programa, t.fecha_inicio, t.hora_inicio, t.modalidad, t.sede,
                       t.precio_centavos, t.calendario,
                       greatest(t.cupo_maximo - (SELECT count(*) FROM public.taller_inscripcion i
                         WHERE i.id_taller = t.id_taller AND {OCUPA_CUPO}), 0) AS lugares_disponibles
                FROM public.taller t
                WHERE {UPCOMING}
                  AND (%s::text IS NULL OR t.tipo_programa = %s::text)
                ORDER BY t.fecha_inicio NULLS LAST, t.id_taller
                LIMIT %s""",
            (tipo, tipo, MAX_RESULTADOS + 1),
        ).fetchall()

    if not filas:
        return f"Por ahora no hay {plural} disponibles en NURA.", False

    lineas = []
    for fila in filas[:MAX_RESULTADOS]:
        if fila["fecha_inicio"]:
            cuando = _fecha(fila["fecha_inicio"])
            if fila["hora_inicio"]:
                cuando += f", {fila['hora_inicio'].strftime('%H:%M')}"
        elif fila["calendario"]:
            cuando = "varias fechas (calendario por sesión)"
        else:
            cuando = "fecha por confirmar"
        modalidad = fila["modalidad"]
        if "presencial" in modalidad.lower() and fila["sede"]:
            modalidad += f" ({fila['sede']})"
        elif preguntan_lugar and modalidad == "En línea":
            modalidad += " (el enlace se comparte con las inscritas)"
        detalles = [cuando, modalidad, _lugares(fila["lugares_disponibles"]), _precio(fila["precio_centavos"])]
        lineas.append(f"• {fila['nombre']} ({fila['tipo_programa']}) — " + " · ".join(detalles))

    respuesta = f"Esto es lo que encontré en NURA ({plural} disponibles):\n" + "\n".join(lineas)
    if len(filas) > MAX_RESULTADOS:
        respuesta += "\nHay más publicadas en NURA; te muestro las más próximas."
    return respuesta, True


def listar_especialistas(cuenta, texto, contexto=None):
    """Especialistas activas: solo nombre, especialidad y correo de la cuenta.

    Nunca se devuelven teléfono, cédula ni descripción. «Disponible» se interpreta como
    «activa» (especialistas.estado); la disponibilidad de horarios pertenece a la agenda.
    """
    with connection() as conn:
        filas = conn.execute(
            """SELECT u.nombre, u.correo, u.tipo
               FROM public.especialistas e
               JOIN public.usuario u ON u.id_usuario = e.id_usuario
               WHERE e.estado
               ORDER BY u.tipo, u.nombre
               LIMIT %s""",
            (MAX_ESPECIALISTAS,),
        ).fetchall()

    # Solo nutriólogas y psicólogas (la especialidad sale de usuario.tipo).
    for fila in filas:
        fila["clave"] = normalizar(str(fila["tipo"]).strip())
    filas = [fila for fila in filas if fila["clave"] in ESPECIALIDADES]

    quiere_nutri = RE_NUTRIOLOGA.search(texto) is not None
    quiere_psico = RE_PSICOLOGA.search(texto) is not None
    especialidad = None
    if quiere_nutri != quiere_psico:
        especialidad = "nutriologa" if quiere_nutri else "psicologa"
        filas = [fila for fila in filas if fila["clave"] == especialidad]
    activas_en_especialidad = len(filas)

    # ¿Mencionó el nombre de alguien? Se compara en Python con la lista activa: la pregunta
    # no entra a ninguna consulta SQL.
    palabras = set(re.findall(r"[a-z0-9]+", texto))
    por_nombre = [
        fila for fila in filas
        if any(len(parte) >= 3 and parte not in PALABRAS_SIN_NOMBRE and parte in palabras
               for parte in re.findall(r"[a-z0-9]+", normalizar(fila["nombre"])))
    ]

    plural = ESPECIALIDADES[especialidad][1].lower() if especialidad else "especialistas"
    if not filas:
        return f"Por ahora no hay {plural} activas registradas en NURA.", False

    if por_nombre:
        filas = por_nombre
        encabezado = "Esto es lo que encontré en NURA:"
    else:
        encabezado = f"{plural.capitalize()} activas en NURA:"

    es_paciente = normalizar(str(cuenta["tipo"]).strip()) == "paciente"
    if es_paciente and RE_MI_ESPECIALISTA.search(texto):
        if especialidad == "nutriologa" and activas_en_especialidad == 1:
            # Decisión de producto confirmada por el equipo: todas las pacientes comparten a la
            # única nutrióloga activa. Si algún día hay más de una, esta rama deja de aplicar
            # y se vuelve al aviso de abajo.
            filas = [fila for fila in filas if fila["clave"] == "nutriologa"]
            encabezado = "Tu nutrióloga es:"
        else:
            # La asignación de psicóloga todavía no está definida: se dice con claridad.
            encabezado = "Todavía no puedo saber cuál es tu especialista asignada.\n" + encabezado

    lineas = [f"• {fila['nombre']} — {ESPECIALIDADES[fila['clave']][0]} · {fila['correo']}" for fila in filas]
    return encabezado + "\n" + "\n".join(lineas), True


def resumen_pacientes(cuenta, texto, contexto=None):
    """Resumen de cuentas pacientes, con el mismo permiso de la nutrióloga activa de Pacientes.

    No implica una asignación clínica nueva; solo cuenta/nombres de las cuentas consultables.
    Nunca incluye expedientes, notas, teléfono ni correo de pacientes.
    """
    if normalizar(str(cuenta['tipo']).strip()) != 'nutriologa' or nutritionist()['id'] != cuenta['id_usuario']:
        return 'La consulta de pacientes está disponible únicamente para la nutrióloga autorizada.', False
    quiere_numero = bool(PALABRAS_NUMERO & set(re.findall(r"[a-z]+", texto)))
    with connection() as conn:
        activa = conn.execute(
            "SELECT 1 FROM public.especialistas WHERE id_usuario = %s AND estado", (cuenta["id_usuario"],)
        ).fetchone()
        if activa is None:
            return "Tu cuenta de especialista no está activa en NURA.", False
        total = conn.execute(
            "SELECT count(*) AS n FROM public.usuario WHERE lower(trim(tipo)) = 'paciente'"
        ).fetchone()["n"]
        nombres = [] if quiere_numero or total == 0 else [
            fila["nombre"] for fila in conn.execute(
                "SELECT nombre FROM public.usuario WHERE lower(trim(tipo)) = 'paciente' ORDER BY nombre LIMIT %s",
                (MAX_PACIENTES,),
            ).fetchall()
        ]

    if total == 0:
        return "Todavía no hay pacientes registradas en NURA.", False
    plural = "paciente registrada" if total == 1 else "pacientes registradas"
    if quiere_numero:
        return f"Hay {total} {plural} en NURA. Puedes consultarlas en Pacientes.", True

    respuesta = f"Pacientes registradas en NURA ({total}):\n"
    respuesta += "\n".join(f"• {nombre}" for nombre in nombres)
    if total > len(nombres):
        respuesta += f"\n…y {total - len(nombres)} más; consúltalas en la pestaña Pacientes."
    return respuesta, True


# nombre de la intención -> roles permitidos y función que la ejecuta
INTENCIONES = {
    "resumen_pacientes": {
        "roles": {"nutriologa"}, "ejecutar": resumen_pacientes,
        "descripcion": "Solo para especialistas: cuántas pacientes tiene a su cargo y cuáles están en seguimiento.",
    },
    "listar_citas": {
        "roles": {"paciente", "nutriologa", "psicologa"}, "ejecutar": listar_citas,
        "descripcion": "Las citas de la persona: cuándo es la próxima, qué citas tiene hoy o mañana, el horario y el estado.",
    },
    "listar_actividades": {
        "roles": {"paciente", "nutriologa", "psicologa"}, "ejecutar": listar_actividades,
        "descripcion": "Cursos, talleres, eventos o conferencias disponibles: fechas, precio, cupos y dónde se realizan.",
    },
    "listar_especialistas": {
        "roles": {"paciente", "nutriologa", "psicologa"}, "ejecutar": listar_especialistas,
        "descripcion": "Las nutriólogas y psicólogas de NURA: quiénes son, su correo y cuál es la nutrióloga de la persona.",
    },
}


def detectar_intencion(pregunta):
    """Devuelve el nombre de una intención de INTENCIONES, o None si no la reconoce."""
    texto = normalizar(pregunta)
    # Las citas van primero: «cita con la nutrióloga» es una pregunta de agenda, no de especialistas.
    if RE_CITA.search(texto):
        return "listar_citas"
    # Pacientes: solo si habla de «mis pacientes», cuántos, asignados o seguimiento. Una paciente que
    # pregunte esto recibe «no tienes permisos», porque la intención solo admite especialistas.
    if RE_PACIENTES.search(texto) and PALABRAS_MIS_PACIENTES & set(re.findall(r"[a-z]+", texto)):
        return "resumen_pacientes"
    # Palabras completas: «psicología» (un curso) no debe confundirse con «psicóloga» (una persona).
    if RE_ESPECIALISTA.search(texto):
        return "listar_especialistas"
    if any(palabra in texto for palabra in PALABRAS_ACTIVIDADES):
        return "listar_actividades"
    return None