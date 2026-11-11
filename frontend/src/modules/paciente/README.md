# Paciente — interfaz

pages/Dashboard.jsx conserva Inicio, Agenda, Diario, Foros y Mi perfil; **Actividades** es una sola entrada de la barra que despliega tres pestañas (Cursos conectado, Talleres y Eventos en preparación), igual que el panel del especialista. El perfil viene de FastAPI; citas y metas son ejemplos.

Agregar pantallas en pages/, componentes en components/ y hooks en hooks/ cuando se implementen. No usar estas carpetas como control de permisos.

Mi diario usa DiarySection y services/diario.js para CRUD privado en PostgreSQL. No carga entradas de ejemplo. El acceso de especialistas no forma parte de este módulo.
