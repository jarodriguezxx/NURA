\connect auth_db

-- El último comprobante de la solicitud se guarda en PostgreSQL sin enlaces públicos.
BEGIN;
ALTER TABLE public.taller_inscripcion
    ADD COLUMN IF NOT EXISTS comprobante_estado text
        CHECK (comprobante_estado IN ('revision', 'reemplazo', 'confirmado')),
    ADD COLUMN IF NOT EXISTS comprobante_nombre text,
    ADD COLUMN IF NOT EXISTS comprobante_mime text,
    ADD COLUMN IF NOT EXISTS comprobante_archivo bytea,
    ADD COLUMN IF NOT EXISTS comprobante_en timestamptz,
    ADD COLUMN IF NOT EXISTS comprobante_motivo text,
    ADD COLUMN IF NOT EXISTS comprobante_version integer NOT NULL DEFAULT 0;
COMMIT;
