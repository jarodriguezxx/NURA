\connect auth_db

-- Existing nutritionist accounts already have the professional role.
-- Complete missing profiles without reactivating profiles that were disabled.
BEGIN;
INSERT INTO public.especialistas(id_usuario)
SELECT id_usuario FROM public.usuario
WHERE lower(trim(tipo)) IN ('nutrióloga','nutriologo','nutricionista','nutriólogo','nutriologa')
ON CONFLICT (id_usuario) DO NOTHING;
COMMIT;
