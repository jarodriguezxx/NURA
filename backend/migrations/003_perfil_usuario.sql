-- Self-service profile: occupation, description and avatar image.
-- Existing users are not changed; new columns start empty.
BEGIN;
ALTER TABLE public.usuario
    ADD COLUMN IF NOT EXISTS ocupacion varchar(80),
    ADD COLUMN IF NOT EXISTS descripcion varchar(500),
    ADD COLUMN IF NOT EXISTS creada_con_google boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS pseudonimo varchar(32),
    ADD COLUMN IF NOT EXISTS usar_pseudonimo boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS metas varchar(640),
    ADD COLUMN IF NOT EXISTS telefono varchar(20);
CREATE TABLE IF NOT EXISTS public.usuario_avatar (
    id_usuario integer PRIMARY KEY REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    imagen bytea NOT NULL,
    content_type varchar(20) NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
    actualizada timestamptz NOT NULL DEFAULT now()
);
COMMIT;
