-- Aplicar una sola vez en schedule_db, después de respaldar y revisar el destino.
-- Requiere que 005_schedule_franjas.sql se haya aplicado (comparte btree_gist).
-- Si hay citas vigentes solapadas para una especialista o un paciente, se detiene
-- sin modificarlas: revisarlas manualmente antes de volver a intentar.
BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.cita IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
    duplicadas integer;
BEGIN
    SELECT count(*) INTO duplicadas
    FROM public.cita a
    JOIN public.cita b
      ON a.id_especialista = b.id_especialista
     AND a.id_cita < b.id_cita
     AND a.estado <> 'cancelada'
     AND b.estado <> 'cancelada'
     AND tstzrange(a.fecha_inicio, a.fecha_fin, '[)')
         && tstzrange(b.fecha_inicio, b.fecha_fin, '[)');
    IF duplicadas > 0 THEN
        RAISE EXCEPTION 'Existen citas vigentes solapadas de una misma especialista; revisar manualmente antes de migrar.';
    END IF;

    SELECT count(*) INTO duplicadas
    FROM public.cita a
    JOIN public.cita b
      ON a.id_paciente = b.id_paciente
     AND a.id_cita < b.id_cita
     AND a.estado <> 'cancelada'
     AND b.estado <> 'cancelada'
     AND tstzrange(a.fecha_inicio, a.fecha_fin, '[)')
         && tstzrange(b.fecha_inicio, b.fecha_fin, '[)');
    IF duplicadas > 0 THEN
        RAISE EXCEPTION 'Existen citas vigentes solapadas de un mismo paciente; revisar manualmente antes de migrar.';
    END IF;
END;
$$;

-- Estados: se añade 'preparando' para reservas virtuales mientras Google genera el Meet.
ALTER TABLE public.cita DROP CONSTRAINT cita_estado_check;
ALTER TABLE public.cita
    ADD CONSTRAINT chk_estado_cita CHECK (
        estado IN ('preparando', 'pendiente', 'confirmada', 'cancelada', 'completada')
    );

ALTER TABLE public.cita ADD COLUMN id_franja bigint;
ALTER TABLE public.cita ADD COLUMN direccion varchar(500);
ALTER TABLE public.cita ADD COLUMN operacion_meet uuid;
ALTER TABLE public.cita ADD COLUMN evento_meet varchar(255);
ALTER TABLE public.cita ADD COLUMN intentos_meet integer NOT NULL DEFAULT 0
    CHECK (intentos_meet >= 0);
ALTER TABLE public.cita ADD COLUMN preparando_desde timestamptz;
ALTER TABLE public.cita ADD COLUMN meet_lease_hasta timestamptz;

-- Presencial exige ubicación y dirección. Virtual confirmada exige enlace;
-- una reserva virtual en preparación puede no tenerlo todavía.
ALTER TABLE public.cita DROP CONSTRAINT chk_modalidad_cita;
ALTER TABLE public.cita
    ADD CONSTRAINT chk_modalidad_cita CHECK (
        (modalidad = 'presencial'
            AND ubicacion IS NOT NULL AND btrim(ubicacion) <> ''
            AND direccion IS NOT NULL AND btrim(direccion) <> '')
        OR
        (modalidad = 'virtual'
            AND (estado IN ('preparando', 'cancelada') OR enlace_virtual IS NOT NULL))
    );

ALTER TABLE public.cita
    ADD CONSTRAINT chk_preparacion_virtual CHECK (
        (estado = 'preparando'
            AND modalidad = 'virtual'
            AND preparando_desde IS NOT NULL
            AND operacion_meet IS NOT NULL)
        OR (estado <> 'preparando' AND preparando_desde IS NULL AND meet_lease_hasta IS NULL)
    );

-- Garantía real frente a reservas simultáneas: ninguna cita vigente puede
-- solaparse con otra de la misma especialista o del mismo paciente.
ALTER TABLE public.cita
    ADD CONSTRAINT ex_cita_especialista_sin_traslape EXCLUDE USING gist (
        id_especialista WITH =,
        tstzrange(fecha_inicio, fecha_fin, '[)') WITH &&
    ) WHERE (estado <> 'cancelada');

ALTER TABLE public.cita
    ADD CONSTRAINT ex_cita_paciente_sin_traslape EXCLUDE USING gist (
        id_paciente WITH =,
        tstzrange(fecha_inicio, fecha_fin, '[)') WITH &&
    ) WHERE (estado <> 'cancelada');

CREATE INDEX idx_cita_franja ON public.cita (id_franja);
CREATE INDEX idx_cita_preparando ON public.cita (preparando_desde)
    WHERE estado = 'preparando';
COMMIT;
