-- Aplicar una vez en schedule_db después de 007 y de respaldar el destino.
-- Las citas pendientes anteriores no reciben un vencimiento inventado.
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.cita IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.cita ADD COLUMN solicitud_vence timestamptz;
ALTER TABLE public.cita ADD CONSTRAINT chk_solicitud_vence
    CHECK (solicitud_vence IS NULL OR estado = 'pendiente');
ALTER TABLE public.cita DROP CONSTRAINT chk_modalidad_cita;
ALTER TABLE public.cita ADD CONSTRAINT chk_modalidad_cita CHECK (
    (modalidad = 'presencial'
        AND ubicacion IS NOT NULL AND btrim(ubicacion) <> ''
        AND direccion IS NOT NULL AND btrim(direccion) <> '')
    OR
    (modalidad = 'virtual'
        AND (estado IN ('pendiente', 'preparando', 'cancelada') OR enlace_virtual IS NOT NULL))
);
CREATE INDEX idx_cita_solicitud_vence ON public.cita (solicitud_vence)
    WHERE estado = 'pendiente' AND solicitud_vence IS NOT NULL;
COMMIT;
