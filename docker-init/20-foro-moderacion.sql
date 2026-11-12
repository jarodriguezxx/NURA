\connect auth_db
-- Equivalente a backend/migrations/017_foro_moderacion.sql.
ALTER TABLE public.foro_publicacion ADD COLUMN IF NOT EXISTS estado varchar(10) NOT NULL DEFAULT 'Visible' CHECK (estado IN ('Visible', 'Oculto', 'Retirado'));
ALTER TABLE public.foro_publicacion ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 0 CHECK (version >= 0);
ALTER TABLE public.foro_comentario ADD COLUMN IF NOT EXISTS estado varchar(10) NOT NULL DEFAULT 'Visible' CHECK (estado IN ('Visible', 'Oculto', 'Retirado'));
ALTER TABLE public.foro_comentario ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 0 CHECK (version >= 0);
CREATE INDEX IF NOT EXISTS foro_publicacion_estado ON public.foro_publicacion(estado, id);
CREATE INDEX IF NOT EXISTS foro_comentario_estado ON public.foro_comentario(estado, id);
CREATE TABLE IF NOT EXISTS public.foro_moderacion_evento (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    publicacion_id bigint NOT NULL,
    comentario_id bigint,
    moderadora_id integer REFERENCES public.usuario(id_usuario) ON DELETE SET NULL,
    accion varchar(12) NOT NULL CHECK (accion IN ('mantener', 'ocultar', 'restaurar', 'retirar')),
    estado_anterior varchar(10) NOT NULL CHECK (estado_anterior IN ('Visible', 'Oculto', 'Retirado')),
    estado_nuevo varchar(10) NOT NULL CHECK (estado_nuevo IN ('Visible', 'Oculto', 'Retirado')),
    version_anterior integer NOT NULL CHECK (version_anterior >= 0),
    motivo varchar(500) NOT NULL CHECK (char_length(btrim(motivo)) BETWEEN 3 AND 500),
    creada_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.foro_reporte (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    publicacion_id bigint NOT NULL REFERENCES public.foro_publicacion(id) ON DELETE CASCADE,
    comentario_id bigint REFERENCES public.foro_comentario(id) ON DELETE CASCADE,
    reportante_id integer REFERENCES public.usuario(id_usuario) ON DELETE SET NULL,
    motivo varchar(24) NOT NULL CHECK (motivo IN ('Acoso o discriminación', 'Spam o publicidad', 'Datos personales', 'Contenido inapropiado', 'Otro')),
    detalle varchar(500) NOT NULL DEFAULT '',
    texto_reportado varchar(1200) NOT NULL,
    version_reportada integer NOT NULL CHECK (version_reportada >= 0),
    estado varchar(10) NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente', 'Resuelto')),
    creada_en timestamptz NOT NULL DEFAULT now(),
    resuelta_en timestamptz,
    evento_id bigint REFERENCES public.foro_moderacion_evento(id),
    CHECK (motivo <> 'Otro' OR char_length(btrim(detalle)) >= 3),
    CHECK ((estado = 'Pendiente' AND resuelta_en IS NULL AND evento_id IS NULL)
        OR (estado = 'Resuelto' AND resuelta_en IS NOT NULL AND evento_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS foro_reporte_publicacion_pendiente ON public.foro_reporte(reportante_id, publicacion_id) WHERE comentario_id IS NULL AND estado = 'Pendiente';
CREATE UNIQUE INDEX IF NOT EXISTS foro_reporte_comentario_pendiente ON public.foro_reporte(reportante_id, comentario_id) WHERE comentario_id IS NOT NULL AND estado = 'Pendiente';
CREATE INDEX IF NOT EXISTS foro_reporte_estado ON public.foro_reporte(estado, id);
CREATE INDEX IF NOT EXISTS foro_reporte_contenido ON public.foro_reporte(publicacion_id, comentario_id, estado);
