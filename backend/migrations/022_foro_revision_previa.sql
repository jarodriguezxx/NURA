-- Solo auth_db. Preserva filas/estados existentes; cambia únicamente el default nuevo.
ALTER TABLE public.foro_publicacion ALTER COLUMN etiqueta DROP NOT NULL;
ALTER TABLE public.foro_publicacion DROP CONSTRAINT IF EXISTS foro_publicacion_estado_check;
ALTER TABLE public.foro_publicacion ADD CONSTRAINT foro_publicacion_estado_check CHECK (estado IN ('Visible', 'Oculto', 'Retirado', 'Pendiente', 'Rechazado'));
ALTER TABLE public.foro_publicacion ALTER COLUMN estado SET DEFAULT 'Pendiente';
ALTER TABLE public.foro_comentario DROP CONSTRAINT IF EXISTS foro_comentario_estado_check;
ALTER TABLE public.foro_comentario ADD CONSTRAINT foro_comentario_estado_check CHECK (estado IN ('Visible', 'Oculto', 'Retirado', 'Pendiente', 'Rechazado'));
ALTER TABLE public.foro_comentario ALTER COLUMN estado SET DEFAULT 'Pendiente';

ALTER TABLE public.foro_moderacion_evento DROP CONSTRAINT IF EXISTS foro_moderacion_evento_accion_check;
ALTER TABLE public.foro_moderacion_evento ADD CONSTRAINT foro_moderacion_evento_accion_check CHECK (accion IN ('mantener', 'ocultar', 'restaurar', 'retirar', 'aprobar', 'rechazar'));
ALTER TABLE public.foro_moderacion_evento DROP CONSTRAINT IF EXISTS foro_moderacion_evento_estado_anterior_check;
ALTER TABLE public.foro_moderacion_evento ADD CONSTRAINT foro_moderacion_evento_estado_anterior_check CHECK (estado_anterior IN ('Visible', 'Oculto', 'Retirado', 'Pendiente', 'Rechazado'));
ALTER TABLE public.foro_moderacion_evento DROP CONSTRAINT IF EXISTS foro_moderacion_evento_estado_nuevo_check;
ALTER TABLE public.foro_moderacion_evento ADD CONSTRAINT foro_moderacion_evento_estado_nuevo_check CHECK (estado_nuevo IN ('Visible', 'Oculto', 'Retirado', 'Pendiente', 'Rechazado'));

CREATE TABLE IF NOT EXISTS public.foro_notificacion (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario integer NOT NULL REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    evento_id bigint NOT NULL UNIQUE REFERENCES public.foro_moderacion_evento(id) ON DELETE CASCADE,
    creada_en timestamptz NOT NULL DEFAULT now(),
    leida_en timestamptz
);
CREATE INDEX IF NOT EXISTS foro_notificacion_usuario ON public.foro_notificacion(id_usuario, id);
CREATE INDEX IF NOT EXISTS foro_notificacion_no_leida ON public.foro_notificacion(id_usuario) WHERE leida_en IS NULL;
