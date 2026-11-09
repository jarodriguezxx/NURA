\connect diary_db
-- Apply in diary_db. User and patient IDs belong to the auth/patients databases.
BEGIN;
CREATE TABLE IF NOT EXISTS public.diario_asignacion (
    id_paciente integer NOT NULL,
    id_especialista integer NOT NULL,
    activa boolean NOT NULL DEFAULT true,
    creada_en timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (id_paciente, id_especialista)
);
CREATE UNIQUE INDEX IF NOT EXISTS diario_propietario ON public.diario (id_diario, id_paciente);
CREATE TABLE IF NOT EXISTS public.diario_permiso (
    id_permiso bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_diario integer NOT NULL,
    id_paciente integer NOT NULL,
    id_especialista integer NOT NULL,
    autorizada_en timestamptz NOT NULL DEFAULT now(),
    revocada_en timestamptz,
    FOREIGN KEY (id_diario, id_paciente) REFERENCES public.diario(id_diario, id_paciente) ON DELETE CASCADE,
    FOREIGN KEY (id_paciente, id_especialista) REFERENCES public.diario_asignacion(id_paciente, id_especialista)
);
CREATE UNIQUE INDEX IF NOT EXISTS diario_permiso_activo ON public.diario_permiso(id_diario, id_especialista) WHERE revocada_en IS NULL;
CREATE INDEX IF NOT EXISTS diario_permiso_especialista ON public.diario_permiso(id_especialista, id_diario) WHERE revocada_en IS NULL;
COMMIT;
