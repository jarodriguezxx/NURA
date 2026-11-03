
-- ============================================
-- NURA - BASE DE DATOS DE AGENDA
-- ============================================

\connect schedule_db

-- ============================================
-- 1. DISPONIBILIDAD DE ESPECIALISTAS
-- ============================================

CREATE TABLE public.disponibilidad (
    id_disponibilidad INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    id_especialista INT NOT NULL,

    fecha_inicio DATE NOT NULL,
    fecha_fin DATE NOT NULL,

    -- 1 = lunes, 7 = domingo
    dia_semana SMALLINT NOT NULL
        CHECK (dia_semana BETWEEN 1 AND 7),

    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,

    duracion_minutos INT NOT NULL DEFAULT 60,

    CONSTRAINT chk_fechas_disponibilidad
        CHECK (fecha_fin >= fecha_inicio),

    CONSTRAINT chk_horas_disponibilidad
        CHECK (hora_fin > hora_inicio),

    CONSTRAINT chk_duracion
        CHECK (duracion_minutos > 0)
);

-- ============================================
-- 2. EXCEPCIONES DE DISPONIBILIDAD
-- ============================================

CREATE TABLE public.excepcion_disponibilidad (
    id_excepcion INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    id_especialista INT NOT NULL,

    fecha DATE NOT NULL,

    -- FALSE = día bloqueado
    -- TRUE = horario especial
    disponible BOOLEAN NOT NULL DEFAULT FALSE,

    hora_inicio TIME,
    hora_fin TIME,

    motivo VARCHAR(255),

    CONSTRAINT chk_excepcion_horario
        CHECK (
            (
                disponible = FALSE
                AND hora_inicio IS NULL
                AND hora_fin IS NULL
            )
            OR
            (
                disponible = TRUE
                AND hora_inicio IS NOT NULL
                AND hora_fin IS NOT NULL
                AND hora_fin > hora_inicio
            )
        ),

    CONSTRAINT uq_excepcion_especialista_fecha
        UNIQUE (id_especialista, fecha)
);

-- ============================================
-- 3. CITAS DE PACIENTES
-- ============================================

CREATE TABLE public.cita (
    id_cita INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    id_paciente INT NOT NULL,
    id_especialista INT NOT NULL,

    fecha_inicio TIMESTAMPTZ NOT NULL,
    fecha_fin TIMESTAMPTZ NOT NULL,

    modalidad VARCHAR(20) NOT NULL
        CHECK (
            modalidad IN ('presencial', 'virtual')
        ),

    estado VARCHAR(20) NOT NULL DEFAULT 'confirmada'
        CHECK (
            estado IN (
                'pendiente',
                'confirmada',
                'cancelada',
                'completada'
            )
        ),

    ubicacion VARCHAR(255),
    enlace_virtual TEXT,

    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_fechas_cita
        CHECK (fecha_fin > fecha_inicio),

    CONSTRAINT chk_modalidad_cita
        CHECK (
            (
                modalidad = 'presencial'
                AND ubicacion IS NOT NULL
            )
            OR
            (
                modalidad = 'virtual'
                AND enlace_virtual IS NOT NULL
            )
        )
);

-- ============================================
-- 4. ÍNDICES
-- ============================================

CREATE INDEX idx_cita_especialista_fecha
    ON public.cita (
        id_especialista,
        fecha_inicio
    );

CREATE INDEX idx_cita_paciente
    ON public.cita (
        id_paciente
    );

CREATE INDEX idx_disponibilidad_especialista
    ON public.disponibilidad (
        id_especialista,
        fecha_inicio,
        fecha_fin
    );

CREATE INDEX idx_excepcion_especialista_fecha
    ON public.excepcion_disponibilidad (
        id_especialista,
        fecha
    );

-- ============================================
-- FIN DEL ESQUEMA DE AGENDA
-- ============================================
