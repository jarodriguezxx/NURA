-- Run after 08-talleres.sql for new volumes.
\connect auth_db
-- Join requests: patients ask to enter a course and specialists accept or reject them.
BEGIN;
ALTER TABLE public.taller_inscripcion
    ADD COLUMN IF NOT EXISTS estado varchar(20) NOT NULL DEFAULT 'Aceptada'
        CHECK (estado IN ('Pendiente', 'Aceptada', 'Rechazada'));
ALTER TABLE public.taller_inscripcion ALTER COLUMN estado SET DEFAULT 'Aceptada';
CREATE INDEX IF NOT EXISTS idx_taller_inscripcion_estado
    ON public.taller_inscripcion (id_taller, estado);
COMMIT;
