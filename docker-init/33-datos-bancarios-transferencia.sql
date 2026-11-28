\connect auth_db
BEGIN;
CREATE TABLE IF NOT EXISTS public.cuenta_transferencia_especialista (
    id_especialista integer PRIMARY KEY
        REFERENCES public.especialistas(id_especialista) ON DELETE CASCADE,
    banco varchar(100) NOT NULL DEFAULT '',
    titular varchar(120) NOT NULL DEFAULT '',
    clabe varchar(18) NOT NULL DEFAULT '',
    actualizada_en timestamptz NOT NULL DEFAULT statement_timestamp(),
    CONSTRAINT cuenta_transferencia_clabe_check
        CHECK (clabe = '' OR clabe ~ '^[0-9]{18}$')
);
ALTER TABLE public.taller_inscripcion
    ADD COLUMN IF NOT EXISTS transferencia_banco varchar(100),
    ADD COLUMN IF NOT EXISTS transferencia_titular varchar(120),
    ADD COLUMN IF NOT EXISTS transferencia_clabe varchar(18),
    ADD COLUMN IF NOT EXISTS transferencia_actualizada_en timestamptz;
COMMIT;

\connect schedule_db
BEGIN;
ALTER TABLE public.cita
    ADD COLUMN IF NOT EXISTS transferencia_banco varchar(100),
    ADD COLUMN IF NOT EXISTS transferencia_titular varchar(120),
    ADD COLUMN IF NOT EXISTS transferencia_clabe varchar(18),
    ADD COLUMN IF NOT EXISTS transferencia_actualizada_en timestamptz;
COMMIT;
