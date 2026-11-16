-- Copy legacy applications into the shared course enrollment table. Apply after 011_talleres_solicitudes.sql.
DO $$
BEGIN
    IF to_regclass('public.taller_solicitud') IS NULL THEN
        RETURN;
    END IF;
    INSERT INTO public.taller_inscripcion (id_taller, id_paciente, estado, inscrita_en)
    SELECT id_taller, id_paciente,
           CASE WHEN estado = 'rechazada' THEN 'Rechazada' ELSE 'Pendiente' END,
           creada_en
    FROM public.taller_solicitud
    ON CONFLICT (id_taller, id_paciente) DO NOTHING;
END
$$;
