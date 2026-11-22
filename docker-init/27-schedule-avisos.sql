\connect schedule_db
BEGIN;
CREATE TABLE IF NOT EXISTS public.preferencia_avisos_cita (
 id_usuario integer PRIMARY KEY CHECK(id_usuario>0), correo boolean NOT NULL DEFAULT true,
 zona_horaria varchar(80) NOT NULL DEFAULT 'America/Mazatlan', actualizada_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.aviso_cita (
 id_aviso bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_cita integer NOT NULL REFERENCES public.cita(id_cita) ON DELETE CASCADE,
 tipo text NOT NULL CHECK(tipo IN ('confirmacion','cancelacion','cambio','recordatorio')),
 inicio timestamptz NOT NULL,
 estado text NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente','enviado','omitido','revision')),
 creada_en timestamptz NOT NULL DEFAULT statement_timestamp(), enviada_en timestamptz,
 UNIQUE(id_cita,tipo,inicio)
);
CREATE INDEX IF NOT EXISTS aviso_cita_pendiente ON public.aviso_cita(id_aviso) WHERE estado='pendiente';
CREATE OR REPLACE FUNCTION public.encolar_aviso_cita() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE clase text;
BEGIN
 IF NEW.estado='confirmada' THEN
  IF TG_OP='INSERT' OR OLD.estado IS DISTINCT FROM 'confirmada' OR OLD.fecha_inicio IS DISTINCT FROM NEW.fecha_inicio THEN
   IF EXISTS(SELECT 1 FROM public.reagenda_cita WHERE id_cita_propuesta=NEW.id_cita AND estado='aceptada')
       OR (TG_OP='UPDATE' AND OLD.estado='confirmada') THEN clase:='cambio';
   ELSE clase:='confirmacion'; END IF;
  END IF;
 ELSIF TG_OP='UPDATE' AND NEW.estado='cancelada' AND OLD.estado IS DISTINCT FROM 'cancelada' THEN
  -- Una reagenda aceptada se comunica una sola vez desde la cita nueva.
  IF NOT EXISTS(SELECT 1 FROM public.reagenda_cita WHERE id_cita_original=NEW.id_cita AND estado='aceptada') THEN clase:='cancelacion'; END IF;
 END IF;
 IF clase IS NOT NULL AND NEW.fecha_inicio > statement_timestamp() THEN
  INSERT INTO public.aviso_cita(id_cita,tipo,inicio) VALUES(NEW.id_cita,clase,NEW.fecha_inicio) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS cita_encolar_aviso ON public.cita;
CREATE CONSTRAINT TRIGGER cita_encolar_aviso AFTER INSERT OR UPDATE ON public.cita
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.encolar_aviso_cita();
COMMIT;
