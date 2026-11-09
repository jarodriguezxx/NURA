# Contexto, Arquitectura y Funcionalidades del Proyecto NURA (Web App con IA)

Este documento sirve como **fuente de verdad (System Prompt / Context Master)** para agentes de inteligencia artificial y desarrolladores involucrados en el diseño, maquetación y programación de la plataforma **NURA**.

---

## 1. Visión General del Proyecto y Filosofía
* **Nombre del Proyecto:** NURA (Software Web de Acompañamiento Nutricional y Psicológico).
* **Propósito:** Centralizar y gestionar la atención de pacientes mediante educación nutricional flexible, salud mental y automonitoreo diario, sustituyendo registros dispersos en hojas de cálculo y chats informales.
* **Filosofía y Enfoque:**
  * **Salud no pesocentrista:** Cero enfoque en restricciones calóricas, menús estrictos, dietas restrictivas o conteo de peso corporal/figura. Apreciación del cuerpo desde la funcionalidad.
  * **Espacio seguro y libre de juicios:** Ambiente empático, cálido y compasivo para evitar culpa o frustración.
  * **Formato de atención:** Talleres con actividades y evidencias a ritmo propio, con continuidad post-programa en comunidad y citas individuales.
* **Acompañamiento Interdisciplinario:** Co-dirigido por 1 Nutrióloga y 1 Psicóloga que comparten información clínica/emocional protegida.

---

## 2. Pila Tecnológica Oficial (Tech Stack)
* **Frontend:** React + JavaScript (JSX), HTML5, CSS3 / Tailwind CSS, Material Design 3.
* **Backend:** Python + FastAPI.
* **Base de Datos:** PostgreSQL / MongoDB (diseño relacional/documental para expedientes y usuarios).
* **Autenticación & Seguridad:** JWT (JSON Web Tokens) con Control de Acceso Basado en Roles (RBAC) y OAuth 2.0 con Google.
* **Diseño y Prototipado:** Figma, Builder.io, Material Design 3.
* **Inteligencia Artificial:** Modelos de IA con cumplimiento ético (ISO/IEC 42001) para generar resúmenes automáticos del diario emocional/nutricional y expedientes interdisciplinarios.

---

## 3. Identidad Visual, UI Tokens y Guía Estética (Design System)
* **Regla de Distribución de Color (70 - 20 - 10):**
  * **70% (Color Dominante / Fondos):** Crema claro cálido (`#FCFAF2`) y blanco puro (`#FFFFFF`) para tarjetas de contenido; paneles decorativos de apoyo en `#EEE9E8`.
  * **20% (Color Estructural / Textos y Bordes):** Texto principal gris ciruela (`#40373C`) y texto de apoyo (`#766C72`); Verde Oliva vivo (`#617223`) reservado para eyebrows, etiquetas, badges e íconos informativos; bordes neutros suaves (`#ECE4E7` para tarjetas, `#D6CDD3` para campos).
  * **10% (Color de Acento / CTAs):** Ciruela intenso (`#581E4B`), *hover* `#71305F` y énfasis tipográfico en titulares con `#7A426E` (`<em>` sin cursiva). Reservado para botones principales de llamadas a la acción, estados activos y acciones clave (Efecto Von Restorff). Feedback: error `#A02C41` sobre `#F9EDF1`; éxito `#3E623A` sobre `#EEF3E9`.
* **Simbología del Logo:** Higo abierto (fruta orgánica) que entrelaza en su interior las raíces de un árbol y la silueta de un cerebro (nutrición + mente).
* **Tipografía:** Georgia (serif) para titulares de alta jerarquía (`h1`/`h2`), con énfasis en `<em>` ciruela suave `#7A426E` sin cursiva; Inter Variable para cuerpo, formularios, botones y etiquetas.
* **Formas y Componentes:** Radios según jerarquía (tarjetas de contenido `26px` y de formulario `30px`, paneles grandes `32-50px`, campos `12px`, botones `16px`, pills `999px`), áreas táctiles de al menos `48px` de altura (Ley de Fitts, WCAG AA 4.5:1).

---

## 4. Estructura de Navegación y Vistas por Rol

### A. Rol Paciente (Sidebar & Vistas)
1. **Inicio / Dashboard:** Resumen de avance de los talleres, próxima cita, notificación de evento y reflexiones pendientes.
2. **Mi seguimiento:** Historial de automonitoreo diario, hábitos y avance en el programa.
3. **Mis citas:** Agendamiento de citas individuales con la nutrióloga o psicóloga en 4 pasos o menos (selección, horario, modalidad y confirmación).
4. **Talleres:** Actividades de práctica con envío de evidencias (imagen o PDF) a Google Drive y recursos de apoyo de la especialista, sin evaluaciones ni fechas límite; los talleres terminados quedan en el historial como referencia.
5. **Comunidad:** Muro/Foro privado libre de juicios para publicar reflexiones, celebrar logros y comentar de manera segura.
6. **Mi perfil:** Configuración de cuenta, metas personales, pseudónimo para la comunidad y cuentas vinculadas.

### B. Rol Especialista (Nutrióloga y Psicóloga)
1. **Inicio / Panel General:** Resumen de citas del día, solicitudes pendientes y publicaciones reportadas.
2. **Agenda y Citas:** Definición de disponibilidad, confirmación, aceptación, rechazo o reagendamiento de citas con avisos automáticos.
3. **Pacientes y expedientes:** Lista clínica, expedientes nutricionales/psicológicos, adición de notas y generación de resúmenes sintéticos por IA.
4. **Talleres:** Creación, edición y publicación de talleres (con tema y ediciones sucesivas), gestión de inscripciones, preparación gradual de actividades (borrador → activa → deshabilitada), adjunto de recursos de apoyo y revisión de evidencias; los encuentros en vivo se administran como eventos.
5. **Comunidad:** Moderación de contenidos reportados (mantener, ocultar, eliminar) y aprobación/rechazo de testimonios.
6. **Panel Interdisciplinario:** Consulta de historial compartido entre nutrición y psicología, adición de notas interdisciplinarias y generación de resumen integral con IA.
7. **Perfil:** Configuración profesional de la especialista.

---

## 5. Módulos y Funcionalidades del Sistema (Mapeo de Historias de Usuario / Casos de Uso)

### Módulo 1: Autenticación y Cuentas
* **RF-01:** Registro de Pacientes con validaciones y consentimiento informado explícito.
* **RF-02:** Inicio de Sesión seguro con JWT y soporte para OAuth con Google.
* **RF-03:** Control de acceso estricto basado en Roles (RBAC) para separar notas clínicas privadas de nutrición y psicología.

### Módulo 2: Seguimiento Diario y Diario Emocional/Nutricional
* **RF-04:** Registro de estado emocional diario y hábitos nutricionales en máximo 3 pasos.
* **RF-05:** Opción de guardar entradas como "Privadas" o "Compartir con la comunidad".
* **RF-06:** Consulta de historial cronológico del diario por fecha.

### Módulo 3: Agenda y Citas
* **RF-07:** Configuración de horarios disponibles y modalidades (presencial / remota) por parte del especialista.
* **RF-08:** Reserva, cancelación y reagendamiento de citas sin traslapes ni reservas dobles.

### Módulo 4: Talleres, Eventos y Contenidos Educativos
* **RF-09:** Creación y administración de talleres con cupo, modalidad, inscripción/desbaja de participantes y actividades de práctica sin calificación ni fecha límite, con estado por actividad (borrador/activa/deshabilitada), recursos de apoyo (archivo o video) y ediciones sucesivas por tema conservadas en el historial del paciente. Las cohortes quedaron fuera del alcance.
* **RF-10:** Reproducción de videos pregrabados con tiempos de inicio inmediatos (< 3 segundos).
* **RF-11:** Organización de talleres/pláticas virtuales en vivo con control de cupos e inscripción.

### Módulo 5: Expedientes Clínicos y Panel Interdisciplinario
* **RF-12:** Expediente Nutricional y Expediente Psicológico con adición de notas fechadas y firmadas por la especialista.
* **RF-13:** Panel Interdisciplinario para consultar notas compartidas y coordinar la atención integral.
* **RF-14 (IA Ética):** Generación con 1-clic de resúmenes ejecutivos sintéticos usando IA (con >95% de precisión validada) del historial, diario personal o notas interdisciplinarias. Los resúmenes requieren aprobación previa del especialista antes de guardarse.

### Módulo 6: Comunidad, Moderación y Testimonios
* **RF-15:** Foro/Muro privado exclusivo de la comunidad del programa con opciones de publicar, comentar y apoyar a compañeras.
* **RF-16:** Formulario para reportar contenido ofensivo y panel de moderación profesional (ocultar/restaurar/eliminar).
* **RF-17:** Envío de testimonios por parte de pacientes y flujo de aprobación/rechazo previo a publicación.

---

## 6. Normativa Legal, Privacidad y Estándares
* **NOM-004-SSA3-2012:** Expediente clínico digital, notas evolutivas y resguardo seguro.
* **NOM-025-SSA2-1994:** Servicios de salud mental respetando los derechos humanos y la dignidad.
* **LFPDPPP:** Ley Federal de Protección de Datos Personales en Posesión de los Particulares para el tratamiento de datos de salud sensibles (Aviso de privacidad explícito y Derechos ARCO).
* **ISO/IEC 42001:** Gestión ética e imparcial de la Inteligencia Artificial en resúmenes clínicos.
* **ISO/IEC 25010 & WCAG AA:** Calidad de software, usabilidad, tiempos de respuesta (<400ms - Umbral de Doherty) y accesibilidad.

---

## 7. Instrucciones Directas para el Agente de Desarrollo / Diseño
1. **Respetar la Paleta:** No uses verdes fríos/médicos ni morados saturados/neón. Usa `#617223` (Verde Oliva, elementos estructurales), `#581E4B` (Ciruela, CTAs y `hover` `#71305F`), `#FCFAF2` (Crema de fondo) y `#40373C` (texto principal). La fuente completa de tokens es `DESIGN.md`.
2. **Priorizar Componentes de React:** Construye formularios reutilizables con validaciones en cliente y preparados para conectarse a endpoints de FastAPI en Python.
3. **Mantener la Estructura por Roles:** Asegúrate de que las rutas protegidas verifiquen el rol del JWT para evitar mostrar expedientes a pacientes o interfaces complejas a usuarios sin permisos.
