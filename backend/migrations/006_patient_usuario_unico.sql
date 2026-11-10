-- Aplicar una sola vez en patients_db, después de respaldo y revisión del destino.
-- No elimina, elige ni combina registros cuando existen vínculos duplicados.
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.paciente IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.paciente GROUP BY id_usuario HAVING count(*) > 1) THEN
        RAISE EXCEPTION 'Existen vínculos duplicados de paciente; revisar manualmente antes de migrar.';
    END IF;
END;
$$;
ALTER TABLE public.paciente
    ADD CONSTRAINT uq_paciente_usuario UNIQUE (id_usuario);
COMMIT;
