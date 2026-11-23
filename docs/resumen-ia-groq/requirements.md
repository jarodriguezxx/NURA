# Resumen con IA por internet

- La nutriologa activa puede generar un borrador desde el expediente publicado, usando Groq y GPT OSS 20B; conservar Ollama para instalaciones locales.
- Conservar permisos, seleccion de fuentes/fechas, limites de registros, ocultacion de nombre/correo/telefono y revision editable antes de guardar.
- Por solicitud del usuario, retirar el recuadro informativo de Groq del formulario. Conservar revision previa y documentacion del tratamiento de datos; la ocultacion de identificadores no garantiza anonimato.
- Clave solo en servidor. No enviar JWT, IDs de paciente, mediciones ni el expediente completo al proveedor; no registrar textos o respuestas de error externos.
- Configuracion explicita, tiempo limite, respuesta acotada y errores comprensibles para clave, cuota, conexion y respuesta incompleta. No reintentos automaticos ni proveedor alternativo silencioso.
- El plan Free requiere cuenta/clave del usuario, tiene cuotas y no se cambiara a pago. No activar produccion hasta contar con clave y verificar la conexion con datos ficticios.
- Sin nuevas tablas ni cambios a citas, cursos, pagos o correos.
