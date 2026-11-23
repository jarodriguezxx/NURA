\connect patients_db
-- Ejecutar en patients_db tras respaldo. Notas existentes permanecen visibles.
BEGIN;
ALTER TABLE public.expediente_nota ADD COLUMN IF NOT EXISTS eliminada_en timestamptz;
COMMIT;
