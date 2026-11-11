-- Cursos de ejemplo para la demo de NURA: tres cursos publicados con fichas de los
-- nueve tipos, recursos de enlace (YouTube) y vista previa parcial para no inscritos.
-- Idempotente: no duplica cursos ni fichas que ya existan con el mismo nombre.
-- Aplicar desde la raíz del repo:
--   cmd /c "type backend\ejemplos_cursos.sql | docker exec -i NURApostgres psql -U admin -d auth_db -v ON_ERROR_STOP=1"

-- ===== Curso 1: Alimentación consciente =====
INSERT INTO public.taller (nombre, descripcion, palabras_clave, modalidad, cupo_maximo, estado, creada_por)
SELECT 'Alimentación consciente en 7 días',
       'Siete días de prácticas breves para volver a escuchar las señales de hambre y saciedad, con video guiado y diario de observación.',
       ARRAY['hambre', 'saciedad', 'comida consciente', 'diario']::text[],
       'En línea', 12, 'Publicado',
       COALESCE((SELECT id_usuario FROM public.usuario WHERE correo = 'nutriologa@nura.com'),
                (SELECT id_usuario FROM public.usuario WHERE tipo <> 'Paciente' ORDER BY id_usuario LIMIT 1))
WHERE NOT EXISTS (SELECT 1 FROM public.taller WHERE nombre = 'Alimentación consciente en 7 días');

-- Cursos ya creados antes de la migración 015: se les agregan sus palabras clave.
UPDATE public.taller
   SET palabras_clave = ARRAY['hambre', 'saciedad', 'comida consciente', 'diario']::text[]
 WHERE nombre = 'Alimentación consciente en 7 días' AND palabras_clave = '{}';

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Te damos la bienvenida',
       'Hola, qué gusto que estés aquí. Este curso es un espacio para observar tu relación con la comida sin juicios: cada día harás una práctica breve, leerás una idea clave y podrás comentar tus dudas en el chat. No hay calificaciones ni pruebas: solo tu atención. Empieza cuando quieras, a tu ritmo.',
       'Bienvenida', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Alimentación consciente en 7 días'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Te damos la bienvenida');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Tema 1 · Comer atentamente',
       'Qué es la alimentación consciente y por qué importa más que cualquier dieta.',
       'Título', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Alimentación consciente en 7 días'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Tema 1 · Comer atentamente');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, '¿Qué es la alimentación consciente?',
       'La alimentación consciente consiste en prestar atención a lo que comes, cómo lo comes y qué señales envía tu cuerpo antes, durante y después de la comida. No se trata de contar calorías ni de prohibir alimentos: se trata de recuperar la curiosidad. Cuando comes con prisa, frente a la pantalla o después de un día difícil, es fácil pasar por alto la saciedad y seguir sirviendo por inercia. En cambio, si bajas el ritmo unos minutos, empiezas a notar matices: el primer bocado sabe mejor que el último, el hambre aparece gradualmente y la saciedad también se va construyendo. A lo largo de esta semana harás pequeños experimentos para recuperar esa señal: masticar más despacio, dejar la cuchara entre bocados y registrar en tu diario qué sentiste. Ningún resultado es incorrecto; lo que buscas es información sobre ti.',
       'Contenido', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Alimentación consciente en 7 días'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = '¿Qué es la alimentación consciente?');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Video guiado del tema 1',
       'Mira el video antes de empezar tu diario de observación: te servirá de referencia para las prácticas de la semana.',
       'Recurso', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Alimentación consciente en 7 días'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Video guiado del tema 1');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Para tu bolsa',
       'Si hoy solo alcanza para una práctica, con esa basta: la constancia gana a la intensidad.',
       'Nota', false, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Alimentación consciente en 7 días'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Para tu bolsa');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Diario de hambre y saciedad',
       'Sube una foto o un PDF con tu diario de tres días: cómo llegabas a la comida, qué sentiste al terminar y qué sorpresa notaste. No hay respuestas correctas; nos interesa tu observación.',
       'Actividad', true, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Alimentación consciente en 7 días'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Diario de hambre y saciedad');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, '¿Cómo llegó tu semana?',
       'En un párrafo corto, cuéntanos qué cambió en tu forma de comer durante la semana y qué práctica quieres conservar.',
       'Autoevaluación', true, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Alimentación consciente en 7 días'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = '¿Cómo llegó tu semana?');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Conversación del tema 1',
       'Escribe tus preguntas y comparte lo que observaste: la especialista y las participantes te responden aquí.',
       'Chat', false, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Alimentación consciente en 7 días'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Conversación del tema 1');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, '¡Llegaste al final!',
       'Cierra el curso con una última reflexión: guarda tu diario y vuelve a él en unos días para notar cuánto cambió tu mirada. Si quieres seguir, en el chat puedes pedir tus siguientes pasos.',
       'Despedida', false, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Alimentación consciente en 7 días'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = '¡Llegaste al final!');

INSERT INTO public.taller_recurso (id_actividad, tipo, nombre, url)
SELECT a.id_actividad, 'Enlace', 'Practica la alimentación consciente (Sanitas)',
       'https://www.youtube.com/watch?v=YQbNU_G1frI'
FROM public.taller_actividad a
JOIN public.taller t ON t.id_taller = a.id_taller
WHERE t.nombre = 'Alimentación consciente en 7 días' AND a.titulo = 'Video guiado del tema 1'
  AND NOT EXISTS (SELECT 1 FROM public.taller_recurso r WHERE r.id_actividad = a.id_actividad
                  AND r.nombre = 'Practica la alimentación consciente (Sanitas)');

-- ===== Curso 2: Respiración y calma =====
INSERT INTO public.taller (nombre, descripcion, palabras_clave, modalidad, cupo_maximo, estado, creada_por)
SELECT 'Respiración y calma ante la ansiedad',
       'Aprende a reconocer los avisos de la ansiedad y a bajar revoluciones con ejercicios de respiración cortos y guiados.',
       ARRAY['ansiedad', 'respiración', 'calma', '4-7-8']::text[],
       'En línea', 10, 'Publicado',
       COALESCE((SELECT id_usuario FROM public.usuario WHERE correo = 'psicologa@nura.com'),
                (SELECT id_usuario FROM public.usuario WHERE tipo <> 'Paciente' ORDER BY id_usuario DESC LIMIT 1))
WHERE NOT EXISTS (SELECT 1 FROM public.taller WHERE nombre = 'Respiración y calma ante la ansiedad');

UPDATE public.taller
   SET palabras_clave = ARRAY['ansiedad', 'respiración', 'calma', '4-7-8']::text[]
 WHERE nombre = 'Respiración y calma ante la ansiedad' AND palabras_clave = '{}';

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Bienvenida al curso',
       'Qué gusto que estés aquí. Este curso dura lo que tú necesites: no hay fechas de entrega ni calificaciones. Solo necesitas un lugar cómodo, cuatro minutos al día y la disposición de observar qué pasa en tu cuerpo. La especialista acompaña en el chat del curso.',
       'Bienvenida', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Respiración y calma ante la ansiedad'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Bienvenida al curso');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Tema 1 · Bajar revoluciones',
       'Cómo funcionan los ejercicios de respiración y cuándo usarlos.',
       'Título', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Respiración y calma ante la ansiedad'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Tema 1 · Bajar revoluciones');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Qué siente tu cuerpo cuando llega la ansiedad',
       'La ansiedad no llega de golpe: avisa. Antes de que el pecho se apriete o los pensamientos se aceleren, el cuerpo ya había enviado señales más sutiles —un nudo en el estómago, los hombros tensos, el sueño interrumpido, la mandíbula apretada sin darte cuenta. Reconocer esos avisos a tiempo es la mitad del trabajo, porque te da una ventana de unos minutos para elegir qué hacer. La otra mitad es una herramienta simple que siempre contienes: la respiración. Cuando exhala más largo de lo que inhala, le indicas al sistema nervioso que puede bajar. No necesitas sentarte media hora ni vaciar la mente; bastan cuatro minutos en un lugar cómodo, con una mano en el abdomen y la atención puesta en el aire que entra y sale. Si tu mente divaga —y lo hará—, tráela de vuelta sin regañarte. Esa vuelta suave, repetida muchas veces, es justo el músculo que vas a entrenar.',
       'Contenido', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Respiración y calma ante la ansiedad'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Qué siente tu cuerpo cuando llega la ansiedad');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Video guiado del tema 1',
       'Dos videos: uno para entender la ansiedad y otro para practicar la respiración 4-7-8 paso a paso.',
       'Recurso', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Respiración y calma ante la ansiedad'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Video guiado del tema 1');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Un recordatorio amable',
       'La práctica no elimina la ansiedad: te enseña a moverte con ella. Si un día sientes que te desborda, busca apoyo cercano; este curso es una herramienta más, no un reemplazo de atención profesional.',
       'Nota', false, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Respiración y calma ante la ansiedad'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Un recordatorio amable');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Práctica de respiración de 4 minutos',
       'Haz la práctica durante cinco días seguidos y sube una imagen del temporizador o una nota escrita con cómo te sentías antes y después. Es para tu registro, no para calificarte.',
       'Actividad', true, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Respiración y calma ante la ansiedad'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Práctica de respiración de 4 minutos');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Conversación del tema 1',
       '¿En qué momento del día te resulta más fácil practicar? Comparte tu experiencia y dudas con la especialista y las participantes.',
       'Chat', false, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Respiración y calma ante la ansiedad'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Conversación del tema 1');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Sigue practicando',
       'Ya tienes la herramienta: cuatro minutos, cualquier momento, cualquier lugar. Cuando notes los avisos tempranos, vuelve al video y repite la práctica. Aquí cerramos, pero la calma te acompaña.',
       'Despedida', false, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Respiración y calma ante la ansiedad'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Sigue practicando');

INSERT INTO public.taller_recurso (id_actividad, tipo, nombre, url)
SELECT a.id_actividad, 'Enlace', 'Ejercicios para controlar la ansiedad (Centro Médico ABC)',
       'https://www.youtube.com/watch?v=ifKLyrl2mTk'
FROM public.taller_actividad a
JOIN public.taller t ON t.id_taller = a.id_taller
WHERE t.nombre = 'Respiración y calma ante la ansiedad' AND a.titulo = 'Video guiado del tema 1'
  AND NOT EXISTS (SELECT 1 FROM public.taller_recurso r WHERE r.id_actividad = a.id_actividad
                  AND r.nombre = 'Ejercicios para controlar la ansiedad (Centro Médico ABC)');

INSERT INTO public.taller_recurso (id_actividad, tipo, nombre, url)
SELECT a.id_actividad, 'Enlace', 'Respiración 4-7-8 en español (Hands-On Meditation)',
       'https://www.youtube.com/watch?v=S6CmxoIkHd4'
FROM public.taller_actividad a
JOIN public.taller t ON t.id_taller = a.id_taller
WHERE t.nombre = 'Respiración y calma ante la ansiedad' AND a.titulo = 'Video guiado del tema 1'
  AND NOT EXISTS (SELECT 1 FROM public.taller_recurso r WHERE r.id_actividad = a.id_actividad
                  AND r.nombre = 'Respiración 4-7-8 en español (Hands-On Meditation)');

-- ===== Curso 3: Recetas rápidas =====
INSERT INTO public.taller (nombre, descripcion, palabras_clave, modalidad, cupo_maximo, estado, creada_por)
SELECT 'Recetas rápidas para la semana',
       'Menús prácticos en menos de 20 minutos: planifica, cocina una vez y come bien de lunes a viernes.',
       ARRAY['recetas', 'planeación', 'cocina exprés', 'semana']::text[],
       'En línea', 15, 'Publicado',
       COALESCE((SELECT id_usuario FROM public.usuario WHERE correo = 'nutriologa@nura.com'),
                (SELECT id_usuario FROM public.usuario WHERE tipo <> 'Paciente' ORDER BY id_usuario LIMIT 1))
WHERE NOT EXISTS (SELECT 1 FROM public.taller WHERE nombre = 'Recetas rápidas para la semana');

UPDATE public.taller
   SET palabras_clave = ARRAY['recetas', 'planeación', 'cocina exprés', 'semana']::text[]
 WHERE nombre = 'Recetas rápidas para la semana' AND palabras_clave = '{}';

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Bienvenida a la cocina exprés',
       'Bienvenida. Aquí no venimos a hacerte sentir culpable por lo que comes, sino a quitarte trabajo: menos improvisación, más comer bien entre semana. Trae tu lista de compras, elige dos o tres recetas y vamos paso a paso.',
       'Bienvenida', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Recetas rápidas para la semana'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Bienvenida a la cocina exprés');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Tema 1 · Cocina en 20 minutos',
       'La secuencia que hace que una receta rápida sí sea rápida.',
       'Título', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Recetas rápidas para la semana'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Tema 1 · Cocina en 20 minutos');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Planifica antes de encender la estufa',
       'Cocinar rápido no es improvisar: es decidir antes. La mayoría de los platos que resuelven en veinte minutos lo hacen porque alguien eligió el menú el domingo, revisó qué había en la despensa y dejó los ingredientes listos para cortar. El truco no está en la receta sino en la secuencia: mientras se dora una cebolla, ya estás cortando el tomate; mientras hierves el agua, ya alineaste los bowls. Empieza por dos o tres bases que te gusten —un guisado, una sartén, una ensamblada— y cambia solo un ingrediente cada semana para que la novedad no te abrume. Guarda la lista de compras en el celular y repítela: la rutina de compra es la que sostiene la rutina de cocina. Y cuando un día no haya ganas, ten un plan B comestible: un huevo, una tortilla, una lata bien elegida. Comer bien también es aceptar la semana imperfecta.',
       'Contenido', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Recetas rápidas para la semana'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Planifica antes de encender la estufa');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Video guiado del tema 1',
       'Mira el video completo antes de armar tu menú: ahí verás cómo encadenar las recetas para aprovechar los ingredientes.',
       'Recurso', false, 'Activa', true
FROM public.taller t
WHERE t.nombre = 'Recetas rápidas para la semana'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Video guiado del tema 1');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Aprovecha las sobras',
       'Lo que sobre de la cena puede ser el almuerzo del día siguiente: piensa en dobles porciones desde el principio.',
       'Nota', false, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Recetas rápidas para la semana'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Aprovecha las sobras');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Arma tu menú de la semana',
       'Sube tu menú de cinco días con base en el video: qué cocinarás, en qué orden y qué comprarás. Puede ser una foto de tu cuaderno o un PDF.',
       'Actividad', true, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Recetas rápidas para la semana'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Arma tu menú de la semana');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, 'Tu relación con la cocina exprés',
       'Escribe brevemente: ¿qué te frena más a la hora de cocinar (tiempo, ingredientes o ganas) y qué idea de este tema vas a probar primero?',
       'Autoevaluación', true, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Recetas rápidas para la semana'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = 'Tu relación con la cocina exprés');

INSERT INTO public.taller_actividad (id_taller, titulo, instrucciones, tipo, permite_archivo, estado, vista_previa)
SELECT t.id_taller, '¡Buen provecho!',
       'Con este menú ya tienes la semana resuelta. Guarda tus recetas favoritas en el chat del curso y comparte con las participantes qué te funcionó mejor.',
       'Despedida', false, 'Activa', false
FROM public.taller t
WHERE t.nombre = 'Recetas rápidas para la semana'
  AND NOT EXISTS (SELECT 1 FROM public.taller_actividad a WHERE a.id_taller = t.id_taller AND a.titulo = '¡Buen provecho!');

INSERT INTO public.taller_recurso (id_actividad, tipo, nombre, url)
SELECT a.id_actividad, 'Enlace', 'Recetas en menos de 20 minutos (Chef Oropeza)',
       'https://www.youtube.com/watch?v=FOOBs3Sh22E'
FROM public.taller_actividad a
JOIN public.taller t ON t.id_taller = a.id_taller
WHERE t.nombre = 'Recetas rápidas para la semana' AND a.titulo = 'Video guiado del tema 1'
  AND NOT EXISTS (SELECT 1 FROM public.taller_recurso r WHERE r.id_actividad = a.id_actividad
                  AND r.nombre = 'Recetas en menos de 20 minutos (Chef Oropeza)');
