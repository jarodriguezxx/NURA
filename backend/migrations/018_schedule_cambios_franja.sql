-- Aplicar una vez en schedule_db después de 017 y tras respaldar el destino.
-- No modifica franjas ni citas existentes.
BEGIN;
CREATE TABLE public.cambio_franja (
    id_cambio bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_franja bigint NOT NULL REFERENCES public.franja_disponibilidad(id_franja),
    id_especialista integer NOT NULL CHECK (id_especialista > 0),
    estado varchar(16) NOT NULL DEFAULT 'pendiente'
        CHECK (estado IN ('pendiente', 'revision', 'aplicado', 'descartado')),
    fecha date NOT NULL,
    zona_horaria varchar(100) NOT NULL,
    anterior_inicio timestamptz NOT NULL,
    anterior_fin timestamptz NOT NULL,
    anterior_hora_inicio time NOT NULL,
    anterior_hora_fin time NOT NULL,
    anterior_duracion integer NOT NULL CHECK (anterior_duracion > 0),
    hora_inicio time NOT NULL,
    hora_fin time NOT NULL,
    inicio_utc timestamptz NOT NULL,
    fin_utc timestamptz NOT NULL,
    duracion_minutos integer NOT NULL CHECK (duracion_minutos > 0),
    creada_en timestamptz NOT NULL,
    revisada_en timestamptz,
    limpieza_pendiente boolean NOT NULL DEFAULT false,
    motivo_revision varchar(64),
    CHECK (anterior_fin > anterior_inicio AND fin_utc > inicio_utc AND hora_fin > hora_inicio)
);
CREATE UNIQUE INDEX uq_cambio_franja_activo ON public.cambio_franja (id_franja)
    WHERE estado IN ('pendiente', 'revision');
CREATE TABLE public.cambio_franja_cita (
    id_cambio bigint NOT NULL REFERENCES public.cambio_franja(id_cambio),
    id_cita integer NOT NULL REFERENCES public.cita(id_cita),
    id_reagenda bigint UNIQUE REFERENCES public.reagenda_cita(id_reagenda),
    PRIMARY KEY (id_cambio, id_cita)
);
COMMIT;
