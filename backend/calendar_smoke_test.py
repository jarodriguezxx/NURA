"""Calendar HTTP and PostgreSQL tests. Disposable databases and synthetic identities only."""
import os
import secrets
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit
from unittest.mock import patch
import jwt
import psycopg
from psycopg import sql
from dotenv import load_dotenv
from fastapi.testclient import TestClient


class CalendarTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        base=Path(__file__).resolve().parent
        load_dotenv(base/'.env')
        cls.config=dict(host=os.getenv('DB_HOST','127.0.0.1'),port=os.getenv('DB_PORT','5433'),user=os.getenv('DB_USER','admin'),password=os.environ['DB_PASSWORD'])
        cls.names=['nura_calendar_test_'+secrets.token_hex(5)+suffix for suffix in ['_auth','_patients','_agenda']]
        cls.created=[]
        cls.addClassCleanup(cls.cleanup)
        with psycopg.connect(**cls.config,dbname='postgres',autocommit=True) as conn:
            for name in cls.names:
                conn.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(name)));cls.created.append(name)
        with psycopg.connect(**cls.config,dbname=cls.names[0]) as conn:
            conn.execute("CREATE TABLE usuario(id_usuario integer PRIMARY KEY,tipo text)")
            conn.execute("INSERT INTO usuario VALUES(1,'Paciente'),(2,'Paciente'),(3,'Paciente'),(4,'Paciente'),(9,'Nutriologa')")
            conn.execute((base/'migrations/026_calendario_personal.sql').read_text(encoding='utf-8'))
        with psycopg.connect(**cls.config,dbname=cls.names[1]) as conn:
            conn.execute('CREATE TABLE paciente(id_paciente integer PRIMARY KEY,id_usuario integer)')
            conn.execute('INSERT INTO paciente VALUES(42,1),(1,2),(80,4),(81,4)')
        with psycopg.connect(**cls.config,dbname=cls.names[2]) as conn:
            conn.execute("""CREATE TABLE cita(id_cita integer PRIMARY KEY,id_paciente integer,fecha_inicio timestamptz,fecha_fin timestamptz,fecha_creacion timestamptz DEFAULT now(),estado text,modalidad text);
                CREATE TABLE aviso_cita(id_aviso integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,id_cita integer,tipo text,creada_en timestamptz DEFAULT now());
                CREATE TABLE reagenda_cita(id_cita_propuesta integer,estado text)""")
            for ident,patient,state in [(1,42,'confirmada'),(2,1,'confirmada'),(3,42,'pendiente'),(4,42,'cancelada'),(5,42,'cancelada'),(6,42,'confirmada'),(7,42,'preparando'),(8,42,'confirmada')]:
                conn.execute("INSERT INTO cita(id_cita,id_paciente,fecha_inicio,fecha_fin,estado,modalidad) VALUES(%s,%s,now()+interval '1 day',now()+interval '1 day 1 hour',%s,'virtual')",(ident,patient,state))
            conn.execute("UPDATE cita SET fecha_inicio=now()-interval '60 days',fecha_fin=now()-interval '59 days' WHERE id_cita=6")
            conn.execute("INSERT INTO aviso_cita(id_cita,tipo) VALUES(1,'confirmacion'),(2,'confirmacion'),(4,'confirmacion'),(4,'cancelacion')")
            conn.execute("INSERT INTO reagenda_cita VALUES(5,'rechazada'),(8,'rechazada')")
        cls.secret=secrets.token_urlsafe(48)
        cls.env=patch.dict(os.environ,DB_NAME=cls.names[0],PATIENTS_DB_NAME=cls.names[1],SCHEDULE_DB_NAME=cls.names[2],AUTH_MODE='postgres',JWT_SECRET=cls.secret,NURA_CALENDARIO_API_URL='https://nura.example/backend',NURA_RECORDATORIOS_URL='https://nura.example')
        cls.env.start();cls.addClassCleanup(cls.env.stop)
        from app.main import app
        from app.modules.calendario import routes
        cls.routes=routes
        cls.client=TestClient(app);cls.addClassCleanup(cls.client.close)

    @classmethod
    def cleanup(cls):
        with psycopg.connect(**cls.config,dbname='postgres',autocommit=True) as conn:
            for name in cls.created:
                assert name.startswith('nura_calendar_test_')
                conn.execute(sql.SQL('DROP DATABASE IF EXISTS {} WITH (FORCE)').format(sql.Identifier(name)))

    def auth(self,user=1):
        token=jwt.encode({'sub':str(user),'exp':datetime.now(timezone.utc)+timedelta(hours=1)},self.secret,algorithm='HS256')
        return {'Authorization':'Bearer '+token}

    def active(self,user=1):
        r=self.client.post('/perfil/calendario',headers=self.auth(user));self.assertEqual(r.status_code,200,r.text)
        return r.json()['url']

    def read(self,url):
        return self.client.get(urlsplit(url).path.removeprefix('/backend'))

    def test_permissions_and_status(self):
        self.assertEqual(self.client.get('/perfil/calendario').status_code,401)
        self.assertEqual(self.client.post('/perfil/calendario',headers=self.auth(9)).status_code,403)
        self.assertEqual(self.client.delete('/perfil/calendario',headers=self.auth(9)).status_code,403)
        self.assertEqual(self.client.get('/perfil/calendario',headers=self.auth(999)).status_code,401)

    def test_activation_idempotence_and_private_headers(self):
        url=self.active()
        self.assertEqual(url,self.active())
        response=self.client.get('/perfil/calendario',headers=self.auth())
        self.assertEqual(response.json()['url'],url)
        self.assertIn('no-store',response.headers['cache-control'])
        self.assertEqual(response.headers['referrer-policy'],'no-referrer')
        self.assertIn('noindex',response.headers['x-robots-tag'])
        self.assertNotIn(self.auth()['Authorization'],url)

    def test_identity_scope_and_calendar_format(self):
        a=self.read(self.active());b=self.read(self.active(2))
        self.assertEqual(a.status_code,200,a.text)
        self.assertIn('text/calendar',a.headers['content-type'])
        self.assertTrue(a.content.startswith(b'BEGIN:VCALENDAR\r\n'))
        self.assertEqual(a.text.count('BEGIN:VEVENT'),2)
        self.assertEqual(b.text.count('BEGIN:VEVENT'),1)
        self.assertIn('STATUS:CANCELLED',a.text)
        self.assertNotIn('STATUS:CANCELLED',b.text)
        self.assertIn('?cita=1',a.text);self.assertIn('?cita=4',a.text)
        for ident in [2,3,5,6,7,8]:self.assertNotIn('?cita='+str(ident)+'\r',a.text)
        self.assertNotIn('?cita=1\r',b.text)
        for secret in ['Paciente','@example','Meet','precio','diagnostico','id_usuario']:
            self.assertNotIn(secret,a.text)
        self.assertRegex(a.text,r'DTSTART:\d{8}T\d{6}Z')
        self.assertEqual(a.text,b''.join([a.content]).decode())

    def test_revocation_and_new_link(self):
        url=self.active(2)
        self.assertEqual(self.client.delete('/perfil/calendario',headers=self.auth(2)).json(),{'activo':False,'url':None})
        self.assertEqual(self.read(url).status_code,404)
        new=self.active(2)
        self.assertNotEqual(url,new)
        self.assertEqual(self.read(url).status_code,404)
        self.assertEqual(self.read(new).status_code,200)

    def test_forged_tokens_do_not_query_database(self):
        with patch.object(self.routes,'connection',side_effect=AssertionError('Unexpected DB read')):
            for token in ['bad','1'*32+'.'+'0'*64,'a'*200]:
                self.assertEqual(self.client.get('/calendario/suscripcion/'+token+'.ics').status_code,404)

    def test_missing_or_ambiguous_patient_mapping(self):
        self.assertEqual(self.read(self.active(3)).text.count('BEGIN:VEVENT'),0)
        self.assertEqual(self.read(self.active(4)).status_code,503)

    def test_uid_stable(self):
        url=self.active()
        def uids():return [x for x in self.read(url).text.split('\r\n') if x.startswith('UID:')]
        self.assertEqual(uids(),uids())
        self.assertEqual(uids(),[x for x in self.read(self.active()).text.split('\r\n') if x.startswith('UID:')])

    def test_utf8_fold_and_escape(self):
        line='SUMMARY:'+('\u00e1\u00f1o '*100)
        folded=self.routes.fold(line)
        self.assertEqual(folded.replace('\r\n ',''),line)
        self.assertTrue(all(len(part.encode())<=75 for part in folded.split('\r\n')))
        self.assertEqual(self.routes.escape('A,B;C\nD\\E'),r'A\,B\;C\nD\\E')

    def test_bad_public_url_does_not_activate(self):
        with patch.dict(os.environ,NURA_CALENDARIO_API_URL='https://attacker.invalid/?secret=bad'):
            self.assertEqual(self.client.post('/perfil/calendario',headers=self.auth(3)).status_code,503)


if __name__=='__main__':unittest.main()
