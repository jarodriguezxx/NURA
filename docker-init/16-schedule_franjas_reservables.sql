\connect schedule_db
-- Equivalente a backend/migrations/013_schedule_franjas_reservables.sql.
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.franja_disponibilidad IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.franja_disponibilidad ADD COLUMN reservable boolean NOT NULL DEFAULT false;
UPDATE public.franja_disponibilidad SET reservable = true WHERE modalidades IS NOT NULL;
COMMIT;
