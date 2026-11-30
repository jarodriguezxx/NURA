\connect auth_db
-- Actividades de pago: la profesional puede confirmar la inscripción al recibir el comprobante.
-- Nace apagada para no cambiar el comportamiento de las actividades existentes.
BEGIN;
ALTER TABLE public.taller
    ADD COLUMN IF NOT EXISTS confirmacion_automatica boolean NOT NULL DEFAULT false;
COMMIT;
