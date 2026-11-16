# Requisitos: permisos de Drive, requisito Google, reordenar fichas e historial congelado

Fecha: 14 nov 2026 · Estado: aprobado con la clienta (plan en conversación)

## Producto final

1. **Diagnóstico del error de base de datos**
   - Cuando falle la conexión/consulta en `autenticacion/database.py`, el backend registra la
     excepción real en el log (hoy se descarta y no se puede diagnosticar).
   - El mensaje 503 pasa a decir "base de datos" (neutral): el mismo manejador sirve a
     talleres, actividades, comunidad, diario y reseñas, no solo a usuarios.

2. **Permisos de Google Drive según el tipo de ficha**
   - Recurso en ficha con `vista_previa` → permiso "cualquiera con el enlace" (lector):
     la visitante de la vista previa sí puede abrir el enlace de Drive.
   - Recurso en ficha sin vista previa → permiso de lector por correo de cada paciente
     inscrita (se otorga al servirle el curso/recurso; se revoca al retirarla del curso).
   - Evidencia subida por la paciente → lector al correo de la dueña (puede abrir su propio
     archivo en Drive desde "Mis actividades").
   - Los permisos se otorgan de forma idempotente (se listan antes de crear), best-effort
     (un fallo de Drive nunca bloquea la petición) y no-op en modo mock.
   - Los archivos de evidencias de otras pacientes siguen privados; el acceso principal
     sigue siendo la vista previa por proxy autenticado.

3. **Requisito de cuenta Google vinculada (pacientes)**
   - Para ver un taller inscrito, abrir recursos y enviar evidencias, la paciente debe tener
     su cuenta NURA vinculada a Google (`public.cuenta_social`, proveedor 'google'); si no,
     403 con mensaje que guía a "Cuentas conectadas" del perfil.
   - Garantía: así todos los correos usados para compartir son cuentas Google reales.
   - Salvaguarda: si el acceso con Google no está configurado (modo demo o falta
     `GOOGLE_CLIENT_ID`), el requisito no se aplica para no bloquear la demo.
   - Especialistas exentas; catálogo, vista previa y solicitud de ingreso quedan abiertos.

4. **Reordenar fichas del curso**
   - Mecanismo único: **flechas ↑↓** por ficha (mover una posición), con extremos deshabilitados.
   - Se quitó el asa de arrastre por redundancia (decisión con la clienta, 14 nov 2026).

5. **Historial congelado + nueva edición (Congelar + Duplicar)**
   - Cuando un taller pasa a `Cerrado` queda de solo lectura: taller, fichas (crear, editar,
     habilitar, eliminar, reordenar), recursos, chat y evidencias (incluido el comentario de
     la paciente). Toda escritura responde 409 con mensaje claro.
   - El historial de la paciente muestra ese curso congelado tal como lo tomó, para siempre.
   - Acción nueva para la especialista: **"Crear nueva edición"** duplica el taller
     (fichas y recursos; los archivos de Drive se reutilizan por `drive_file_id`, sin copiar
     bytes) y nace en `Borrador` con nombre «… (nueva edición)», sin inscripciones ni
     evidencias ni carpetas de Drive propias (se crean al primer uso).
   - Para tomar la versión nueva, la paciente se inscribe al duplicado como cualquier otra.

## Fuera de alcance

- No se copian archivos de Drive al duplicar (mismo material, misma URL).
- No se revocan permisos públicos al cerrar el curso (los enlaces solo abren quien los tenga).
- No se crean snapshots jsonb: el historial es el propio taller cerrado congelado.
- Los endpoints de inscripción/retiro no cambian (afectan membresía, no contenido).
