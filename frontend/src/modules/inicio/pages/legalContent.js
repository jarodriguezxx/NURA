export const legalContact = {
  name: 'Ivonne Gonzales',
  email: 'nuranutricion236@gmail.com',
  coordinates: '21.48262318614759, -104.88119721526752',
  map: 'https://www.google.com/maps?q=21.48262318614759,-104.88119721526752',
}

export const legalDocuments = {
  '/privacidad': {
    title: 'Política de privacidad',
    intro: 'Este aviso explica qué información utiliza Flor de higo para gestionar la atención nutricional, las citas y las actividades, y cómo puedes solicitar acceso, corrección o eliminación de tus datos.',
    sections: [
      { id: 'responsable', title: '1. Responsable y contacto', paragraphs: [
        'Ivonne Gonzales es la responsable de Flor de higo y el contacto para las solicitudes relacionadas con tus datos personales. Puedes escribir a nuranutricion236@gmail.com. La ubicación de contacto proporcionada por la responsable está disponible en el enlace al mapa de esta página.',
      ] },
      { id: 'datos', title: '2. Información que se registra', paragraphs: [
        'La cuenta puede incluir nombre, correo, contraseña protegida mediante hash, fotografía, teléfono, ocupación, descripción, metas y seudónimo, según los campos que completes. El acceso con Google utiliza la identidad verificada que ese proveedor entrega para autenticar o vincular tu cuenta.',
        'También se registran solicitudes y fechas de citas, modalidad, consultorio, cambios, estados de pago, comprobantes, inscripciones, evidencias y mensajes de cursos. Flor de higo no procesa cargos a tarjetas ni recibe tu contraseña bancaria: los pagos por transferencia se realizan fuera de la plataforma.',
        'El diario de alimentación y emociones, los antecedentes, las mediciones que se capturen y las notas del expediente pueden contener datos sensibles de salud. Evita registrar información de otras personas que no sea necesaria para tu seguimiento.',
        'El Foro registra publicaciones, comentarios, apoyos, reportes y decisiones de moderación. Las reseñas enviadas desde la portada se revisan antes de su publicación. Los proveedores de infraestructura pueden procesar datos técnicos de conexión, como dirección IP y registros de solicitudes.',
      ] },
      { id: 'finalidades', title: '3. Para qué se usa la información', paragraphs: [
        'Las finalidades principales son crear y proteger tu cuenta; organizar citas y cambios; revisar comprobantes; gestionar cursos, recursos y evidencias; mantener tu seguimiento nutricional y expediente; y atender solicitudes de soporte o privacidad.',
        'Si habilitas las funciones correspondientes, se usa la información necesaria para enviar avisos de citas, conectar tu calendario personal o generar un borrador de resumen para la nutrióloga. No utilizamos los datos de tu calendario para publicidad ni los vendemos.',
        'La conexión del calendario es opcional. Puedes utilizar la agenda interna sin autorizar Google Calendar. Para dejar de recibir los avisos configurables, utiliza Preferencias de avisos. La recuperación de acceso utiliza el correo de tu cuenta.',
      ] },
      { id: 'visibilidad', title: '4. Quién puede consultar tus datos', paragraphs: [
        'Cada paciente consulta su información mediante su sesión. La nutrióloga autorizada puede consultar el seguimiento y expediente que le permite el sistema. El personal administrador accede a las funciones administrativas de su rol; el rol no le concede por sí solo acceso al diario o a las notas clínicas.',
        'El contenido aprobado del Foro es visible en la comunidad autenticada con el nombre público o seudónimo configurado. El seudónimo no oculta tu identidad frente a la administración del servicio ni convierte el contenido en anónimo. Las reseñas aprobadas se muestran en la página pública. No publiques en estos espacios información clínica que quieras mantener privada.',
      ] },
      { id: 'google', title: '5. Google: acceso, Calendar, Meet y Drive', paragraphs: [
        'Iniciar sesión con Google, conectar un calendario personal y autorizar la cuenta organizadora son procesos separados. La conexión de Google Calendar solicita tu consentimiento para crear un calendario secundario de Flor de higo y administrar las citas copiadas allí. No lee tu calendario principal ni los calendarios de otras personas. La sincronización incluye las citas elegibles; no incluye las actividades de los cursos ni las notas del expediente.',
        'Para esa conexión se conservan en el servidor el identificador del calendario, los vínculos de los eventos, el estado de sincronización y una credencial de actualización cifrada. Las credenciales de Google no se muestran en el navegador ni se comparten con otras pacientes.',
        'Puedes desconectar Google Calendar desde tu perfil y revocar el permiso desde tu cuenta de Google. Al desconectar, Flor de higo elimina la conexión guardada y detiene las sincronizaciones posteriores. Los eventos ya copiados pueden seguir en Google: puedes eliminarlos o retirar el calendario secundario desde Google Calendar.',
        'La suscripción por enlace privado es una alternativa distinta. Quien posea ese enlace puede consultar las fechas incluidas. Puedes desactivarlo en Flor de higo; las copias o cachés que conserve tu aplicación de calendario se gestionan en ese proveedor.',
        'Las citas en línea utilizan Google Calendar y Meet desde la cuenta organizadora para preparar su acceso. Los recursos y evidencias de los cursos pueden almacenarse en Google Drive de la cuenta organizadora, con acceso controlado desde la aplicación. Esto no concede a Flor de higo acceso a tu Drive personal.',
        'Los datos obtenidos mediante las API de Google se utilizan para las funciones descritas en esta política. No se destinan a publicidad, venta de datos ni entrenamiento de modelos generales de inteligencia artificial. Esta declaración describe el uso de Flor de higo; no constituye una certificación de Google.',
      ] },
      { id: 'proveedores', title: '6. Servicios externos y resúmenes con IA', paragraphs: [
        'Vercel aloja la aplicación y sus servicios publicados; Neon almacena las bases PostgreSQL de la versión en internet. Google proporciona autenticación, Calendar, Meet, Drive y el correo de la cuenta organizadora. La sección de Facebook muestra publicaciones públicas y puede cargar imágenes desde servidores de Meta. Estos proveedores pueden procesar información fuera de México conforme a sus condiciones.',
        'Cuando la nutrióloga solicita un resumen con IA en la configuración en la nube, los textos seleccionados del diario o de las notas se envían a Groq para generar un borrador. Antes del envío se sustituyen determinados nombres y datos de contacto detectados. Este filtrado no garantiza anonimato: el texto libre puede contener otros datos identificables o sensibles. Los datos de la conexión de Google Calendar y sus credenciales no forman parte de esas fuentes del resumen.',
        'El borrador debe revisarse antes de guardarlo y no sustituye una valoración profesional. Puedes consultar con la responsable qué información tuya se utiliza en esta función y solicitar que no se envíe a ese proveedor. La publicación de este aviso no registra por sí sola un consentimiento expreso para tratar datos sensibles.',
      ] },
      { id: 'almacenamiento', title: '7. Almacenamiento local, seguridad y conservación', paragraphs: [
        'La aplicación utiliza una cookie de sesión para restaurar el acceso y guarda preferencias locales como el tema visual y, si lo eliges, el correo recordado. Recordar el correo no guarda tu contraseña. Los enlaces de proveedores externos se rigen también por sus propias políticas.',
        'Se aplican controles de sesión, roles y acceso a archivos. Ningún servicio en internet puede garantizar seguridad absoluta. Mantén tus credenciales y los enlaces privados fuera de espacios públicos.',
        'Los datos se conservan mientras sean necesarios para la atención y la operación del servicio, o cuando exista una obligación de conservación aplicable. Cerrar una actividad o cancelar una cita no elimina automáticamente su historial. No se promete un plazo automático de borrado: las solicitudes se revisan con la responsable, incluyendo los archivos alojados en proveedores y los respaldos que existan.',
      ] },
      { id: 'derechos', title: '8. Acceso, corrección, eliminación y oposición', paragraphs: [
        'Puedes solicitar acceso, rectificación, cancelación u oposición al tratamiento de tus datos, así como la revocación de tu consentimiento o la limitación de su uso, escribiendo a nuranutricion236@gmail.com con el asunto Privacidad. Describe tu solicitud y un medio para responderte. Se verificará tu identidad por un canal apropiado antes de entregar o modificar información; no envíes contraseñas ni documentos de identidad en tu primer mensaje.',
        'El perfil permite corregir los campos disponibles y solicitar la eliminación de la cuenta conforme al flujo de seguridad. La eliminación de la cuenta no debe interpretarse como borrado inmediato de todo historial o de los eventos copiados a calendarios externos. Cuando un dato deba conservarse, la responsable deberá explicar el motivo y el alcance de la solicitud que pueda atender.',
        'Si no deseas proporcionar información sensible o tienes dudas sobre su tratamiento, consulta con la responsable antes de registrarla. Las funciones que dependan de esa información pueden no estar disponibles.',
      ] },
      { id: 'cambios', title: '9. Cambios en este aviso', paragraphs: [
        'La versión vigente se publica en esta dirección con su fecha de actualización. Los cambios en finalidades o en el tratamiento que requieran una nueva autorización deberán comunicarse y atenderse antes de aplicar ese nuevo uso.',
      ] },
    ],
  },
  '/condiciones': {
    title: 'Condiciones del servicio',
    intro: 'Estas condiciones describen el uso de Flor de higo para la atención nutricional y las actividades educativas. Para dudas sobre una cita, pago o inscripción, contacta a la responsable antes de realizar la operación.',
    sections: [
      { id: 'servicio', title: '1. Servicio y contacto', paragraphs: [
        'Flor de higo es una plataforma de apoyo para la relación entre Ivonne Gonzales y sus pacientes: permite gestionar citas, comprobantes, diario, expediente, cursos, talleres y comunidad. El contacto es nuranutricion236@gmail.com y la ubicación proporcionada está enlazada al mapa en esta página.',
        'El diario y los resúmenes con IA no ofrecen diagnósticos automáticos ni sustituyen la consulta profesional. El sitio no es un canal de atención de urgencias.',
      ] },
      { id: 'cuenta', title: '2. Cuenta y uso responsable', paragraphs: [
        'Proporciona datos correctos, utiliza tu propia cuenta y protege tu contraseña. El registro público crea una cuenta de paciente; no concede permisos profesionales o administrativos. Si sospechas un acceso ajeno, cambia tu contraseña o solicita ayuda.',
        'No intentes acceder a datos de otras personas, alterar comprobantes, interferir con el servicio o publicar archivos maliciosos. Las autorizaciones de Google son individuales y pueden revocarse. No es necesario compartir tu contraseña de Google con Flor de higo.',
      ] },
      { id: 'citas', title: '3. Solicitudes y confirmación de citas', paragraphs: [
        'Solicitar un horario no equivale a tener una cita confirmada. La solicitud queda pendiente de la decisión de la nutrióloga y tiene una vigencia de dos horas. La anticipación mínima para solicitar es de dos horas respecto al inicio.',
        'La aceptación de una cita con costo permite continuar al pago y muestra el importe y el vencimiento de la reserva. El plazo de pago configurado para citas es de 48 horas desde la aceptación; consulta siempre el vencimiento que aparece en tu reserva. Subir un comprobante no equivale a pago aprobado.',
        'En atención en línea, el enlace de Meet se prepara cuando se cumplen las condiciones del flujo. Pago confirmado y enlace disponible son estados distintos. Si la preparación falla, consulta el estado en Agenda y contacta a la nutrióloga. La dirección presencial es la guardada en tu cita.',
      ] },
      { id: 'cambios', title: '4. Reagendas y cancelaciones', paragraphs: [
        'La paciente puede solicitar una reagenda con al menos seis horas de anticipación y la nutrióloga con al menos tres horas. El nuevo horario requiere al menos dos horas de anticipación y la propuesta tiene vigencia de dos horas. Un cambio necesita la aceptación de la otra parte: mientras se resuelve, consulta el estado de la cita original.',
        'Rechazar una propuesta de cambio conserva la cita original y su pago conforme al flujo. La cancelación por la paciente requiere al menos dos horas de anticipación y un estado que permita cancelarla. El servidor verifica los plazos al recibir la operación; la fecha y zona horaria se muestran en la agenda.',
        'Cancelar o rechazar una propuesta no ejecuta una devolución bancaria. Las aclaraciones o solicitudes de reembolso deben revisarse con la responsable, según el servicio contratado y los derechos aplicables. Estas condiciones no establecen una penalización ni una política general de no devolución.',
      ] },
      { id: 'pagos', title: '5. Transferencias y comprobantes', paragraphs: [
        'Consulta importe, referencia, beneficiario y cuenta en tu propia reserva antes de transferir. Las reservas conservan las condiciones que se guardaron al crearlas; un cambio posterior en el perfil bancario puede no modificar una reserva anterior. Si falta un dato o hay una diferencia, pide confirmación antes de pagar.',
        'La revisión de un comprobante registra una decisión de la nutrióloga; Flor de higo no valida por sí misma el movimiento en el banco. Si se solicita otro archivo, sigue el estado y plazo de tu reserva. No se realizan cargos ni reembolsos automáticos desde la plataforma.',
      ] },
      { id: 'actividades', title: '6. Cursos, talleres y evidencias', paragraphs: [
        'El acceso depende de la publicación, el cupo, la solicitud, su aprobación y las condiciones de pago. Las fechas de pago y las fechas de realización son distintas: revisa ambas en la actividad. Las actividades gratuitas no requieren comprobante.',
        'Algunas actividades permiten que la nutrióloga active la aceptación de la inscripción cuando se recibe un comprobante válido para el sistema. Esto puede habilitar el acceso mientras el pago sigue por revisar; no constituye una comprobación bancaria automática.',
        'Las fichas en borrador o deshabilitadas no dan acceso completo a las participantes. La vista previa solo muestra el contenido habilitado para ello. Las entregas y el chat requieren los permisos correspondientes; al cerrar una actividad se conserva el historial y se restringen nuevas operaciones. Para solicitar la baja, contacta a la nutrióloga.',
        'Comparte únicamente materiales propios o que tengas autorización para usar. El acceso a los recursos no concede permiso para redistribuir datos o trabajos de otras participantes.',
      ] },
      { id: 'comunidad', title: '7. Comunidad y reseñas', paragraphs: [
        'Las publicaciones, comentarios y sus ediciones están sujetos a las reglas de revisión del Foro. Puedes reportar contenido; la decisión corresponde a la moderación autorizada. Mantén un trato respetuoso y evita datos sensibles de otras personas, acoso, suplantaciones o contenido ilícito.',
        'Las reseñas de la portada se revisan antes de aparecer públicamente. El nombre o seudónimo elegido para la comunidad no hace anónima tu cuenta ante el servicio.',
      ] },
      { id: 'integraciones', title: '8. Calendarios, avisos y servicios externos', paragraphs: [
        'Google Calendar, Meet, Drive, correo, Meta y los proveedores de infraestructura pueden tener interrupciones, límites o requisitos de autorización. Los calendarios personales y los correos pueden actualizarse con demora. Revisa Agenda para conocer el estado registrado en Flor de higo.',
        'La suscripción privada y la conexión directa de Google Calendar se administran por separado. Desconectar una no necesariamente desactiva la otra, ni borra las copias que ya conserva un proveedor. Las credenciales privadas y los enlaces de suscripción deben mantenerse protegidos.',
        'El resumen con IA es un borrador de apoyo que la nutrióloga debe revisar. No confirma por sí solo un diagnóstico ni la exactitud de las fuentes. El tratamiento de datos y los servicios utilizados se describen en la Política de privacidad.',
      ] },
      { id: 'consultas', title: '9. Consultas y actualizaciones', paragraphs: [
        'Para reportar una falla o aclarar una operación, escribe a nuranutricion236@gmail.com indicando la cita o actividad afectada, sin enviar contraseñas ni información bancaria innecesaria. Los registros de la aplicación permiten revisar el estado; un error de conexión no confirma que una operación se completó.',
        'Las condiciones vigentes estarán disponibles en esta dirección con su fecha de actualización. Su publicación no demuestra una aceptación previa por cada persona ni sustituye los consentimientos que correspondan a la atención o al tratamiento de datos sensibles. Ninguna disposición busca limitar los derechos que resulten aplicables.',
      ] },
    ],
  },
}
