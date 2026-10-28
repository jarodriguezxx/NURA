-- Run after the existing authentication schema for new volumes.
\connect auth_db
-- Google identities are separate from local passwords. Existing users are not changed.
BEGIN;
CREATE TABLE IF NOT EXISTS public.cuenta_social (
    id_usuario integer NOT NULL REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    proveedor varchar(30) NOT NULL CHECK (proveedor = 'google'),
    sujeto_proveedor varchar(255) NOT NULL,
    PRIMARY KEY (proveedor, sujeto_proveedor),
    UNIQUE (id_usuario, proveedor)
);
CREATE TABLE IF NOT EXISTS public.google_login_nonce (
    nonce_hash char(64) PRIMARY KEY,
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS google_login_nonce_expiry ON public.google_login_nonce (expires_at);
COMMIT;
