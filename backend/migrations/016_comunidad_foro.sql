-- Aditiva y repetible. Foro común autenticado; nunca replica contenido en Meta.
CREATE TABLE IF NOT EXISTS public.foro_publicacion (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario integer NOT NULL REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    texto varchar(1200) NOT NULL CHECK (char_length(btrim(texto)) BETWEEN 3 AND 1200),
    etiqueta varchar(32) NOT NULL CHECK (etiqueta IN ('Reflexión', 'Logro compartido', 'Busca apoyo', 'Acompañamiento', 'Del taller')),
    creada_en timestamptz NOT NULL DEFAULT now(),
    actualizada_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS foro_publicacion_autor ON public.foro_publicacion(id_usuario);
CREATE TABLE IF NOT EXISTS public.foro_comentario (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    publicacion_id bigint NOT NULL REFERENCES public.foro_publicacion(id) ON DELETE CASCADE,
    id_usuario integer NOT NULL REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    texto varchar(600) NOT NULL CHECK (char_length(btrim(texto)) BETWEEN 2 AND 600),
    creada_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS foro_comentario_publicacion ON public.foro_comentario(publicacion_id, id);
CREATE INDEX IF NOT EXISTS foro_comentario_autor ON public.foro_comentario(id_usuario);
CREATE TABLE IF NOT EXISTS public.foro_apoyo (
    publicacion_id bigint NOT NULL REFERENCES public.foro_publicacion(id) ON DELETE CASCADE,
    id_usuario integer NOT NULL REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    PRIMARY KEY (publicacion_id, id_usuario)
);
CREATE INDEX IF NOT EXISTS foro_apoyo_usuario ON public.foro_apoyo(id_usuario);

-- Conservar admin_id histórico, sin atribuir IDs de usuario a la tabla admins.
ALTER TABLE public.facebook_fijada_evento ALTER COLUMN admin_id DROP NOT NULL;
ALTER TABLE public.facebook_fijada_evento ADD COLUMN IF NOT EXISTS actor_id integer;
ALTER TABLE public.facebook_fijada_evento ADD COLUMN IF NOT EXISTS actor_rol varchar(20);
UPDATE public.facebook_fijada_evento SET actor_id = admin_id, actor_rol = 'Admin' WHERE actor_id IS NULL;
ALTER TABLE public.facebook_fijada_evento ALTER COLUMN actor_id SET NOT NULL;
ALTER TABLE public.facebook_fijada_evento ALTER COLUMN actor_rol SET NOT NULL;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'facebook_evento_actor_valido'
                   AND conrelid = 'public.facebook_fijada_evento'::regclass) THEN
        ALTER TABLE public.facebook_fijada_evento ADD CONSTRAINT facebook_evento_actor_valido
        CHECK (actor_id > 0 AND ((actor_rol = 'Admin' AND admin_id IS NOT NULL AND admin_id = actor_id)
                                OR (actor_rol = 'Nutrióloga' AND admin_id IS NULL)));
    END IF;
END $$;
