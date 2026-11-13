\connect schedule_db
-- Equivalente a backend/migrations/014_schedule_contrapropuestas.sql.
BEGIN;
CREATE TABLE public.contrapropuesta_cita (
    id_cita_original integer NOT NULL UNIQUE REFERENCES public.cita(id_cita),
    id_cita_propuesta integer NOT NULL UNIQUE REFERENCES public.cita(id_cita),
    motivo varchar(500) NOT NULL CHECK (btrim(motivo) <> ''),
    tipo varchar(10) NOT NULL CHECK (tipo IN ('bloque', 'manual')),
    CHECK (id_cita_original <> id_cita_propuesta)
);
COMMIT;
