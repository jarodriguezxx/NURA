# Operacion del resumen con Groq

## Configuracion
Servidor: AI_SUMMARY_ENABLED=true, AI_SUMMARY_PROVIDER=groq, GROQ_MODEL=openai/gpt-oss-20b y GROQ_API_KEY como secreto. No usar prefijos VITE_ para la clave. Guardar solo en el servidor de NURA y desplegar de nuevo. La clave privada local vive fuera del repositorio.

El modelo se verifico contra GET https://api.groq.com/openai/v1/models: el antiguo llama-3.3-70b-versatile ya no esta disponible para esta cuenta. Son compatibles GPT OSS 20B y 120B; el primero es el predeterminado. Inferencia sin herramientas, sin streaming, razonamiento bajo oculto, 1200 tokens maximos y 40 segundos de espera. No hay reintentos ni cambio automatico de proveedor.

Para instalaciones locales conservar AI_SUMMARY_PROVIDER=ollama y las variables OLLAMA existentes. El archivo privado groq.env no se carga automaticamente en el servidor local.

## Uso y datos
Nutriologa: Pacientes -> Ver expediente -> Resumen con IA. Elegir fechas y fuentes, generar, revisar/editar y Aprobar y guardar. El borrador no se guarda automaticamente. Las fuentes siguen siendo hasta 10 seguimientos/entradas del periodo, de hasta 750 caracteres cada una. Se ocultan nombre registrado, correo y telefono; esto no garantiza anonimato de texto libre. No se envian JWT, IDs de paciente ni las mediciones del expediente. Los permisos previos del expediente se conservan.

El plan gratuito tiene cuotas; al agotarlas se informa sin contratar pagos. La clave debe pertenecer a una cuenta Free. No se cambio el plan ni se compraron creditos. La retencion de Groq depende de su configuracion de Data Controls; revisar https://console.groq.com/docs/your-data antes de usar datos reales. No afirmar anonimato ni retencion cero por el solo hecho de usar esta integracion.

## Verificacion
- python -m unittest test_summary_cloud.py: transporte HTTPS fijo, clave privada, cuota, fallos sin reintentos, respuestas incompletas, slots y Ollama.
- smoke_test.py y diary_smoke_test.py: autenticacion, roles, expediente, notas, filtros y privacidad en bases temporales.
- lint y build del frontend.
- resumenGroq.browser.cjs: fixture de expediente, borrador editable, guardado expreso y cuota a 390/1440px; nunca accede a datos reales.
- Prueba de Groq real con texto ficticio; no enviar un expediente real para comprobar la conexion.

La respuesta del proveedor nunca se registra en logs de la aplicacion. 429 indica cuota, 503 conexion/configuracion y 504 espera agotada. Ninguno debe guardar una nota parcial.

## Resultado de publicacion (22 nov 2026)
Codigo 20e29bc publicado en Produccion de NURA. Pagina y APIs principal/Agenda responden 200. Expediente autenticado confirma resumen_ia_activo=true y proveedor groq; solicitud sin sesion bloqueada. Bundle publico sin clave. Navegador publicado con fixtures 390/1440px PASS. La llamada real a Groq uso un texto ficticio, no un expediente real. No se guardaron notas ni resmenes en pacientes reales durante la prueba.
