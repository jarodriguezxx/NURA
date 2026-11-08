\connect patients_db
-- Clinical contact details are independent of the sign-in account.
BEGIN;
ALTER TABLE public.paciente ADD COLUMN IF NOT EXISTS nombre_expediente varchar(120);
ALTER TABLE public.paciente ADD COLUMN IF NOT EXISTS telefono_expediente varchar(20);
ALTER TABLE public.paciente ADD COLUMN IF NOT EXISTS fecha_nacimiento date;
COMMIT;
