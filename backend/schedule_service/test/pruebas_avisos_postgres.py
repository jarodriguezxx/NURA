"""Cola, preferencias, destinatarios y SMTP incierto, solo en PostgreSQL aislado."""
import asyncio
from datetime import datetime,timedelta,timezone
from unittest.mock import patch
from pathlib import Path
import psycopg
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import create_async_engine,async_sessionmaker
from sqlalchemy.pool import NullPool
from app import avisos


def verificar_avisos(test,client,config,headers):
    def db():return psycopg.connect(dbname='nura_schedule_test_isolated',**config)
    h=headers(8,'Paciente')
    test.assertEqual(client.get('/api/agenda/avisos').status_code,401)
    test.assertEqual(client.get('/api/agenda/avisos',headers=headers(7,'Nutrióloga')).status_code,403)
    test.assertTrue(client.get('/api/agenda/avisos',headers=h).json()['correo'])
    test.assertEqual(client.put('/api/agenda/avisos',headers=h,json={'correo':False,'id_usuario':7}).status_code,422)
    test.assertEqual(client.put('/api/agenda/avisos',headers=h,json={'correo':True,'zona_horaria':'No/Existe'}).status_code,422)
    test.assertEqual(client.put('/api/agenda/avisos',headers=h,json={'correo':False,'zona_horaria':'UTC'}).status_code,200)
    test.assertFalse(client.get('/api/agenda/avisos',headers=h).json()['correo'])
    with db() as c:
        test.assertEqual(c.execute('SELECT id_usuario FROM preferencia_avisos_cita').fetchall(),[(8,)])
        # Idempotente, sin generar avisos retroactivos.
        c.execute('DELETE FROM aviso_cita')
        migration=Path(__file__).resolve().parents[2]/'migrations/024_schedule_avisos.sql'
        c.execute(migration.read_text(encoding='utf-8'))
        test.assertEqual(c.execute('SELECT count(*) FROM aviso_cita').fetchone()[0],0)

    def nueva(day=1,patient=83):
        with db() as c:
            return c.execute("""INSERT INTO cita(id_paciente,id_especialista,fecha_inicio,fecha_fin,
              modalidad,estado,ubicacion,direccion) VALUES(%s,31,%s,%s,'presencial','confirmada','Prueba','Direccion sintetica') RETURNING id_cita""",
              (patient,datetime(2088,1,day,12,tzinfo=timezone.utc),datetime(2088,1,day,13,tzinfo=timezone.utc))).fetchone()[0]

    async def run_workers(scenario):
        engines=[create_async_engine(URL.create('postgresql+asyncpg',username=config['user'],password=config['password'],host=config['host'],port=config['port'],database=name),poolclass=NullPool) for name in ('nura_schedule_test_isolated','nura_auth_test_isolated','nura_patients_test_isolated')]
        sessions=[async_sessionmaker(e,expire_on_commit=False) for e in engines]
        try:
            with patch.object(avisos,'AsyncSessionLocal',sessions[0]),patch.object(avisos,'AuthSessionLocal',sessions[1]),patch.object(avisos,'PatientsSessionLocal',sessions[2]),patch.object(avisos,'configuracion',return_value=('nura@example.com','falso','https://nura.example.com')):
                return await scenario()
        finally:
            for e in engines:await e.dispose()

    sent=[]
    def collect(content,key):sent.append((content,key))
    async def once():return await avisos.procesar(limite=20)
    with patch.object(avisos,'enviar',side_effect=collect):
        a=nueva(1)
        with db() as c:test.assertEqual(c.execute('SELECT tipo FROM aviso_cita WHERE id_cita=%s',(a,)).fetchall(),[('confirmacion',)])
        asyncio.run(run_workers(once));test.assertEqual(sent,[]) # preferencia desactivada
        client.put('/api/agenda/avisos',headers=h,json={'correo':True,'zona_horaria':'UTC'})
        b=nueva(2)
        async def concurrent():return await asyncio.gather(avisos.procesar(limite=20),avisos.procesar(limite=20))
        asyncio.run(run_workers(concurrent))
        test.assertEqual(len(sent),1);test.assertEqual(sent[0][0]['to'],'ocho@example.test')
        test.assertIn('cita='+str(b),sent[0][0]['text']);test.assertNotIn('meet.google',sent[0][0]['text'])
        asyncio.run(run_workers(once));test.assertEqual(len(sent),1)
        # Cancelacion suprime una confirmacion todavia pendiente.
        c_id=nueva(3)
        with db() as c:c.execute("UPDATE cita SET estado='cancelada' WHERE id_cita=%s",(c_id,))
        asyncio.run(run_workers(once));test.assertEqual(len(sent),2)
        test.assertIn('cancelada',sent[-1][0]['subject'])
        # Cambio dentro de la misma cita.
        with db() as c:c.execute("UPDATE cita SET fecha_inicio=fecha_inicio+interval '30 minutes',fecha_fin=fecha_fin+interval '30 minutes' WHERE id_cita=%s",(b,))
        asyncio.run(run_workers(once));test.assertEqual(len(sent),3);test.assertIn('cambió',sent[-1][0]['subject'])
        # Sin vinculo no se adivina el destinatario con el mismo numero de usuario.
        nueva(4,patient=7);asyncio.run(run_workers(once));test.assertEqual(len(sent),3)
        # Resultado SMTP incierto queda en revision y no se reenvia.
        failure=nueva(5)
        with patch.object(avisos,'enviar',side_effect=OSError('incierto')):
            result=asyncio.run(run_workers(once));test.assertEqual(result['revision'],1)
        asyncio.run(run_workers(once));test.assertEqual(len(sent),3)
        with db() as c:test.assertEqual(c.execute('SELECT estado FROM aviso_cita WHERE id_cita=%s',(failure,)).fetchone()[0],'revision')
        # Recordatorio unico dentro de 24 h, separado de la confirmacion reciente.
        reminder=nueva(6)
        with db() as c:
            now=datetime.now(timezone.utc)
            c.execute('UPDATE cita SET fecha_inicio=%s,fecha_fin=%s WHERE id_cita=%s',(now+timedelta(hours=4),now+timedelta(hours=5),reminder))
        with db() as c:c.execute("UPDATE aviso_cita SET estado='enviado',creada_en=now()-interval '2 hours' WHERE id_cita=%s",(reminder,))
        before=len(sent);asyncio.run(run_workers(once));test.assertEqual(len(sent),before+1)
        test.assertIn('Recordatorio',sent[-1][0]['subject']);asyncio.run(run_workers(once));test.assertEqual(len(sent),before+1)
        # Una reagenda aceptada genera un cambio, sin correo de cancelacion del original.
        original=nueva(7)
        with db() as c:
            propuesta=c.execute("""INSERT INTO cita(id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,ubicacion,direccion,solicitud_vence)
              VALUES(83,31,'2088-02-01T12:00Z','2088-02-01T13:00Z','presencial','pendiente','Prueba','Direccion',now()+interval '1 hour') RETURNING id_cita""").fetchone()[0]
            c.execute("INSERT INTO reagenda_cita(id_cita_original,id_cita_propuesta,solicitante,estado,creada_en) VALUES(%s,%s,'paciente','pendiente',now())",(original,propuesta))
            c.execute("UPDATE cita SET estado='cancelada' WHERE id_cita=%s",(original,))
            c.execute("UPDATE cita SET estado='confirmada',solicitud_vence=NULL WHERE id_cita=%s",(propuesta,))
            c.execute("UPDATE reagenda_cita SET estado='aceptada' WHERE id_cita_propuesta=%s",(propuesta,))
        with db() as c:
            test.assertEqual(c.execute("SELECT tipo FROM aviso_cita WHERE id_cita=%s",(propuesta,)).fetchall(),[('cambio',)])
            test.assertEqual(c.execute("SELECT count(*) FROM aviso_cita WHERE id_cita=%s AND tipo='cancelacion'",(original,)).fetchone()[0],0)
        before=len(sent);asyncio.run(run_workers(once));test.assertEqual(len(sent),before+1)
        test.assertIn('cambió',sent[-1][0]['subject'])

        # Rechazar una alternativa nunca envia "Tu cita fue cancelada".
        original_rechazo=nueva(8)
        asyncio.run(run_workers(once))
        before=len(sent)
        with db() as c:
            propuesta_rechazo=c.execute("""INSERT INTO cita(id_paciente,id_especialista,fecha_inicio,fecha_fin,modalidad,estado,ubicacion,direccion,solicitud_vence)
              VALUES(83,31,'2088-02-02T12:00Z','2088-02-02T13:00Z','presencial','pendiente','Prueba','Direccion',now()+interval '1 hour') RETURNING id_cita""").fetchone()[0]
            c.execute("INSERT INTO reagenda_cita(id_cita_original,id_cita_propuesta,solicitante,estado,creada_en) VALUES(%s,%s,'especialista','pendiente',now())",(original_rechazo,propuesta_rechazo))
            c.execute("UPDATE cita SET estado='cancelada',solicitud_vence=NULL WHERE id_cita=%s",(propuesta_rechazo,))
            c.execute("UPDATE reagenda_cita SET estado='rechazada' WHERE id_cita_propuesta=%s",(propuesta_rechazo,))
        asyncio.run(run_workers(once))
        test.assertEqual(len(sent),before)
        with db() as c:
            test.assertEqual(c.execute('SELECT estado FROM cita WHERE id_cita=%s',(original_rechazo,)).fetchone()[0],'confirmada')
            test.assertEqual(c.execute("SELECT estado FROM aviso_cita WHERE id_cita=%s AND tipo='cancelacion'",(propuesta_rechazo,)).fetchone()[0],'omitido')

    from test.pruebas_avisos_pago_postgres import verificar_aceptacion_pago
    verificar_aceptacion_pago(test,client,config,headers,run_workers,once,concurrent)
