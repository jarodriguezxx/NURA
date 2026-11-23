\connect auth_db
BEGIN;
ALTER TABLE public.taller ADD COLUMN IF NOT EXISTS fecha_pago_inicio date,
 ADD COLUMN IF NOT EXISTS fecha_pago_fin date;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.taller'::regclass AND conname='taller_periodo_pago_check') THEN
  ALTER TABLE public.taller ADD CONSTRAINT taller_periodo_pago_check CHECK(
   (fecha_pago_inicio IS NULL AND fecha_pago_fin IS NULL) OR
   (fecha_pago_inicio IS NOT NULL AND fecha_pago_fin IS NOT NULL AND fecha_pago_fin>=fecha_pago_inicio));
 END IF;
END $$;
ALTER TABLE public.taller_inscripcion ADD COLUMN IF NOT EXISTS pago_desde timestamptz;
COMMIT;
