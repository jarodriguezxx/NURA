-- Palabras clave del curso (antes "tema"): chips múltiples que apoyan la descripción.
-- El tema existente se conserva convertido en su primera palabra clave.
-- Run once against an existing volume: see README (psql with ON_ERROR_STOP=1).
BEGIN;
ALTER TABLE public.taller
    ADD COLUMN IF NOT EXISTS palabras_clave text[] NOT NULL DEFAULT '{}';
UPDATE public.taller
    SET palabras_clave = ARRAY[trim(tema)]
    WHERE tema IS NOT NULL AND trim(tema) <> '' AND palabras_clave = '{}';
-- La numeración automática de ediciones (tema + edicion) queda fuera del producto.
ALTER TABLE public.taller DROP COLUMN IF EXISTS edicion;
ALTER TABLE public.taller DROP COLUMN IF EXISTS tema;
COMMIT;
