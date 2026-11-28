-- Fichas de curso: día en que pasan a Activa, para mostrarlas en el calendario del Inicio.
-- Run once against an existing volume: see README (psql with ON_ERROR_STOP=1).
BEGIN;
ALTER TABLE public.taller_actividad
    ADD COLUMN IF NOT EXISTS activada_en date;
-- Las fichas ya visibles conservan como día de apertura su fecha de creación.
UPDATE public.taller_actividad
    SET activada_en = creada_en::date
    WHERE estado = 'Activa' AND activada_en IS NULL;
COMMIT;
