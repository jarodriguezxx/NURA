-- Aplicar una vez en schedule_db tras revisar y respaldar el destino.
-- Conserva la intención previa: solo se habilitan franjas ya configuradas.
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.franja_disponibilidad IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.franja_disponibilidad ADD COLUMN reservable boolean NOT NULL DEFAULT false;
UPDATE public.franja_disponibilidad SET reservable = true WHERE modalidades IS NOT NULL;
COMMIT;
