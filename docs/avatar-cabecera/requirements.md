# Foto sincronizada con la cabecera

- El menú superior de paciente y especialista debe mostrar su foto guardada, con iniciales si no existe o falla la carga.
- Subir/reemplazar/quitar una foto debe actualizar la cabecera sin recargar la página; mantenerla al navegar entre secciones y cargarla de nuevo tras recargar.
- Cargar la foto propia mediante el endpoint existente autenticado con Bearer; no poner JWT ni datos privados en URL/storage. Revocar URLs blob al reemplazar o desmontar e impedir resultados tardíos de una petición anterior.
- Actualizar la cabecera solo después de que la operación termine correctamente. Conservar la foto anterior si el envío/borrado falla.
- Mantener el menú, accesibilidad, tamaños y validaciones de archivo existentes; no cambiar la API/base de datos.
- Comprobar paciente/especialista, móvil/escritorio, subida/reemplazo/eliminación/recarga y errores con datos simulados; lint/build.
