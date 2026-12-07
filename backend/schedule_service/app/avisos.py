"""Avisos persistentes para la paciente. Sin datos clinicos ni Meet en correo."""
import asyncio
from email.message import EmailMessage
from email.utils import formataddr, formatdate
from html import escape
import os
import smtplib
import ssl
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from app.database import AsyncSessionLocal, AuthSessionLocal, PatientsSessionLocal, get_db
from app.security import Patient, patient_identity
from app.zonas import validar_zona_iana

router = APIRouter(prefix='/api/agenda/avisos', tags=['Avisos'])

class Preferencia(BaseModel):
    model_config = ConfigDict(extra='forbid')
    correo: bool
    zona_horaria: str = Field(default='America/Mazatlan', max_length=80)

@router.get('')
async def preferencias(identity: Patient = Depends(patient_identity), db=Depends(get_db)):
    row=(await db.execute(text('SELECT correo,zona_horaria FROM public.preferencia_avisos_cita WHERE id_usuario=:id'),{'id':identity.user_id})).mappings().one_or_none()
    return dict(row) if row else {'correo':True,'zona_horaria':'America/Mazatlan'}

@router.put('')
async def guardar_preferencias(datos: Preferencia, identity: Patient = Depends(patient_identity), db=Depends(get_db)):
    try:
        validar_zona_iana(datos.zona_horaria)
    except ValueError:
        raise HTTPException(422, 'Selecciona una zona horaria válida.') from None
    await db.execute(text('INSERT INTO public.preferencia_avisos_cita(id_usuario,correo,zona_horaria) VALUES(:id,:correo,:zona) ON CONFLICT(id_usuario) DO UPDATE SET correo=EXCLUDED.correo,zona_horaria=EXCLUDED.zona_horaria,actualizada_en=now()'),{'id':identity.user_id,'correo':datos.correo,'zona':datos.zona_horaria})
    await db.commit()
    return datos.model_dump()


def configuracion():
    user=os.getenv('GMAIL_USER','').strip()
    password=''.join(os.getenv('GMAIL_APP_PASSWORD','').split())
    site=os.getenv('NURA_RECORDATORIOS_URL','').strip().rstrip('/')
    url=urlsplit(site)
    if (not user or '@' not in user or '\r' in user or '\n' in user or not password or not url.hostname
        or url.username or url.password or url.path or url.query or url.fragment
        or not (url.scheme=='https' or (url.scheme=='http' and url.hostname in ('localhost','127.0.0.1')))):
        raise ValueError('Revisa la configuracion privada de correo.')
    return user,password,site


def mensaje(row, correo, zona, sitio):
    local=row['fecha_inicio'].astimezone(ZoneInfo(zona))
    if row['tipo']=='aceptacion_pago':
        cents=int(row['precio_centavos'])
        importe=f'${cents//100:,}.{cents%100:02d} MXN'
        zona_txt = 'UTC Pacífico (Mazatlán)' if zona == 'America/Mazatlan' else zona
        fecha=local.strftime('%d/%m/%Y a las %H:%M')+' ('+zona_txt+')'
        limite=row['pago_vence'].astimezone(ZoneInfo(zona)).strftime('%d/%m/%Y a las %H:%M')+' ('+zona_txt+')'
        modalidad='En línea' if row['modalidad']=='virtual' else 'Presencial'
        enlace=sitio+'/mi-espacio?cita='+str(row['id_cita'])
        title='Tu cita fue aceptada: completa el pago'
        info='La especialista aceptó tu solicitud. La cita aún no está confirmada. Envía tu comprobante antes del plazo indicado para continuar.'
        acceso=('El enlace de Meet estará disponible después de confirmar el pago y preparar la reunión.'
                if row['modalidad']=='virtual' else 'Consulta los datos de transferencia y la sede dentro de Flor de higo.')
        text=f'{info}\nCita: {fecha}\nModalidad: {modalidad}\nImporte: {importe}\nLímite para enviar el comprobante: {limite}\n{acceso}\nVer pago: {enlace}'
        html=('<div lang="es" style="font:16px sans-serif;max-width:560px;line-height:1.6">'
              '<h1 style="font-size:24px">'+escape(title)+'</h1><p>'+escape(info)+'</p>'
              '<p>Cita: '+escape(fecha)+'<br>Modalidad: '+escape(modalidad)+'<br>Importe: '+escape(importe)+
              '<br>Límite para enviar el comprobante: '+escape(limite)+'</p><p>'+escape(acceso)+'</p>'
              '<p><a style="display:inline-block;background:#581e4b;color:#fff;padding:14px 20px;border-radius:8px" href="'+escape(enlace,quote=True)+'">Ver pago</a></p></div>')
        return {'to':correo,'subject':title+' · Flor de higo','text':text,'html':html}
    labels={'confirmacion':('Tu cita está confirmada','Tu cita ha sido confirmada.'),
        'cancelacion':('Tu cita fue cancelada','Tu cita fue cancelada. Consulta los detalles en NURA.'),
        'cambio':('Tu cita cambió de horario','El cambio de tu cita fue confirmado. Este es el nuevo horario.'),
        'recordatorio':('Recordatorio de tu próxima cita','Te recordamos tu próxima cita confirmada.')}
    title,info=labels[row['tipo']]
    zona_txt = 'UTC Pacífico (Mazatlán)' if zona == 'America/Mazatlan' else zona
    fecha=local.strftime('%d/%m/%Y a las %H:%M')+' ('+zona_txt+')'
    modalidad='En línea' if row['modalidad']=='virtual' else 'Presencial'
    enlace=sitio+'/mi-espacio?cita='+str(row['id_cita'])
    return {'to':correo, 'subject':title+' · NURA',
        'text':info+'\n'+fecha+'\nModalidad: '+modalidad+'\nVer en NURA: '+enlace,
        'html':'<div lang="es" style="font:16px sans-serif;max-width:560px"><h1 style="font-size:24px">'+escape(title)+'</h1><p>'+escape(info)+'</p><p>'+escape(fecha)+'</p><p>Modalidad: '+modalidad+'</p><p><a style="display:inline-block;background:#581e4b;color:#fff;padding:14px 20px;border-radius:8px" href="'+escape(enlace,quote=True)+'">Ver en NURA</a></p></div>'}


def enviar(contenido, identificador):
    user,password,_site=configuracion()
    msg=EmailMessage();msg['From']=formataddr(('Flor de higo',user));msg['To']=contenido['to']
    msg['Subject']=contenido['subject'];msg['Date']=formatdate(localtime=False,usegmt=True)
    msg['Message-ID']='<nura-cita-'+str(identificador)+'@gmail.com>'
    msg.set_content(contenido['text']);msg.add_alternative(contenido['html'],subtype='html')
    with smtplib.SMTP('smtp.gmail.com',587,timeout=15) as smtp:
        smtp.ehlo();smtp.starttls(context=ssl.create_default_context());smtp.ehlo()
        smtp.login(user,password);smtp.send_message(msg)


async def destinatario(patient_id):
    async with PatientsSessionLocal() as db:
        rows=(await db.execute(text('SELECT id_usuario FROM public.paciente WHERE id_paciente=:id'),{'id':patient_id})).scalars().all()
    if len(rows)!=1:
        return None
    async with AuthSessionLocal() as db:
        rows=(await db.execute(text("SELECT id_usuario,correo FROM public.usuario WHERE id_usuario=:id AND lower(tipo)='paciente'"),{'id':rows[0]})).mappings().all()
    if len(rows)!=1:
        return None
    return dict(rows[0])


def vigente(row):
    if row['tipo']=='aceptacion_pago':
        return (row['estado_cita']=='pendiente_pago' and row.get('estado_pago')=='pendiente'
                and row.get('pago_vigente',False) and (row.get('precio_centavos') or 0)>0
                and row['inicio']==row['fecha_inicio'] and not row.get('propuesta_descartada',False)
                and not row.get('reagendada',False))
    if row['tipo']=='cancelacion':
        return row['estado_cita']=='cancelada' and not row['reagendada'] and not row.get('propuesta_descartada', False)
    return row['estado_cita']=='confirmada' and row['inicio']==row['fecha_inicio']


async def procesar(*, limite=8):
    # Validar antes de reclamar: una configuracion ausente no consume avisos.
    _user,_password,site=configuracion()
    totals={'enviados':0,'omitidos':0,'revision':0}
    async with AsyncSessionLocal() as db:
        await db.execute(text("""INSERT INTO public.aviso_cita(id_cita,tipo,inicio)
            SELECT id_cita,'recordatorio',fecha_inicio FROM public.cita
            WHERE estado='confirmada' AND fecha_inicio>statement_timestamp()
            AND fecha_inicio<=statement_timestamp()+interval '24 hours'
            AND NOT EXISTS(SELECT 1 FROM public.aviso_cita a WHERE a.id_cita=cita.id_cita
              AND a.tipo IN ('confirmacion','cambio') AND a.creada_en>statement_timestamp()-interval '1 hour')
            ON CONFLICT DO NOTHING"""))
        await db.commit()
    for _ in range(limite):
        async with AsyncSessionLocal() as db:
            row=(await db.execute(text("""SELECT a.id_aviso,a.id_cita,a.tipo,a.inicio,
                c.id_paciente,c.estado AS estado_cita,c.fecha_inicio,c.modalidad,
                c.estado_pago,c.precio_centavos,c.pago_vence,
                c.pago_vence>statement_timestamp() AS pago_vigente,
                c.fecha_inicio>statement_timestamp() AS futura,
                EXISTS(SELECT 1 FROM public.reagenda_cita r WHERE r.id_cita_original=c.id_cita AND r.estado='aceptada') AS reagendada,
                EXISTS(SELECT 1 FROM public.reagenda_cita r WHERE r.id_cita_propuesta=c.id_cita AND r.estado<>'aceptada') AS propuesta_descartada
                FROM public.aviso_cita a JOIN public.cita c USING(id_cita)
                WHERE a.estado='pendiente' ORDER BY a.id_aviso FOR UPDATE OF a SKIP LOCKED LIMIT 1"""))).mappings().one_or_none()
            if row is None:
                break
            target=await destinatario(row['id_paciente']) if vigente(row) and row['futura'] else None
            pref=None
            if target:
                pref=(await db.execute(text('SELECT correo,zona_horaria FROM public.preferencia_avisos_cita WHERE id_usuario=:id'),{'id':target['id_usuario']})).mappings().one_or_none()
            skip=not target or (pref is not None and not pref['correo'])
            await db.execute(text('UPDATE public.aviso_cita SET estado=:estado WHERE id_aviso=:id'),{'estado':'omitido' if skip else 'revision','id':row['id_aviso']})
            await db.commit()  # Antes de SMTP: otro worker no puede enviar el mismo aviso.
            if skip:
                totals['omitidos']+=1
                continue
            contenido=mensaje(row,target['correo'],pref['zona_horaria'] if pref else 'America/Mazatlan',site)
        try:
            await asyncio.to_thread(enviar,contenido,row['id_aviso'])
        except Exception:
            # Un resultado SMTP incierto nunca se reintenta automaticamente.
            totals['revision']+=1
            continue
        async with AsyncSessionLocal() as db:
            await db.execute(text("UPDATE public.aviso_cita SET estado='enviado',enviada_en=statement_timestamp() WHERE id_aviso=:id AND estado='revision'"),{'id':row['id_aviso']})
            await db.commit()
        totals['enviados']+=1
    async with AsyncSessionLocal() as db:
        totals['revision_pendientes']=(await db.execute(text("SELECT count(*) FROM public.aviso_cita WHERE estado='revision'"))).scalar_one()
    return totals
