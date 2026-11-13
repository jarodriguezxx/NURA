-- Aplicar una vez en schedule_db tras revisar y respaldar el destino.
-- Solo prepara la cola; no modifica citas ni eventos existentes.
BEGIN;
CREATE TABLE public.retiro_evento_meet (
    id_retiro bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_cita integer NOT NULL UNIQUE REFERENCES public.cita(id_cita),
    operacion_meet uuid NOT NULL UNIQUE,
    fecha_inicio timestamptz NOT NULL,
    fecha_fin timestamptz NOT NULL CHECK (fecha_fin > fecha_inicio),
    estado varchar(20) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'retirado')),
    requiere_verificacion boolean NOT NULL DEFAULT true,
    intentos integer NOT NULL DEFAULT 0 CHECK (intentos >= 0),
    proximo_intento timestamptz NOT NULL,
    lease_token uuid,
    lease_hasta timestamptz,
    ultima_salida varchar(20) CHECK (ultima_salida IN ('retirado', 'ausente', 'error')),
    CHECK ((lease_token IS NULL) = (lease_hasta IS NULL)),
    CHECK (estado <> 'retirado' OR lease_token IS NULL)
);
CREATE INDEX idx_retiro_meet_pendiente ON public.retiro_evento_meet (proximo_intento, id_retiro)
    WHERE estado = 'pendiente';
COMMIT;
