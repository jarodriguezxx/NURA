-- Talleres: ediciones sucesivas del mismo tema (Alimentación 1, 2, 3...).
-- The edition number is computed by the API on save; the columns only persist it.
BEGIN;
ALTER TABLE public.taller
    ADD COLUMN IF NOT EXISTS tema varchar(120),
    ADD COLUMN IF NOT EXISTS edicion integer;
CREATE INDEX IF NOT EXISTS idx_taller_tema ON public.taller (lower(tema));
COMMIT;
