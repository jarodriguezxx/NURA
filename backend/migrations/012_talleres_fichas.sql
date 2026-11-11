-- Course fichas: the same activity table now holds nine typed fichas plus a preview flag.
-- vista_previa marks the fichas a non-enrolled patient may read before requesting to join.
-- Run once against an existing volume: see README (psql with ON_ERROR_STOP=1).
BEGIN;
ALTER TABLE public.taller_actividad
    DROP CONSTRAINT IF EXISTS taller_actividad_tipo_check;
ALTER TABLE public.taller_actividad
    ADD CONSTRAINT taller_actividad_tipo_check
    CHECK (tipo IN ('Bienvenida', 'Título', 'Contenido', 'Recurso', 'Nota', 'Actividad',
                    'Autoevaluación', 'Chat', 'Despedida'));
ALTER TABLE public.taller_actividad
    ADD COLUMN IF NOT EXISTS vista_previa boolean NOT NULL DEFAULT false;
COMMIT;
