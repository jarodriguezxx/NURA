\connect auth_db
-- auth_db: conexión voluntaria por paciente. Nunca guardar tokens sin cifrar.
BEGIN;
CREATE TABLE IF NOT EXISTS public.calendario_google (
 id_usuario integer PRIMARY KEY REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
 generacion uuid NOT NULL,
 refresh_cifrado text,
 calendario_id text,
 estado text NOT NULL DEFAULT 'sin_conectar' CHECK (estado IN ('sin_conectar','conectado','reautorizar','revision')),
 ultimo_error text,
 sincronizado_en timestamptz,
 intento_en timestamptz,
 actualizada_en timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE IF NOT EXISTS public.calendario_google_oauth (
 estado_hash text PRIMARY KEY,
 id_usuario integer NOT NULL UNIQUE REFERENCES public.calendario_google(id_usuario) ON DELETE CASCADE,
 navegador_hash text NOT NULL,
 verifier_cifrado text NOT NULL,
 generacion uuid NOT NULL,
 vence_en timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.calendario_google_evento (
 id_usuario integer NOT NULL REFERENCES public.calendario_google(id_usuario) ON DELETE CASCADE,
 id_cita integer NOT NULL,
 evento_id text NOT NULL,
 version_hash text NOT NULL,
 PRIMARY KEY(id_usuario,id_cita)
);
COMMIT;
