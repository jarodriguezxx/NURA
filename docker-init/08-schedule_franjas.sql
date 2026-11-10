\connect schedule_db
-- Esquema equivalente a backend/migrations/005_schedule_franjas.sql.
BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE public.franja_disponibilidad (
    id_franja bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_especialista integer NOT NULL CHECK (id_especialista > 0),
    fecha date NOT NULL,
    hora_inicio time NOT NULL,
    hora_fin time NOT NULL,
    zona_horaria varchar(100) NOT NULL CHECK (length(zona_horaria) > 0),
    inicio_utc timestamptz NOT NULL,
    fin_utc timestamptz NOT NULL,
    duracion_minutos integer NOT NULL CHECK (duracion_minutos > 0),
    grupo_id uuid,
    -- NULL significa "sin modalidades configuradas": no se ofrece para reservar.
    modalidades text[],
    ubicacion varchar(255),
    direccion varchar(500),
    CHECK (hora_fin > hora_inicio),
    CHECK (fin_utc > inicio_utc),
    CHECK (duracion_minutos * interval '1 minute' <= fin_utc - inicio_utc),
    CONSTRAINT chk_franja_modalidades CHECK (
        modalidades IS NULL
        OR (cardinality(modalidades) BETWEEN 1 AND 2
            AND modalidades <@ ARRAY['presencial', 'virtual']::text[])
    ),
    CONSTRAINT chk_franja_presencial CHECK (
        (modalidades IS NULL AND ubicacion IS NULL AND direccion IS NULL)
        OR (modalidades IS NOT NULL AND (
            ('presencial' = ANY(modalidades)
                AND ubicacion IS NOT NULL AND btrim(ubicacion) <> ''
                AND direccion IS NOT NULL AND btrim(direccion) <> '')
            OR (NOT ('presencial' = ANY(modalidades))
                AND ubicacion IS NULL AND direccion IS NULL)
        ))
    ),
    CONSTRAINT ex_franja_especialista_sin_traslape EXCLUDE USING gist (
        id_especialista WITH =,
        tstzrange(inicio_utc, fin_utc, '[)') WITH &&
    )
);
CREATE INDEX idx_franja_especialista_fecha ON public.franja_disponibilidad (id_especialista, fecha);
COMMIT;
