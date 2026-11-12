\connect auth_db

-- Los programas mixtos tienen una inscripción y un cupo para todo su calendario.
BEGIN;

ALTER TABLE public.taller
    ADD COLUMN IF NOT EXISTS palabras_clave text[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS tipo_programa text NOT NULL DEFAULT 'Curso'
        CHECK (tipo_programa IN ('Curso', 'Taller', 'Evento', 'Conferencia')),
    ADD COLUMN IF NOT EXISTS numero_sesiones integer CHECK (numero_sesiones BETWEEN 1 AND 100),
    ADD COLUMN IF NOT EXISTS hora_inicio time,
    ADD COLUMN IF NOT EXISTS ponente text,
    ADD COLUMN IF NOT EXISTS calendario jsonb NOT NULL DEFAULT '[]'
        CHECK (jsonb_typeof(calendario) = 'array');

-- Compatibilidad con instalaciones donde todavía existen las columnas de edición.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public' AND table_name = 'taller' AND column_name = 'tema') THEN
        UPDATE public.taller SET palabras_clave = ARRAY[left(trim(tema), 30)]
        WHERE tema IS NOT NULL AND trim(tema) <> '' AND palabras_clave = '{}';
    END IF;
END $$;

COMMIT;
