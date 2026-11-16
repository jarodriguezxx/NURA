-- Aplicar una sola vez en schedule_db, después de revisar y respaldar el destino.
-- No modifica franjas ni citas existentes y no inventa direcciones.
BEGIN;
CREATE TABLE public.consultorio_especialista (
    id_especialista integer PRIMARY KEY CHECK (id_especialista > 0),
    ubicacion varchar(255) NOT NULL CHECK (btrim(ubicacion) <> ''),
    direccion varchar(500) NOT NULL CHECK (btrim(direccion) <> '')
);
COMMIT;
