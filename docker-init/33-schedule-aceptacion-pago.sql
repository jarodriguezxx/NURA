\connect schedule_db
BEGIN;
-- Amplía la cola existente sin modificar citas ni generar avisos retroactivos.
ALTER TABLE public.aviso_cita DROP CONSTRAINT IF EXISTS aviso_cita_tipo_check;
ALTER TABLE public.aviso_cita ADD CONSTRAINT aviso_cita_tipo_check
 CHECK(tipo IN ('confirmacion','cancelacion','cambio','recordatorio','aceptacion_pago'));
CREATE OR REPLACE FUNCTION public.encolar_aviso_cita() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE clase text;
BEGIN
 IF TG_OP='UPDATE' AND OLD.estado='pendiente' AND NEW.estado='pendiente_pago'
    AND NEW.estado_pago='pendiente' AND NEW.precio_centavos>0
    AND NEW.pago_vence>statement_timestamp() THEN
  clase:='aceptacion_pago';
 ELSIF NEW.estado='confirmada' THEN
  IF TG_OP='INSERT' OR OLD.estado IS DISTINCT FROM 'confirmada' OR OLD.fecha_inicio IS DISTINCT FROM NEW.fecha_inicio THEN
   IF EXISTS(SELECT 1 FROM public.reagenda_cita WHERE id_cita_propuesta=NEW.id_cita AND estado='aceptada')
       OR (TG_OP='UPDATE' AND OLD.estado='confirmada') THEN clase:='cambio';
   ELSE clase:='confirmacion'; END IF;
  END IF;
 ELSIF TG_OP='UPDATE' AND NEW.estado='cancelada' AND OLD.estado IS DISTINCT FROM 'cancelada' THEN
  IF NOT EXISTS(SELECT 1 FROM public.reagenda_cita WHERE id_cita_original=NEW.id_cita AND estado='aceptada') THEN clase:='cancelacion'; END IF;
 END IF;
 IF clase IS NOT NULL AND NEW.fecha_inicio>statement_timestamp() THEN
  INSERT INTO public.aviso_cita(id_cita,tipo,inicio) VALUES(NEW.id_cita,clase,NEW.fecha_inicio) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
COMMIT;
