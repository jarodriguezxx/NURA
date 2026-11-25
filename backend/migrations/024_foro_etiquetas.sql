-- Solo auth_db. Repetible: no reactiva etiquetas eliminadas ni cambia estados.
CREATE TABLE IF NOT EXISTS public.foro_etiqueta (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre varchar(32) NOT NULL UNIQUE CHECK (char_length(btrim(nombre)) BETWEEN 2 AND 32),
    activa boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS foro_etiqueta_nombre_normalizado ON public.foro_etiqueta (lower(nombre));
INSERT INTO public.foro_etiqueta (nombre)
SELECT nombre FROM (VALUES ('Reflexión'), ('Logro compartido'), ('Busca apoyo'), ('Acompañamiento'), ('Del taller')) iniciales(nombre)
WHERE NOT EXISTS (SELECT 1 FROM public.foro_etiqueta)
ON CONFLICT DO NOTHING;
INSERT INTO public.foro_etiqueta (nombre)
SELECT DISTINCT etiqueta FROM public.foro_publicacion WHERE etiqueta IS NOT NULL
ON CONFLICT DO NOTHING;
ALTER TABLE public.foro_publicacion DROP CONSTRAINT IF EXISTS foro_publicacion_etiqueta_check;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'foro_publicacion_etiqueta_catalogo'
                   AND conrelid = 'public.foro_publicacion'::regclass) THEN
        ALTER TABLE public.foro_publicacion ADD CONSTRAINT foro_publicacion_etiqueta_catalogo
        FOREIGN KEY (etiqueta) REFERENCES public.foro_etiqueta(nombre) ON UPDATE CASCADE;
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS foro_publicacion_etiqueta_pagina ON public.foro_publicacion(etiqueta, id DESC);
