-- Join requests: patients ask to enter a course and specialists accept or reject them.
-- Rows that existed before this migration were manual enrollments: they start as accepted.
-- Run once against an existing volume: see README (psql with ON_ERROR_STOP=1).
BEGIN;
ALTER TABLE public.taller_inscripcion
    ADD COLUMN IF NOT EXISTS estado varchar(20) NOT NULL DEFAULT 'Aceptada'
        CHECK (estado IN ('Pendiente', 'Aceptada', 'Rechazada'));
ALTER TABLE public.taller_inscripcion ALTER COLUMN estado SET DEFAULT 'Aceptada';
CREATE INDEX IF NOT EXISTS idx_taller_inscripcion_estado
    ON public.taller_inscripcion (id_taller, estado);
COMMIT;
