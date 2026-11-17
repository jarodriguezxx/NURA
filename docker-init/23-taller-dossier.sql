\connect auth_db

-- Dossier del curso (auditoría): id y fecha del PDF que vive en la carpeta del taller.
ALTER TABLE public.taller
    ADD COLUMN IF NOT EXISTS export_drive_file_id text,
    ADD COLUMN IF NOT EXISTS export_generada_en timestamptz;
