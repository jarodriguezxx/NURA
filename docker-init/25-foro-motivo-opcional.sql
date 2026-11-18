\connect auth_db
-- Equivalente de backend/migrations/023_foro_motivo_opcional.sql.
ALTER TABLE public.foro_moderacion_evento ALTER COLUMN motivo DROP NOT NULL;
ALTER TABLE public.foro_moderacion_evento DROP CONSTRAINT IF EXISTS foro_moderacion_evento_motivo_check;
ALTER TABLE public.foro_moderacion_evento ADD CONSTRAINT foro_moderacion_evento_motivo_check
CHECK ((accion IN ('aprobar', 'restaurar') AND motivo IS NULL)
    OR (motivo IS NOT NULL AND char_length(btrim(motivo)) BETWEEN 3 AND 500));
