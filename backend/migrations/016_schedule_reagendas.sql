-- Aplicar una vez en schedule_db tras revisar y respaldar el destino.
-- No modifica citas existentes ni crea solicitudes automáticamente.
BEGIN;
CREATE TABLE public.reagenda_cita (
    id_reagenda bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_cita_original integer NOT NULL REFERENCES public.cita(id_cita),
    id_cita_propuesta integer NOT NULL UNIQUE REFERENCES public.cita(id_cita),
    solicitante varchar(12) NOT NULL CHECK (solicitante IN ('paciente', 'especialista')),
    estado varchar(12) NOT NULL DEFAULT 'pendiente'
        CHECK (estado IN ('pendiente', 'aceptada', 'rechazada', 'vencida', 'cancelada')),
    creada_en timestamptz NOT NULL,
    CHECK (id_cita_original <> id_cita_propuesta)
);
CREATE UNIQUE INDEX uq_reagenda_pendiente ON public.reagenda_cita (id_cita_original)
    WHERE estado = 'pendiente';
COMMIT;
