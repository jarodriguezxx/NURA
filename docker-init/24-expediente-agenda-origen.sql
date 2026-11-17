\connect patients_db

BEGIN;
ALTER TABLE public.expediente_nota ADD COLUMN IF NOT EXISTS agenda_origen text;
COMMIT;
