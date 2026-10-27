-- Apply once to auth_db, also safe to repeat. Fails if existing emails collide.
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS usuario_correo_lower_key ON public.usuario (lower(correo));
COMMIT;
