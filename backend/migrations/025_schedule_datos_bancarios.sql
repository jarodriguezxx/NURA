BEGIN;
ALTER TABLE public.cita
    ADD COLUMN IF NOT EXISTS transferencia_banco varchar(100),
    ADD COLUMN IF NOT EXISTS transferencia_titular varchar(120),
    ADD COLUMN IF NOT EXISTS transferencia_clabe varchar(18),
    ADD COLUMN IF NOT EXISTS transferencia_actualizada_en timestamptz;
COMMIT;
