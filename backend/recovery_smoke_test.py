"""Recuperacion con PostgreSQL temporal y correo simulado. Nunca cambia cuentas reales."""
import os
import secrets
import unittest
from pathlib import Path
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit, parse_qs
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
import psycopg
from psycopg import sql
from dotenv import load_dotenv
from fastapi.testclient import TestClient

BASE=Path(__file__).resolve().parent

class RecoveryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        load_dotenv(BASE/'.env')
        cls.config=dict(host=os.getenv('DB_HOST','127.0.0.1'),port=os.getenv('DB_PORT','5433'),user=os.getenv('DB_USER','admin'),password=os.environ['DB_PASSWORD'])
        cls.name='nura_auth_test_recuperacion_'+secrets.token_hex(6)
        with psycopg.connect(**cls.config,dbname='postgres',autocommit=True) as c:
            c.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(cls.name)))
        cls.env=patch.dict(os.environ,DB_NAME=cls.name,AUTH_MODE='postgres',DRIVE_MODE='mock');cls.env.start()
        with cls.db() as c:
            c.execute('CREATE TABLE usuario(id_usuario integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,nombre text,correo text UNIQUE,tipo text,contrasena text,must_change_password boolean DEFAULT false)')
            c.execute('CREATE TABLE admins(id_admin integer PRIMARY KEY,nombre text,correo text,contrasena text)')
            c.execute((BASE/'migrations/023_recuperacion_contrasena.sql').read_text(encoding='utf-8'))
            c.execute((BASE/'migrations/023_recuperacion_contrasena.sql').read_text(encoding='utf-8'))
        from app.main import app
        from app.modules.autenticacion import recovery, service
        cls.recovery=recovery;cls.service=service;cls.client=TestClient(app)

    @classmethod
    def db(cls):return psycopg.connect(**cls.config,dbname=cls.name)

    @classmethod
    def tearDownClass(cls):
        cls.client.close();cls.env.stop()
        assert cls.name.startswith('nura_auth_test_recuperacion_')
        with psycopg.connect(**cls.config,dbname='postgres',autocommit=True) as c:
            c.execute(sql.SQL('DROP DATABASE {} WITH (FORCE)').format(sql.Identifier(cls.name)))

    def setUp(self):
        with self.db() as c:
            c.execute('TRUNCATE revocacion_sesion,recuperacion_contrasena,recuperacion_limite,usuario,admins RESTART IDENTITY')
            c.execute("INSERT INTO usuario(nombre,correo,tipo,contrasena) VALUES('Prueba','persona@example.com','Paciente',%s)",(self.service.HASHER.hash('Anterior-larga-2026'),))
        self.sent=[]
        self.mail=patch.object(self.recovery,'enviar',side_effect=lambda content,key:self.sent.append(content));self.mail.start();self.addCleanup(self.mail.stop)
        self.conf=patch.object(self.recovery,'configuracion',return_value=('gmail','nura@example.com','fake','','nura@example.com','https://nura.example.com'));self.conf.start();self.addCleanup(self.conf.stop)

    def solicitar(self,correo='persona@example.com'):
        return self.client.post('/auth/recuperar',json={'correo':correo})

    def token(self):return parse_qs(urlsplit(self.sent[-1]['text'].splitlines()[1]).fragment)['token'][0]

    def reset(self,token,password='Nueva-segura-2026'):
        return self.client.post('/auth/restablecer',json={'token':token,'password':password})

    def test_generico_privado_y_limite_persistente(self):
        known=self.solicitar();unknown=self.solicitar('nadie@example.com')
        self.assertEqual(known.status_code,202);self.assertEqual(known.json(),unknown.json());self.assertEqual(len(self.sent),1)
        token=self.token();self.assertNotIn(token,str(known.json()))
        with self.db() as c:
            row=c.execute('SELECT token_hash,vence_en,creada_en FROM recuperacion_contrasena').fetchone()
            self.assertNotEqual(token,row[0]);self.assertLessEqual((row[1]-row[2]).total_seconds(),1201)
        for _ in range(6):self.solicitar()
        self.assertEqual(len(self.sent),1)

    def test_contrasena_y_un_solo_uso(self):
        original=self.client.post('/login',json={'correo':'persona@example.com','password':'Anterior-larga-2026'}).json()['access_token']
        self.solicitar();token=self.token()
        self.assertEqual(self.reset(token,'corta').status_code,422)
        self.assertEqual(self.reset(token).status_code,200)
        self.assertEqual(self.reset(token).status_code,400)
        self.assertEqual(self.client.get('/perfil',headers={'Authorization':'Bearer '+original}).status_code,401)
        self.assertEqual(self.client.post('/login',json={'correo':'persona@example.com','password':'Anterior-larga-2026'}).status_code,401)
        self.assertEqual(self.client.post('/login',json={'correo':'persona@example.com','password':'Nueva-segura-2026'}).status_code,200)
        from fastapi.security import HTTPAuthorizationCredentials
        current=self.client.post('/login',json={'correo':'persona@example.com','password':'Nueva-segura-2026'}).json()['access_token']
        self.assertEqual(self.service._decode_token(HTTPAuthorizationCredentials(scheme='Bearer',credentials=current))['sub'],'1')

    def test_vencido_desconocido_y_cambio_previo(self):
        self.solicitar();token=self.token()
        self.assertEqual(self.reset('a'*43).status_code,400)
        with self.db() as c:c.execute("UPDATE recuperacion_contrasena SET vence_en=now()-interval '1 minute'")
        self.assertEqual(self.reset(token).status_code,400)
        with self.db() as c:c.execute("DELETE FROM recuperacion_limite")
        self.solicitar();token=self.token()
        with self.db() as c:c.execute('UPDATE usuario SET contrasena=%s',(self.service.HASHER.hash('Cambiada-en-perfil-2026'),))
        self.assertEqual(self.reset(token).status_code,400)

    def test_carrera_solo_una_contrasena(self):
        self.solicitar();token=self.token()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda _:self.reset(token).status_code,range(2)))
        self.assertEqual(sorted(results),[200,400])

    def test_token_nuevo_invalida_anterior_y_admin(self):
        self.solicitar();old=self.token()
        with self.db() as c:c.execute('DELETE FROM recuperacion_limite')
        self.solicitar();self.assertEqual(self.reset(old).status_code,400)
        self.assertEqual(self.reset(self.token()).status_code,200)
        with self.db() as c:c.execute("INSERT INTO admins VALUES(1,'Admin','admin@example.com',%s)",(self.service.HASHER.hash('Anterior-larga-2026'),))
        self.solicitar('admin@example.com');self.assertEqual(self.reset(self.token()).status_code,200)
        self.assertEqual(self.client.post('/admin/login',json={'correo':'admin@example.com','password':'Nueva-segura-2026'}).status_code,200)

    def test_fallo_correo_no_filtra_cuenta(self):
        with patch.object(self.recovery,'enviar',side_effect=OSError('respuesta privada proveedor')):
            r=self.solicitar()
        self.assertEqual(r.status_code,202);self.assertNotIn('privada',r.text)

if __name__=='__main__':unittest.main()
