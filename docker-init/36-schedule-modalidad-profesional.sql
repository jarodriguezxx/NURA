\connect schedule_db
BEGIN;
ALTER TABLE public.cita DROP CONSTRAINT cita_modalidad_check;
ALTER TABLE public.cita ADD CONSTRAINT cita_modalidad_check CHECK (modalidad IN ('presencial','virtual','por_definir'));
ALTER TABLE public.cita DROP CONSTRAINT chk_modalidad_cita;
ALTER TABLE public.cita ADD CONSTRAINT chk_modalidad_cita CHECK (
 (modalidad='presencial' AND ubicacion IS NOT NULL AND btrim(ubicacion)<>'' AND direccion IS NOT NULL AND btrim(direccion)<>'')
 OR (modalidad='virtual' AND (estado IN ('pendiente','pendiente_pago','preparando','cancelada') OR enlace_virtual IS NOT NULL))
 OR (modalidad='por_definir' AND estado IN ('pendiente','cancelada') AND enlace_virtual IS NULL AND operacion_meet IS NULL AND evento_meet IS NULL)
);
COMMIT;
