\connect auth_db
BEGIN;
CREATE TABLE IF NOT EXISTS public.recuperacion_limite (
 clave char(64) PRIMARY KEY, solicitudes timestamptz[] NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS public.recuperacion_contrasena (
 token_hash char(64) PRIMARY KEY,
 cuenta_tipo text NOT NULL CHECK(cuenta_tipo IN ('usuario','admin')),
 cuenta_id integer NOT NULL,
 contrasena_firma char(64) NOT NULL,
 creada_en timestamptz NOT NULL DEFAULT statement_timestamp(),
 vence_en timestamptz NOT NULL,
 usada_en timestamptz
);
CREATE INDEX IF NOT EXISTS recuperacion_cuenta ON public.recuperacion_contrasena(cuenta_tipo,cuenta_id);
CREATE TABLE IF NOT EXISTS public.revocacion_sesion (
 cuenta_tipo text NOT NULL CHECK(cuenta_tipo IN ('usuario','admin')),
 cuenta_id integer NOT NULL, desde timestamptz NOT NULL,
 PRIMARY KEY(cuenta_tipo,cuenta_id)
);
COMMIT;
