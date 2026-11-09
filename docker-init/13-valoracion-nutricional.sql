\connect patients_db
-- Apply in patients_db.
BEGIN;
ALTER TABLE public.expediente
    ADD COLUMN IF NOT EXISTS objetivo text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS alergias text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS habitos text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.expediente_medicion (
    id_medicion bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_expediente integer NOT NULL REFERENCES public.expediente(id_expediente),
    fecha date NOT NULL,
    peso numeric(5,2) CHECK (peso > 0),
    estatura numeric(5,2) CHECK (estatura > 0),
    cintura numeric(5,2) CHECK (cintura > 0),
    cadera numeric(5,2) CHECK (cadera > 0),
    ombligo numeric(5,2) CHECK (ombligo > 0),
    brazo numeric(5,2) CHECK (brazo > 0),
    pecho numeric(5,2) CHECK (pecho > 0),
    grasa_corporal numeric(5,2) CHECK (grasa_corporal BETWEEN 0 AND 100),
    grasa_visceral numeric(5,2) CHECK (grasa_visceral >= 0),
    edad_metabolica smallint CHECK (edad_metabolica BETWEEN 1 AND 150),
    CHECK (num_nonnulls(peso, estatura, cintura, cadera, ombligo, brazo, pecho,
                         grasa_corporal, grasa_visceral, edad_metabolica) > 0)
);
CREATE INDEX IF NOT EXISTS expediente_medicion_fecha
    ON public.expediente_medicion(id_expediente, fecha DESC, id_medicion DESC);
COMMIT;
