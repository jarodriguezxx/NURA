-- Run after 09-talleres-recursos.sql for new volumes.
\connect auth_db
-- Successive editions of the same workshop theme; the API numbers them on save.
BEGIN;
ALTER TABLE public.taller
    ADD COLUMN IF NOT EXISTS tema varchar(120),
    ADD COLUMN IF NOT EXISTS edicion integer;
CREATE INDEX IF NOT EXISTS idx_taller_tema ON public.taller (lower(tema));
COMMIT;
