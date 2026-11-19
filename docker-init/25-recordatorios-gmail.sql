\connect auth_db

-- Compatible con los recordatorios enviados por la migración 021 anterior.
BEGIN;
CREATE TABLE IF NOT EXISTS public.taller_recordatorio (
    id_taller bigint NOT NULL REFERENCES public.taller(id_taller) ON DELETE CASCADE,
    id_paciente bigint NOT NULL REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    inicio timestamptz NOT NULL,
    enviado_en timestamptz DEFAULT now(),
    PRIMARY KEY (id_taller, id_paciente, inicio)
);
ALTER TABLE public.taller_recordatorio
    ALTER COLUMN enviado_en DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'enviado'
        CHECK (estado IN ('enviado', 'revision', 'omitido'));
COMMIT;
