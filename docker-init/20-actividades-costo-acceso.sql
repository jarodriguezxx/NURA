\connect auth_db

-- Costo por persona en MXN, expresado en centavos para evitar redondeos.
-- NULL conserva el costo pendiente de actividades anteriores; 0 representa una actividad gratuita.
BEGIN;
ALTER TABLE public.taller
    ADD COLUMN IF NOT EXISTS precio_centavos integer CHECK (precio_centavos BETWEEN 0 AND 99999999),
    ADD COLUMN IF NOT EXISTS sede text,
    ADD COLUMN IF NOT EXISTS enlace text;
COMMIT;
