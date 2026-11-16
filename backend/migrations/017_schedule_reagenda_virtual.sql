-- Aplicar una vez en schedule_db después de 016 y tras respaldar el destino.
-- No modifica citas ni solicita cambios en Google.
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.reagenda_cita IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.reagenda_cita DROP CONSTRAINT reagenda_cita_estado_check;
ALTER TABLE public.reagenda_cita ADD CONSTRAINT reagenda_cita_estado_check
    CHECK (estado IN ('pendiente', 'preparando', 'aceptada', 'rechazada', 'vencida', 'cancelada', 'fallida'));
DROP INDEX public.uq_reagenda_pendiente;
CREATE UNIQUE INDEX uq_reagenda_pendiente ON public.reagenda_cita (id_cita_original)
    WHERE estado IN ('pendiente', 'preparando');
COMMIT;
