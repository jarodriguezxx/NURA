\connect patients_db
-- Apply in patients_db. Preserve existing patient-to-record relationships.
BEGIN;
ALTER TABLE public.expediente ADD COLUMN IF NOT EXISTS motivo_consulta text;
UPDATE public.expediente SET motivo_consulta='' WHERE motivo_consulta IS NULL;
ALTER TABLE public.expediente ALTER COLUMN motivo_consulta SET DEFAULT '';
ALTER TABLE public.expediente ALTER COLUMN motivo_consulta SET NOT NULL;
ALTER TABLE public.expediente ADD COLUMN IF NOT EXISTS antecedentes text NOT NULL DEFAULT '';
ALTER TABLE public.expediente ADD COLUMN IF NOT EXISTS creado_en timestamptz;
ALTER TABLE public.expediente ALTER COLUMN creado_en SET DEFAULT now();
ALTER TABLE public.expediente ADD COLUMN IF NOT EXISTS actualizado_en timestamptz;
ALTER TABLE public.expediente ALTER COLUMN actualizado_en SET DEFAULT now();
ALTER TABLE public.expediente ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX IF NOT EXISTS paciente_expediente_unico ON public.paciente(id_expediente);
CREATE TABLE IF NOT EXISTS public.expediente_nota (
    id_nota bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_expediente integer NOT NULL REFERENCES public.expediente(id_expediente),
    id_autor integer NOT NULL,
    autor_nombre text NOT NULL,
    id_cita integer,
    texto text NOT NULL CHECK(length(trim(texto)) BETWEEN 1 AND 5000),
    creada_en timestamptz NOT NULL DEFAULT now(),
    solicitud uuid NOT NULL,
    UNIQUE(id_expediente,solicitud)
);
CREATE INDEX IF NOT EXISTS expediente_nota_fecha ON public.expediente_nota(id_expediente,creada_en DESC,id_nota DESC);
COMMIT;
