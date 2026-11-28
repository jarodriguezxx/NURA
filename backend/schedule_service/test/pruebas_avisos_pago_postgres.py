"""Aceptación HTTP de cita de pago y avisos; SMTP simulado y PostgreSQL desechable."""
import asyncio
from datetime import datetime,timezone
from pathlib import Path
from unittest.mock import patch
import psycopg
from app import avisos


def verificar_aceptacion_pago(test,client,config,headers,run_workers,once,concurrent):
    def db():return psycopg.connect(dbname='nura_schedule_test_isolated',**config)
    migration=Path(__file__).resolve().parents[2]/'migrations/030_schedule_aceptacion_pago.sql'
    with db() as c:
        before=c.execute('SELECT count(*) FROM aviso_cita').fetchone()[0]
        c.execute(migration.read_text(encoding='utf-8'))
        test.assertEqual(c.execute('SELECT count(*) FROM aviso_cita').fetchone()[0],before)
    h=headers(8,'Paciente');sent=[];created=[]
    def collect(content,key):sent.append((content,key))
    def nueva(day,modalidad='presencial'):
        with db() as c:
            result=c.execute("""INSERT INTO cita(id_paciente,id_especialista,fecha_inicio,fecha_fin,
              modalidad,estado,ubicacion,direccion,solicitud_vence,precio_centavos)
              VALUES(83,31,%s,%s,%s,'pendiente','Prueba','Direccion',now()+interval '100 years',15050)
              RETURNING id_cita""",(datetime(2089,1,day,12,tzinfo=timezone.utc),datetime(2089,1,day,13,tzinfo=timezone.utc),modalidad)).fetchone()[0]
            created.append(result)
            return result
    def aceptar(cita):
        response=client.post(f'/api/agenda/citas/{cita}/aceptar',headers=headers(7,'Nutrióloga'))
        test.assertEqual(response.status_code,200,response.text)
        test.assertEqual(response.json()['estado'],'pendiente_pago')
        with db() as c:test.assertEqual(c.execute('SELECT tipo FROM aviso_cita WHERE id_cita=%s',(cita,)).fetchall(),[('aceptacion_pago',)])
    with patch.object(avisos,'enviar',side_effect=collect):
        for day,modalidad in [(1,'presencial'),(2,'virtual')]:
            cita=nueva(day,modalidad)
            with db() as c:test.assertEqual(c.execute('SELECT count(*) FROM aviso_cita WHERE id_cita=%s',(cita,)).fetchone()[0],0)
            aceptar(cita);before=len(sent);asyncio.run(run_workers(concurrent))
            test.assertEqual(len(sent),before+1)
            correo=sent[-1][0]
            test.assertIn('aceptada',correo['subject']);test.assertIn('$150.50 MXN',correo['text'])
            test.assertIn('aún no está confirmada',correo['text']);test.assertIn('Ver pago',correo['html'])
            test.assertIn('cita='+str(cita),correo['text']);test.assertNotIn('meet.google',str(correo))
            asyncio.run(run_workers(once));test.assertEqual(len(sent),before+1)
            test.assertEqual(client.post(f'/api/agenda/citas/{cita}/aceptar',headers=headers(7,'Nutrióloga')).status_code,409)
            with db() as c:test.assertEqual(c.execute("SELECT count(*) FROM aviso_cita WHERE id_cita=%s AND tipo='aceptacion_pago'",(cita,)).fetchone()[0],1)
        for day,change in [(3,"estado='confirmada',estado_pago='confirmado',pago_vence=NULL"),
                           (4,"estado='cancelada',estado_pago='cancelado',pago_vence=NULL"),
                           (5,"pago_vence=now()-interval '1 minute'"),
                           (6,"estado_pago='revision'"),(7,"estado_pago='reemplazo'")]:
            cita=nueva(day);aceptar(cita)
            with db() as c:c.execute('UPDATE cita SET '+change+' WHERE id_cita=%s',(cita,))
            before=len(sent);asyncio.run(run_workers(once))
            test.assertFalse(any('aceptada' in content['subject'] for content,_key in sent[before:]))
            with db() as c:test.assertEqual(c.execute("SELECT estado FROM aviso_cita WHERE id_cita=%s AND tipo='aceptacion_pago'",(cita,)).fetchone()[0],'omitido')
        client.put('/api/agenda/avisos',headers=h,json={'correo':False,'zona_horaria':'UTC'})
        cita=nueva(8);aceptar(cita);before=len(sent);asyncio.run(run_workers(once));test.assertEqual(len(sent),before)
        client.put('/api/agenda/avisos',headers=h,json={'correo':True,'zona_horaria':'UTC'})
        cita=nueva(9)
        with db() as c:
            c.execute("UPDATE cita SET estado='pendiente_pago',estado_pago='pendiente',pago_vence=now()+interval '1 day',solicitud_vence=NULL WHERE id_cita=%s",(cita,))
            c.rollback()
        with db() as c:test.assertEqual(c.execute('SELECT count(*) FROM aviso_cita WHERE id_cita=%s',(cita,)).fetchone()[0],0)
        with db() as c:
            before=c.execute('SELECT count(*) FROM aviso_cita').fetchone()[0];c.execute(migration.read_text(encoding='utf-8'))
            test.assertEqual(c.execute('SELECT count(*) FROM aviso_cita').fetchone()[0],before)

    # No desplazar otras pruebas que verifican el límite de 100 citas.
    with db() as c:c.execute("DELETE FROM cita WHERE id_cita=ANY(%s)",(created,))
