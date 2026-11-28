# Publicación de develop, 27 nov 2026
Fuente: 3d3a803 de AntonioON117, correcciones de actividades/calendario. Se conserva su commit y autoría, sin cambios funcionales adicionales.

Paciente: Actividades unifica Disponibles/Mis actividades, conserva pestaña por vista y enlaces antiguos; profesional filtra la lista real por Todas/Cursos/Talleres/Eventos/Conferencias y elimina el administrador anterior sin conexión. Calendarios de Inicio representan eventos con barras de categoría, hasta cuatro y contador adicional, conservando la selección y la corrección de sesión.

Verificación: lint/build PASS; 23 pruebas Node de Agenda/sesión/modo oscuro PASS; smoke de acceso/cookie/restauración/revocación/JWT/CORS PASS. Edge con APIs completamente simuladas en 390/1440 px para paciente y nutrióloga: pestañas, recarga de vista, enlaces anteriores, filtros de cada tipo y ausencia de desbordamiento/excepciones PASS (cuatro recorridos). No se ejecutó el conjunto heredado de calendario con fechas fijas que depende del reloj real. Aviso de bundle >500 kB preexistente.

Destino: nura del equipo nura-f83c, Producción y dominio nura-phi-orcin.vercel.app. El despliegue automático del commit del colaborador figura BLOCKED por acceso de equipo. La revisión/publicación se realiza con la cuenta propietaria, conservando el historial. Sin migraciones, cambios de configuración privada, datos reales ni envío de correos.

Publicación completada: a98624f en Vercel Producción READY (nura-o28wp7kp2-nura-f83c.vercel.app). Dominio público comparado con el despliegue exacto; JavaScript de nuevas pestañas confirmado y APIs de acceso/Agenda HTTP 200.
