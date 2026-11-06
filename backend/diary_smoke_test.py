"""Real HTTP and PostgreSQL tests in disposable databases only."""
import json
import os
import re
import secrets
import socket
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from uuid import uuid4

import jwt
import psycopg
from psycopg import sql
from dotenv import load_dotenv
from argon2 import PasswordHasher


def run():
    base = Path(__file__).resolve().parent
    load_dotenv(base / '.env')
    config = dict(host=os.getenv('DB_HOST', '127.0.0.1'), port=os.getenv('DB_PORT', '5433'),
                  user=os.getenv('DB_USER', 'admin'), password=os.getenv('DB_PASSWORD', ''), connect_timeout=5)
    prefix = 'nura_diary_test_' + secrets.token_hex(5)
    names = [prefix + suffix for suffix in ('_auth', '_patients', '_diary')]
    created = []
    process = None
    secret = secrets.token_urlsafe(48)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
    def token(user, delta=3600, signing=secret):
        return jwt.encode({'sub':str(user),'exp':datetime.now(timezone.utc)+timedelta(seconds=delta)}, signing, algorithm='HS256')
    def call(path, body=None, bearer=None, method=None):
        headers = {'Content-Type':'application/json'}
        if bearer: headers['Authorization'] = 'Bearer ' + bearer
        req = Request(f'http://127.0.0.1:{port}'+path, data=json.dumps(body).encode() if body is not None else None,
                      headers=headers, method=method)
        try:
            with urlopen(req, timeout=15) as res: return res.status, json.load(res)
        except HTTPError as error: return error.code, json.load(error)
    try:
        with psycopg.connect(**config, dbname='postgres', autocommit=True) as admin:
            for name in names:
                assert name.startswith('nura_diary_test_')
                admin.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(name))); created.append(name)
        with psycopg.connect(**config, dbname=names[0]) as conn:
            conn.execute('CREATE TABLE usuario (id_usuario integer PRIMARY KEY, nombre text, correo text, tipo text)')
            conn.execute("INSERT INTO usuario VALUES (101,'Paciente A','a@example.invalid','Paciente'),(202,'Paciente B','b@example.invalid','Paciente'),(303,'Especialista','c@example.invalid','Nutrióloga')")
        with psycopg.connect(**config, dbname=names[0]) as conn:
            conn.execute('ALTER TABLE usuario ADD COLUMN contrasena text')
            conn.execute('UPDATE usuario SET contrasena=%s', (PasswordHasher().hash('Diary-test-2026!'),))
            conn.execute((base/'migrations/003_perfil_usuario.sql').read_text(encoding='utf-8'))
            conn.execute('CREATE TABLE cuenta_social (id_usuario integer, proveedor text)')
        for name, table, filename, identity in [(names[1],'paciente','02-patients_db.sql','id_paciente'), (names[2],'diario','03-diary_db.sql','id_diario')]:
            dump=(base.parent/'docker-init'/filename).read_text(encoding='utf-8-sig')
            schema=re.search(r'CREATE TABLE public\.'+table+r' \([\s\S]*?\n\);',dump).group(0)
            schema=schema.replace(identity+' integer NOT NULL',identity+' integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY')
            with psycopg.connect(**config, dbname=name) as conn:
                conn.execute(schema)
                conn.execute((base/'migrations'/('005_paciente_usuario.sql' if table=='paciente' else '004_diario.sql')).read_text(encoding='utf-8'))
        env={**os.environ,'AUTH_MODE':'postgres','JWT_SECRET':secret,'DB_NAME':names[0], 'PATIENTS_DB_NAME':names[1],'DIARY_DB_NAME':names[2], 'GOOGLE_CLIENT_ID':'', 'FRONTEND_ORIGIN':'http://localhost:5174'}
        process=subprocess.Popen([sys.executable,'-m','uvicorn','main:app','--host','127.0.0.1','--port',str(port)],cwd=base,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for _ in range(80):
            try:
                if call('/health')[0]==200: break
            except URLError: time.sleep(.15)
        else: raise AssertionError('La API de prueba no arrancó')
        a,b,professional=token(101),token(202),token(303)
        assert call('/diario')[0]==401
        assert call('/diario',bearer=token(101,-1))[0]==401
        assert call('/diario',bearer=token(101,signing=secrets.token_urlsafe(48)))[0]==401
        assert call('/diario',bearer=professional)[0]==403
        assert call('/diario',bearer=token(999))[0]==401
        assert call('/diario',bearer=a)==(200,{'entradas':[],'total':0})
        body=dict(fecha=(datetime.now(timezone.utc)-timedelta(hours=1)).isoformat(),momento='Desayuno',lugar='Casa',comida='Alimento de prueba',hambre=5,tipoHambre='Fisiológica',emociones=['Otro','Tranquila / En calma'],otraEmocion='Entusiasmo',atencion=3,satisfaccion=7,pensamientos='Texto de prueba',culpa=0,visibilidad='privada',solicitud=str(uuid4()))
        for change in [dict(comida=' '),dict(fecha=(datetime.now(timezone.utc)+timedelta(days=1)).isoformat()),dict(fecha='2026-01-01T12:00'),dict(atencion=0),dict(hambre=11),dict(otraEmocion=''),dict(emociones=['no-existe']),dict(id_paciente=999),dict(visibilidad='comunidad'),dict(lugar='x'*256)]:
            assert call('/diario',{**body,**change},a)[0]==422,change
        with ThreadPoolExecutor(max_workers=4) as pool:
            results=list(pool.map(lambda _:call('/diario',body,a),range(4)))
        assert all(status==201 for status,_ in results), results
        ids={row['id'] for _,row in results};assert len(ids)==1
        entry_id=ids.pop()
        assert call('/diario',bearer=a)[1]['total']==1
        assert call('/diario',bearer=b)[1]['total']==0
        assert call('/diario/'+entry_id,bearer=b)[0]==404
        update={k:v for k,v in body.items() if k!='solicitud'}
        update['comida']='Alimento actualizado'
        assert call('/diario/'+entry_id+'/editar',update,b)[0]==404
        assert call('/diario/'+entry_id+'/eliminar',{},b)[0]==404
        status,entry=call('/diario/'+entry_id+'/editar',update,a)
        assert status==200 and entry['comida']=='Alimento actualizado'
        assert call('/diario/'+entry_id,bearer=a)[1]['otraEmocion']=='Entusiasmo'
        second={**body,'solicitud':str(uuid4()),'fecha':datetime.now(timezone.utc).isoformat()}
        assert call('/diario',second,a)[0]==201
        page=call('/diario?limit=1&offset=0',bearer=a)[1]
        assert page['total']==2 and len(page['entradas'])==1 and page['entradas'][0]['id']!=entry_id
        assert call('/diario?limit=1&offset=1',bearer=a)[1]['entradas'][0]['id']==entry_id
        assert call('/diario/'+entry_id+'/eliminar',{},a)==(200,{'eliminado':True})
        assert call('/diario/'+entry_id,bearer=a)[0]==404
        # New browser/session credentials see the same persisted entries.
        assert call('/diario',bearer=token(101))[1]['total']==1
        print('OK: CRUD persistente, aislamiento entre pacientes, rol profesional, JWT, validaciones, paginación y reintentos concurrentes sin duplicados.')
        if '--serve' in sys.argv:
            print('BROWSER_TEST_API_PORT:',port,flush=True)
            while True: time.sleep(1)
    finally:
        if process:
            process.terminate(); process.wait(timeout=10)
        with psycopg.connect(**config, dbname='postgres', autocommit=True) as admin:
            for name in created:
                assert name.startswith(prefix)
                admin.execute(sql.SQL('DROP DATABASE {} WITH (FORCE)').format(sql.Identifier(name)))

if __name__=='__main__': run()
