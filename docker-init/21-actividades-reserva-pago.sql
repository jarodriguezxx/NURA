\connect auth_db

-- Las reservas vigentes cuentan para el cupo sin confirmar la inscripción.
BEGIN;
ALTER TABLE public.taller_inscripcion
    ADD COLUMN IF NOT EXISTS reserva_pago_hasta timestamptz,
    ADD COLUMN IF NOT EXISTS precio_reservado_centavos integer
        CHECK (precio_reservado_centavos BETWEEN 1 AND 99999999);
COMMIT;
