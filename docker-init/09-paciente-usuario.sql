\connect patients_db
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS paciente_usuario_unico ON public.paciente (id_usuario);
COMMIT;
