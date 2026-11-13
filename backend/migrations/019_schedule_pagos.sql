-- Tarifas por especialista y comprobantes privados de citas.
-- Aplicar una vez en schedule_db después de 018_schedule_cambios_franja.sql.
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.cita IN ACCESS EXCLUSIVE MODE;

CREATE TABLE public.tarifa_especialista (
    id_especialista integer PRIMARY KEY CHECK (id_especialista > 0),
    precio_centavos integer NOT NULL CHECK (precio_centavos BETWEEN 0 AND 99999999),
    actualizada_en timestamptz NOT NULL DEFAULT statement_timestamp()
);

ALTER TABLE public.cita
    ADD COLUMN precio_centavos integer NOT NULL DEFAULT 0
        CHECK (precio_centavos BETWEEN 0 AND 99999999),
    ADD COLUMN estado_pago text NOT NULL DEFAULT 'no_requerido'
        CHECK (estado_pago IN ('no_requerido', 'pendiente', 'revision', 'reemplazo', 'confirmado', 'cancelado', 'transferido')),
    ADD COLUMN pago_vence timestamptz,
    ADD COLUMN comprobante_nombre varchar(255),
    ADD COLUMN comprobante_mime varchar(100),
    ADD COLUMN comprobante_archivo bytea,
    ADD COLUMN comprobante_en timestamptz,
    ADD COLUMN comprobante_motivo varchar(500),
    ADD COLUMN comprobante_version integer NOT NULL DEFAULT 0 CHECK (comprobante_version >= 0);

ALTER TABLE public.cita DROP CONSTRAINT chk_estado_cita;
ALTER TABLE public.cita ADD CONSTRAINT chk_estado_cita CHECK (
    estado IN ('preparando', 'pendiente', 'pendiente_pago', 'confirmada', 'cancelada', 'completada')
);

ALTER TABLE public.cita DROP CONSTRAINT chk_modalidad_cita;
ALTER TABLE public.cita ADD CONSTRAINT chk_modalidad_cita CHECK (
    (modalidad = 'presencial' AND ubicacion IS NOT NULL AND btrim(ubicacion) <> ''
        AND direccion IS NOT NULL AND btrim(direccion) <> '')
    OR (modalidad = 'virtual' AND (estado IN ('pendiente', 'pendiente_pago', 'preparando', 'cancelada')
        OR enlace_virtual IS NOT NULL))
);

ALTER TABLE public.cita ADD CONSTRAINT chk_pago_cita CHECK (
    (estado = 'pendiente_pago' AND precio_centavos > 0
        AND estado_pago IN ('pendiente', 'revision', 'reemplazo') AND pago_vence IS NOT NULL)
    OR (estado <> 'pendiente_pago' AND pago_vence IS NULL
        AND estado_pago IN ('no_requerido', 'confirmado', 'cancelado', 'transferido'))
);

ALTER TABLE public.cita ADD CONSTRAINT chk_comprobante_cita CHECK (
    (comprobante_archivo IS NULL AND (
        (estado_pago='transferido' AND comprobante_nombre IS NOT NULL
            AND comprobante_mime IN ('image/png', 'image/jpeg', 'application/pdf')
            AND comprobante_en IS NOT NULL AND comprobante_version > 0)
        OR (comprobante_nombre IS NULL AND comprobante_mime IS NULL
            AND comprobante_en IS NULL AND comprobante_version = 0)))
    OR (comprobante_archivo IS NOT NULL AND comprobante_nombre IS NOT NULL
        AND comprobante_mime IN ('image/png', 'image/jpeg', 'application/pdf')
        AND comprobante_en IS NOT NULL AND comprobante_version > 0
        AND estado_pago IN ('revision', 'reemplazo', 'confirmado', 'cancelado'))
);

CREATE INDEX idx_cita_pago_vence ON public.cita (pago_vence)
    WHERE estado = 'pendiente_pago';
CREATE INDEX idx_cita_pagos_revision ON public.cita (id_especialista, comprobante_en)
    WHERE estado = 'pendiente_pago' AND estado_pago = 'revision';
COMMIT;
