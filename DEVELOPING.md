# Desarrollo de NURA

Leer README.md para instalación y ejecución. El frontend usa React con JavaScript y Vite; el backend usa Python, FastAPI y PyJWT. Node se usa como herramienta de frontend, no como backend de la aplicación.

Organizar por módulos autenticacion, paciente, nutriologo y psicologo. Compartir componentes de interfaz en frontend/src/components/ cuando existan y peticiones en frontend/src/services/. En backend, separar routes.py, schemas.py y service.py por módulo conforme crezca. Registrar los routers en backend/app/main.py. Las carpetas de profesionales son reservas documentadas, sin permisos implementados.

La migración conserva el login visual y recupera el dashboard original. Mantener el alcance de demo: usuario en memoria, JWT de una hora y datos de ejemplo claramente marcados. PostgreSQL, registro, recuperación y módulos clínicos requieren trabajo posterior. Recordar correo no significa persistir la sesión.

Validar compilación, lint, backend/smoke_test.py y navegación/login en navegador. No reintroducir las pruebas del antiguo starter Agent-Native: ejercitaban APIs eliminadas. El historial de Git conserva el starter anterior.

## Autenticacion persistente
El registro y login del backend activo ya usan PostgreSQL (ver README). El registro publico solo crea pacientes. Mantener el modo demo explicito para pruebas aisladas; nunca usarlo como fallback si falla PostgreSQL. Los permisos clinicos, MongoDB y la persistencia del resto de modulos siguen fuera de esta integracion.

## Revision inicial de accesibilidad

El enlace Saltar al contenido principal esta compartido en todas las rutas. La navegacion por rutas y por secciones enfoca el encabezado nuevo sin agregarlo al orden normal de Tab. Registro y acceso asocian mensajes con sus campos, anuncian la espera y enfocan el resultado cuando falla el servidor o termina el registro. Los grupos del diario usan fieldset/legend y las escalas tienen etiquetas asociadas. El dialogo de agenda conserva el foco, se cierra con Escape y devuelve el foco al disparador.

Comprobacion manual realizada en navegador de escritorio: Tab al enlace de salto, Enter al contenido, Espacio en Recordar mi correo, formularios vacios, fallo de credenciales, registro correcto, login/logout, menus paciente y especialista, grupos y escala del diario con flechas, Tab/Shift+Tab dentro del dialogo y Escape con retorno al boton Agendar cita. Se usaron datos sinteticos y se retiraron al terminar.

El analisis JSX con el plugin jsx-a11y ayudo a detectar las etiquetas del diario. Las advertencias sobre etiquetas anidadas del perfil y clic fuera del dialogo nativo requieren interpretacion manual: los controles tienen htmlFor/id y Escape/boton Cerrar son las alternativas de teclado. No se suprimieron reglas globalmente.

Esta revision no constituye una auditoria WCAG completa. Queda probar con lectores de pantalla reales (por ejemplo NVDA), navegadores moviles y las demas subvistas. Referencias: https://www.w3.org/WAI/tutorials/forms/notifications/ y https://www.w3.org/WAI/test-evaluate/easy-checks/skip-link/ .
