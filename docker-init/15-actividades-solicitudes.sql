\connect auth_db
CREATE TABLE IF NOT EXISTS public.taller_solicitud (
    id_solicitud bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_taller bigint NOT NULL REFERENCES public.taller(id_taller) ON DELETE CASCADE,
    id_paciente bigint NOT NULL REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    estado text NOT NULL DEFAULT 'en_revision'
        CHECK (estado IN ('en_revision', 'pendiente_pago', 'pago_en_revision', 'inscrita', 'rechazada')),
    creada_en timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id_taller, id_paciente)
);
CREATE INDEX IF NOT EXISTS taller_solicitud_paciente ON public.taller_solicitud(id_paciente);
