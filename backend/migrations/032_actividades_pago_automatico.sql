-- Actividades de pago: la profesional puede confirmar la inscripción al recibir el comprobante.
-- Nace apagada para no cambiar el comportamiento de las actividades existentes.
-- Run once against an existing volume: see README (psql with ON_ERROR_STOP=1).
BEGIN;
ALTER TABLE public.taller
    ADD COLUMN IF NOT EXISTS confirmacion_automatica boolean NOT NULL DEFAULT false;
COMMIT;
