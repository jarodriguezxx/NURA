\connect auth_db
CREATE TABLE IF NOT EXISTS public.resena_inicio (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tema text NOT NULL,
    estrellas smallint NOT NULL CHECK (estrellas BETWEEN 1 AND 5),
    comentario text NOT NULL CHECK (char_length(btrim(comentario)) BETWEEN 10 AND 500),
    estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
    creada_en timestamptz NOT NULL DEFAULT now(),
    revisada_en timestamptz,
    revisada_por integer
);
