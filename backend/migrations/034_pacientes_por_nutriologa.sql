-- Apply to the selected auth database after backup. No automatic backfill.
BEGIN;
CREATE TABLE IF NOT EXISTS public.paciente_nutriologa (
    id_paciente_usuario integer PRIMARY KEY REFERENCES public.usuario(id_usuario) ON DELETE CASCADE,
    id_nutriologa_usuario integer NOT NULL REFERENCES public.especialistas(id_usuario),
    asignada_por integer NOT NULL REFERENCES public.admins(id_admin),
    asignada_en timestamptz NOT NULL DEFAULT now(),
    CHECK (id_paciente_usuario <> id_nutriologa_usuario)
);
CREATE INDEX IF NOT EXISTS paciente_nutriologa_responsable ON public.paciente_nutriologa(id_nutriologa_usuario);
COMMIT;
