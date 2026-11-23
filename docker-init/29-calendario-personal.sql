\connect auth_db
-- Ejecutar en auth_db. Solo agrega la preferencia revocable del paciente.
BEGIN;
CREATE TABLE IF NOT EXISTS public.calendario_suscripcion (
    id_usuario integer PRIMARY KEY REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    nonce uuid NOT NULL UNIQUE,
    activo boolean NOT NULL DEFAULT true,
    creada_en timestamptz NOT NULL DEFAULT statement_timestamp(),
    actualizada_en timestamptz NOT NULL DEFAULT statement_timestamp()
);
COMMIT;
