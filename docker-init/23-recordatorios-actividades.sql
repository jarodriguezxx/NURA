\connect auth_db

CREATE TABLE IF NOT EXISTS public.taller_recordatorio (
    id_taller bigint NOT NULL REFERENCES public.taller(id_taller) ON DELETE CASCADE,
    id_paciente bigint NOT NULL REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    inicio timestamptz NOT NULL,
    enviado_en timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (id_taller, id_paciente, inicio)
);
