# Resultado · ajustes de Foro y tema, 18 nov 2026

## Implementado
- Encabezado del Foro reducido al texto «Foro», sin banner descriptivo.
- Menús de cuenta y notificaciones con fondos opacos en claro/oscuro; el resto
  de tarjetas conserva su diseño. Textos de notificaciones adaptados al tema.
- `ThemeProvider` gestiona el tema fuera del menú y lo aplica antes de pintar el panel.
  Cerrar/abrir el menú, cerrar sesión o cambiar de cuenta no aplica un tema tardío.
- Se conserva la preferencia por navegador existente. Inicio público, login y registro
  siempre claros, sin borrar la preferencia del panel; no se añaden preferencias por cuenta.
  El tema y el acceso también funcionan si el navegador bloquea localStorage.
- Aprobar/restaurar no muestran ni envían un comentario obligatorio. API y CHECK SQL
  aceptan motivo nulo solo para esas acciones. Actor, acción, fecha y versión siguen
  auditados; no se inventa texto. Mantener/rechazar/ocultar/retirar conservan motivo.

## Verificación
- Build/lint/smoke de autenticación: PASS; 35 pruebas Facebook y 7 Node Agenda: PASS.
- PostgreSQL: aprobación/restauración sin motivo, auditoría/conservación de eventos,
  motivos obligatorios para otras acciones y equivalencia bootstrap/migración: PASS.
- Cinco scripts Edge: Facebook, moderación, Foro, revisión previa y apariencia: PASS.
  Apariencia cubre cuatro roles, cambios de cuenta, modo inmediato antes del menú,
  rutas públicas claras, popovers opacos, móvil y almacenamiento bloqueado.
- Regresión PostgreSQL completa: **48/48 PASS**, sin omisiones; incluye los cinco
  recorridos Edge y regresión de cursos/PDF, Actividades/pagos, diario, reseñas y acceso.
- `git diff --check`: PASS. Sin cambios en dependencias ni en módulos de Agenda.
- Advertencias heredadas: bundle >500 kB y deprecación Starlette/httpx; sin cambios
  de dependencias ni uso de integraciones externas reales durante las pruebas.

## Activación local
- 023 aplicada a auth_db después de un respaldo privado restaurado en PostgreSQL
  desechable: `%LOCALAPPDATA%\Temp\opencode\nura-foro-023-respaldo-20261118-144011-316142`.
  Incluye dump custom, listado y huellas en `verification.json`. Contiene datos
  privados: no compartir, versionar ni borrar. No restaurar sobre datos posteriores.
- Comparadas todas las filas/tablas públicas y secuencias del respaldo restaurado,
  antes/después de migrar y tras consultas HTTP: coincidencia completa. No se insertó
  contenido, avisos, decisiones ni pacientes para probar en la base del usuario.
- Reiniciada solo la API principal para cargar la validación nueva. Frontend/API/
  Agenda 5173/8000/8001 y conexión PostgreSQL HTTP 200; OpenAPI ya no requiere motivo.
  Perfil/Foro/avisos y contador de nutrióloga comprobados por lectura.
- Bootstrap nuevo: `docker-init/25-foro-motivo-opcional.sql`; migradores explícitos
  de Foro/Moderación preparan 008/016/017/022/023. No migrar automáticamente al arrancar.
- Proyecto normal permanece activo; workers y `prueba-jaime` no se tocaron. Sin
  commits/push ni cambios de credenciales/configuración Meta/Google.
