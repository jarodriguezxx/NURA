\connect schedule_db
-- Equivalente a backend/migrations/011_schedule_consultorio.sql.
BEGIN;
CREATE TABLE public.consultorio_especialista (
    id_especialista integer PRIMARY KEY CHECK (id_especialista > 0),
    ubicacion varchar(255) NOT NULL CHECK (btrim(ubicacion) <> ''),
    direccion varchar(500) NOT NULL CHECK (btrim(direccion) <> '')
);
COMMIT;
