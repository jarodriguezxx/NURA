# Requisitos: sesión persistente con expiración por inactividad

## Producto final

La persona conserva su sesión al recargar NURA mientras haya interactuado durante
los últimos cinco minutos. Si supera cinco minutos sin interacción real, la
siguiente acción o recarga la devuelve al acceso. Se preservan el diseño de
login y los paneles existentes.

## Requisitos funcionales y de seguridad

1. La ventana de inactividad es de 5 minutos y se reinicia con interacción del
   usuario (teclado, puntero, toque, desplazamiento o foco); consultas automáticas
   y sondeos en segundo plano no cuentan como actividad.
2. Una recarga dentro de la ventana restaura el perfil y el panel apropiado sin
   mostrar fugazmente la página de acceso.
3. La recarga restaura también la sección principal activa del panel de paciente,
   profesional o Admin; la navegación atrás/adelante cambia la sección coherente
   con la URL. Solo se aceptan nombres de sección válidos para el rol autenticado.
4. El JWT de acceso permanece únicamente en memoria y vence como máximo 5 minutos
   después de la última actividad confirmada por el servidor.
5. La restauración usa una cookie `HttpOnly` con un identificador opaco aleatorio;
   PostgreSQL almacena solo su hash, el instante de actividad y el estado de
   revocación. Nunca se guardan JWT ni contraseñas en `localStorage`/`sessionStorage`.
6. Backend principal y Agenda validan sesión, caducidad y revocación. Cerrar sesión
   revoca la sesión en servidor y borra la cookie.
7. Login con contraseña, Admin y Google comparten el ciclo de sesión. Google
   conserva sus cookies/nonce y controles actuales.
8. La cookie usa `SameSite=Lax`, `Path=/`, `Secure` en HTTPS y solo se acepta
   renovación/restauración desde orígenes configurados.
9. `AUTH_MODE=demo` conserva el flujo de acceso local y aplica el mismo límite
   mientras viva el proceso; no activa persistencia de credenciales.
10. El esquema nuevo requiere una migración explícita en cada base de autenticación;
   ningún arranque aplica migraciones automáticamente ni modifica Neon.

## Verificación

- Cubrir restauración, expiración exacta, actividad real, sondeos en segundo plano,
  revocación, cookie y roles en pruebas de backend/frontend.
- Probar en navegador la sección activa y navegación atrás/adelante tras recarga,
  además de recarga antes/después de 5 minutos, logout y navegación de
  paciente, profesional y Admin sin cambiar el diseño de acceso.
