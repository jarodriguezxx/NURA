BEGIN;
ALTER TABLE public.cita ADD COLUMN meet_preparacion_fallida boolean NOT NULL DEFAULT false;
COMMIT;
