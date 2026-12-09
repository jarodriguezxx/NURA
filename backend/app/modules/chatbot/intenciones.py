"""Intenciones del asistente Flor de higo.

Cada intención es una función con SQL fijo y parametrizado (o sin base de datos, como los saludos
y la navegación). La pregunta del usuario NUNCA se convierte en SQL: solo sirve para elegir una de
estas funciones. Cada intención declara qué roles pueden usarla; esa es la matriz de permisos del chat.

Cada función devuelve un `Resultado`: texto (con **negritas**), tarjetas y botones de navegación.

Etapa actual: reconocimiento por palabras clave. La IA (ia.py) solo entra como respaldo y siempre
dentro de INTENCIONES, pasando por la misma validación de roles.
"""
import re

from app.modules.actividades.routes import UPCOMING
from app.modules.talleres.database import connection
from app.modules.talleres.service import OCUPA_CUPO
from app.modules.diario.sharing import nutritionist
from app.modules.paciente.access import enabled as scoped_patients, active_nutritionist, assigned_users

from .citas import listar_citas, pacientes_con_citas
from .facebook import ultima_publicacion
from .navegacion import es_navegacion, navegar, saludar, tipo_de_cortesia
from .resultado import Resultado, boton, negrita, tarjeta
from .texto import normalizar  # noqa: F401  (se reexporta: la ruta y las pruebas la usan desde aquí)

# Roles que pueden usar el chat (el administrador queda fuera del alcance inicial).
ROLES_CHAT = {"paciente", "nutriologa", "psicologa"}
TODOS_LOS_ROLES = {"paciente", "nutriologa", "psicologa"}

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
RE_ESPECIALISTA = re.compile(r"\b(especialistas?|nutriolog[ao]s?|psicolog[ao]s?)\b")
RE_NUTRIOLOGA = re.compile(r"\bnutriolog[ao]s?\b")
RE_PSICOLOGA = re.compile(r"\bpsicolog[ao]s?\b")
RE_MI_ESPECIALISTA = re.compile(r"\bmi (especialista|nutriolog[ao]|psicolog[ao])\b")
# Palabras de apellidos compuestos que no deben confundirse con parte de la pregunta.
PALABRAS_SIN_NOMBRE = {"del", "los", "las", "por", "con", "una", "uno", "mis", "que", "dos"}
MAX_ESPECIALISTAS = 50

RE_PACIENTES = re.compile(r"\bpacientes?\b")
# Para no confundir «cursos para pacientes» con «¿cuántos pacientes tengo?».
PALABRAS_MIS_PACIENTES = {"mis", "tengo", "asignados", "asignadas", "seguimiento", "cuantos", "cuantas", "total"}
PALABRAS_NUMERO = {"cuantos", "cuantas", "total"}
MAX_PACIENTES = 10
RE_CITA = re.compile(r"\b(citas?|consultas?)\b")
# «¿Cuál es la última publicación?», «publicación más reciente de Facebook»
RE_ULTIMA_PUBLICACION = re.compile(
    r"\b(ultim[oa]s? (publicacion|publicaciones|post|posts)|(publicacion|publicaciones|post) mas recientes?|"
    r"que (publicaron|hay de nuevo) en (facebook|la comunidad))\b")


def _fecha(valor):
    return f"{valor.day} de {MESES[valor.month - 1]}"


def _precio(centavos):
    if centavos is None:
        return "inscripción por confirmar"
    if centavos == 0:
        return "inscripción gratuita"
    pesos = centavos / 100
    return f"${pesos:,.0f} MXN" if centavos % 100 == 0 else f"${pesos:,.2f} MXN"


def _lugares(cantidad):
    if cantidad <= 0:
        return "sin lugares"
    return "1 lugar" if cantidad == 1 else f"{cantidad} lugares"


def listar_actividades(cuenta, texto, contexto=None):
    """Cursos, talleres, eventos y conferencias publicados y vigentes, como tarjetas que llevan a su pestaña.

    Usa la misma regla de visibilidad que la pestaña «Actividades próximas» (UPCOMING) y
    solo columnas que ese catálogo ya muestra (incluida la sede). Nunca el enlace de inscritas,
    las carpetas de Drive ni creada_por. Si no hay nada, no se ofrece ningún botón.
    """
    preguntan_lugar = re.search(r"\b(donde|lugar|sede|direccion|ubicacion)\b", texto) is not None
    coincidencias = [(valor, plural) for clave, valor, plural in TIPOS if clave in texto]
    tipo, plural = coincidencias[0] if len(coincidencias) == 1 else (None, "actividades")

    with connection() as conn:
        filas = conn.execute(
            f"""SELECT t.nombre, t.tipo_programa, t.fecha_inicio, t.hora_inicio, t.modalidad, t.sede,
                       t.precio_centavos, t.calendario,
                       greatest(t.cupo_maximo - (SELECT count(*) FROM public.taller_inscripcion i
                         JOIN public.taller t2 ON t2.id_taller = i.id_taller
                         WHERE i.id_taller = t.id_taller AND {OCUPA_CUPO.replace('t.', 't2.')}), 0) AS lugares_disponibles
                FROM public.taller t
                WHERE {UPCOMING}
                  AND (%s::text IS NULL OR t.tipo_programa = %s::text)
                ORDER BY t.fecha_inicio NULLS LAST, t.id_taller
                LIMIT %s""",
            (tipo, tipo, MAX_RESULTADOS + 1),
        ).fetchall()

    if not filas:
        return Resultado(f"Por ahora no hay {plural} disponibles en {negrita('Flor de higo')}.", False)

    tarjetas = []
    for fila in filas[:MAX_RESULTADOS]:
        if fila["fecha_inicio"]:
            cuando = _fecha(fila["fecha_inicio"])
            if fila["hora_inicio"]:
                cuando += f", {fila['hora_inicio'].strftime('%H:%M')}"
        elif fila["calendario"]:
            cuando = "varias fechas"
        else:
            cuando = "fecha por confirmar"
        modalidad = fila["modalidad"]
        if "presencial" in modalidad.lower() and fila["sede"]:
            modalidad += f" ({fila['sede']})"
        elif preguntan_lugar and modalidad == "En línea":
            modalidad += " (el enlace se comparte con las inscritas)"
        tarjetas.append(tarjeta(fila["nombre"], "actividades", detalle=f"{fila['tipo_programa']} · {cuando}",
                                etiquetas=[modalidad, _lugares(fila["lugares_disponibles"]), _precio(fila["precio_centavos"])]))

    texto_respuesta = f"Estos son los {plural} disponibles en {negrita('Flor de higo')}. Toca uno para verlo:"
    if plural == "actividades":
        texto_respuesta = f"Estas son las actividades disponibles en {negrita('Flor de higo')}. Toca una para verla:"
    elif plural == "conferencias":
        texto_respuesta = f"Estas son las conferencias disponibles en {negrita('Flor de higo')}. Toca una para verla:"
    if len(filas) > MAX_RESULTADOS:
        texto_respuesta += "\nHay más publicadas; el botón de abajo te lleva a todas."
    articulo = "todas las" if plural in ("actividades", "conferencias") else "todos los"
    return Resultado(texto_respuesta, True, tuple(tarjetas), (boton("actividades", f"Ver {articulo} {plural}"),))


def listar_especialistas(cuenta, texto, contexto=None):
    """Especialistas activas: solo nombre y especialidad(nunca el correo).

    Nunca se devuelven teléfono, cédula ni descripción. «Disponible» se interpreta como
    «activa» (especialistas.estado); la disponibilidad de horarios pertenece a la agenda.
    """
    with connection() as conn:
        filas = conn.execute(
            """SELECT u.id_usuario, u.nombre, u.tipo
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
        return Resultado(f"Por ahora no hay {plural} activas registradas en {negrita('Flor de higo')}.", False)

    if por_nombre:
        filas = por_nombre
        encabezado = f"Esto es lo que encontré en {negrita('Flor de higo')}:"
    else:
        encabezado = f"{plural.capitalize()} activas en {negrita('Flor de higo')}:"

    es_paciente = normalizar(str(cuenta["tipo"]).strip()) == "paciente"
    if es_paciente and RE_MI_ESPECIALISTA.search(texto):
        if scoped_patients() and especialidad == "nutriologa":
            with connection() as conn:
                owner = conn.execute('SELECT id_nutriologa_usuario FROM public.paciente_nutriologa WHERE id_paciente_usuario=%s', (cuenta['id_usuario'],)).fetchone()
            filas = [fila for fila in filas if owner and fila['id_usuario'] == owner['id_nutriologa_usuario']]
            if not filas:
                return Resultado('Todavía no tienes una nutrióloga activa asignada. Solicita la asignación al administrador.', False)
            encabezado = 'Tu nutrióloga es:'
        elif especialidad == "nutriologa" and activas_en_especialidad == 1:
            # Decisión de producto confirmada por el equipo: todas las pacientes comparten a la
            # única nutrióloga activa. Si algún día hay más de una, esta rama deja de aplicar
            # y se vuelve al aviso de abajo.
            filas = [fila for fila in filas if fila["clave"] == "nutriologa"]
            encabezado = "Tu nutrióloga es:"
        else:
            # La asignación de psicóloga todavía no está definida: se dice con claridad.
            encabezado = "Todavía no puedo saber cuál es tu especialista asignada.\n" + encabezado

    lineas = [f"• {negrita(fila['nombre'])} — {ESPECIALIDADES[fila['clave']][0]}" for fila in filas]
    return Resultado(encabezado + "\n" + "\n".join(lineas), True)


def resumen_pacientes(cuenta, texto, contexto=None):
    """Resumen de cuentas pacientes, con el mismo permiso de la nutrióloga activa de Pacientes.

    No implica una asignación clínica nueva; solo cuenta/nombres de las cuentas consultables.
    Nunca incluye expedientes, notas, teléfono ni correo de pacientes.
    """
    if normalizar(str(cuenta['tipo']).strip()) != 'nutriologa' or (not scoped_patients() and nutritionist()['id'] != cuenta['id_usuario']):
        return Resultado('La consulta de pacientes está disponible únicamente para la nutrióloga autorizada.', False)
    if scoped_patients():
        active_nutritionist(cuenta['id_usuario'])
    permitted = assigned_users(cuenta['id_usuario'])
    scope = '' if permitted is None else ' AND id_usuario=ANY(%s)'
    params = () if permitted is None else (permitted,)
    quiere_numero = bool(PALABRAS_NUMERO & set(re.findall(r"[a-z]+", texto)))
    with connection() as conn:
        activa = conn.execute(
            "SELECT 1 FROM public.especialistas WHERE id_usuario = %s AND estado", (cuenta["id_usuario"],)
        ).fetchone()
        if activa is None:
            return Resultado("Tu cuenta de especialista no está activa en Flor de higo.", False)
        total = conn.execute(
            "SELECT count(*) AS n FROM public.usuario WHERE lower(trim(tipo)) = 'paciente'" + scope, params
        ).fetchone()["n"]
        nombres = [] if quiere_numero or total == 0 else [
            fila["nombre"] for fila in conn.execute(
                "SELECT nombre FROM public.usuario WHERE lower(trim(tipo)) = 'paciente'" + scope + " ORDER BY nombre LIMIT %s",
                (*params, MAX_PACIENTES),
            ).fetchall()
        ]

    if total == 0:
        return Resultado(f"Todavía no hay pacientes registradas en {negrita('Flor de higo')}.", False)
    ir_a_pacientes = (boton("pacientes", "Ir a Pacientes"),)
    plural = "paciente registrada" if total == 1 else "pacientes registradas"
    if quiere_numero:
        return Resultado(
            f"Tienes {negrita(total)} {plural} asignadas." if scoped_patients() else f"Hay {negrita(total)} {plural} en {negrita('Flor de higo')}, y por ahora todas se consideran a tu cargo.",
            True,
            botones=ir_a_pacientes,
        )

    respuesta = f"Tus pacientes asignadas ({negrita(total)}):\n" if scoped_patients() else f"Pacientes en seguimiento ({negrita(total)}); por ahora se consideran todas las registradas en Flor de higo:\n"
    respuesta += "\n".join(f"• {negrita(nombre)}" for nombre in nombres)
    if total > len(nombres):
        respuesta += f"\n…y {total - len(nombres)} más; consúltalas con el botón de abajo."
    return Resultado(respuesta, True, botones=ir_a_pacientes)


# nombre de la intención -> roles permitidos, función que la ejecuta y descripción (la usa la IA para elegir)
INTENCIONES = {
    "saludo": {
        "roles": TODOS_LOS_ROLES, "ejecutar": saludar,
        "descripcion": "Saludos, agradecimientos y despedidas: hola, buenos días, gracias, adiós.",
    },
    "navegar": {
        "roles": TODOS_LOS_ROLES, "ejecutar": navegar,
        "descripcion": "La persona quiere ir a una sección de la plataforma o no sabe dónde hacer algo: "
                       "agendar una cita, ver la comunidad, abrir su perfil, inscribirse a un curso.",
    },
    "ultima_publicacion": {
        "roles": TODOS_LOS_ROLES, "ejecutar": ultima_publicacion,
        "descripcion": "La última publicación de la página de Facebook de Flor de higo (Comunidad), con enlace para verla.",
    },
    "resumen_pacientes": {
        "roles": {"nutriologa"}, "ejecutar": resumen_pacientes,
        "descripcion": "Solo para especialistas: cuántas pacientes tiene a su cargo y cuáles están en seguimiento.",
    },
    "pacientes_con_citas": {
        "roles": {"nutriologa", "psicologa"}, "ejecutar": pacientes_con_citas,
        "descripcion": "Solo para especialistas: qué pacientes tienen próximas citas, con fecha, hora y enlace de la videollamada.",
    },
    "listar_citas": {
        "roles": TODOS_LOS_ROLES, "ejecutar": listar_citas,
        "descripcion": "Las citas de la persona: cuándo es la próxima, qué citas tiene hoy o mañana, el horario y el estado.",
    },
    "listar_actividades": {
        "roles": TODOS_LOS_ROLES, "ejecutar": listar_actividades,
        "descripcion": "Cursos, talleres, eventos o conferencias disponibles: fechas, precio, cupos y dónde se realizan.",
    },
    "listar_especialistas": {
        "roles": TODOS_LOS_ROLES, "ejecutar": listar_especialistas,
        "descripcion": "Las nutriólogas y psicólogas de Flor de higo: quiénes son y cuál es la nutrióloga de la persona.",
    },
}


def detectar_intencion(pregunta):
    """Devuelve el nombre de una intención de INTENCIONES, o None si no la reconoce."""
    texto = normalizar(pregunta)
    # Un saludo solo cuenta si el mensaje es únicamente eso: «hola, ¿qué cursos hay?» sigue su camino.
    if tipo_de_cortesia(texto):
        return "saludo"
    # Va antes que la navegación: «¿dónde veo la última publicación?» pide la publicación, no solo la pestaña.
    if RE_ULTIMA_PUBLICACION.search(texto):
        return "ultima_publicacion"
    # «Quiero agendar una cita» o «¿cómo veo la comunidad?» piden ir a un lugar, no consultar datos.
    if es_navegacion(texto):
        return "navegar"
    # «¿Qué pacientes tienen próximas citas?» es de especialistas; una paciente recibe «no tienes permisos».
    if RE_PACIENTES.search(texto) and RE_CITA.search(texto):
        return "pacientes_con_citas"
    # Las citas van antes que las especialistas: «cita con la nutrióloga» es una pregunta de agenda.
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