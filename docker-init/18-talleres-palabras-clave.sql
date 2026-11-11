-- Run after 17-talleres-orden.sql for new volumes.
\connect auth_db
-- Palabras clave del curso (antes "tema"): chips múltiples que apoyan la descripción.
BEGIN;
ALTER TABLE public.taller
    ADD COLUMN IF NOT EXISTS palabras_clave text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.taller DROP COLUMN IF EXISTS edicion;
ALTER TABLE public.taller DROP COLUMN IF EXISTS tema;
COMMIT;
