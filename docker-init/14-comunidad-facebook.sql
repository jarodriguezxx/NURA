\connect auth_db

-- Equivalente a backend/migrations/008_comunidad_facebook.sql para volúmenes nuevos.
CREATE TABLE IF NOT EXISTS public.facebook_fijada (
    page_id varchar(64) NOT NULL CHECK (page_id ~ '^[0-9]+$'),
    posicion smallint NOT NULL CHECK (posicion BETWEEN 1 AND 3),
    post_id varchar(140) NOT NULL CHECK (post_id ~ '^[0-9]+_[0-9]+$'),
    creada_en timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (page_id, posicion),
    UNIQUE (page_id, post_id),
    CHECK (split_part(post_id, '_', 1) = page_id)
);

CREATE TABLE IF NOT EXISTS public.facebook_fijada_evento (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    page_id varchar(64) NOT NULL,
    post_id varchar(140) NOT NULL,
    admin_id integer NOT NULL,
    accion varchar(10) NOT NULL CHECK (accion IN ('fijar', 'desfijar')),
    creada_en timestamptz NOT NULL DEFAULT now()
);
