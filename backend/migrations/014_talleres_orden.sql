-- Reordenable de fichas: la especialista mueve el flujo del curso sin rehacer las fichas.
-- Run once against an existing volume: see README (psql with ON_ERROR_STOP=1).
BEGIN;
ALTER TABLE public.taller_actividad
    ADD COLUMN IF NOT EXISTS orden integer NOT NULL DEFAULT 0;
-- Backfill: las fichas existentes conservan su orden actual (fecha de creación).
UPDATE public.taller_actividad a
    SET orden = sub.n
    FROM (SELECT id_actividad,
                 row_number() OVER (PARTITION BY id_taller ORDER BY creada_en, id_actividad) AS n
          FROM public.taller_actividad) sub
    WHERE a.id_actividad = sub.id_actividad;
COMMIT;
