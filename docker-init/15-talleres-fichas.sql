-- Run after 14-talleres-solicitudes.sql for new volumes.
\connect auth_db
-- Course fichas: nine typed fichas plus the preview flag shown before joining.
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
