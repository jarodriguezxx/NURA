-- Dossier del curso (auditoría): el PDF vive en la carpeta del taller de Drive y se
-- reescribe siempre el mismo archivo, así que el id y el enlace se guardan en el taller.
-- Run once against an existing volume: see README (psql with ON_ERROR_STOP=1).
BEGIN;
ALTER TABLE public.taller
    ADD COLUMN IF NOT EXISTS export_drive_file_id text,
    ADD COLUMN IF NOT EXISTS export_generada_en timestamptz;
COMMIT;
