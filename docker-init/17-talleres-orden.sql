-- Run after 16-talleres-comentarios.sql for new volumes.
\connect auth_db
-- Reordenable de fichas: la especialista mueve el flujo del curso sin rehacer las fichas.
BEGIN;
ALTER TABLE public.taller_actividad
    ADD COLUMN IF NOT EXISTS orden integer NOT NULL DEFAULT 0;
COMMIT;
