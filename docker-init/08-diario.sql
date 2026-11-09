\connect diary_db
-- Apply in diary_db. Additive migration; existing entries are retained.
BEGIN;
ALTER TABLE public.diario ADD COLUMN IF NOT EXISTS emociones text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.diario ADD COLUMN IF NOT EXISTS id_solicitud uuid;
CREATE UNIQUE INDEX IF NOT EXISTS diario_solicitud_unica ON public.diario (id_paciente,id_solicitud);
CREATE INDEX IF NOT EXISTS diario_historial_orden ON public.diario (id_paciente,fecha_hora DESC,id_diario DESC);
COMMIT;
