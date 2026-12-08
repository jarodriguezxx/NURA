"""Local schema-only copy and fictional accounts; never connect to Neon."""
from pathlib import Path
import os, subprocess, json, sys, secrets
from dotenv import dotenv_values
import psycopg
from psycopg import sql
from argon2 import PasswordHasher

ROOT=Path(__file__).resolve().parents[2]
cfg=dotenv_values(ROOT/'backend/.env')
assert cfg.get('DB_HOST') in ('127.0.0.1','localhost')
config=dict(host='127.0.0.1',port=cfg.get('DB_PORT','5433'),user=cfg.get('DB_USER','admin'),password=cfg['DB_PASSWORD'])
names={key:'nura_multi_demo_'+key for key in ['auth','patients','diary','schedule']}
env={**os.environ,'PGPASSWORD':config['password']}
pg=Path('C:/Program Files/PostgreSQL/18/bin')
with psycopg.connect(**config,dbname='postgres',autocommit=True) as admin:
    for key,source in [('auth','auth_db'),('patients','patients_db'),('diary','diary_db'),('schedule','schedule_db_prueba')]:
        target=names[key]
        exists=admin.execute('SELECT 1 FROM pg_database WHERE datname=%s',(target,)).fetchone()
        if exists:
            assert '--resume' in sys.argv, f'{target} ya existe; no se sobreescribe'
            with psycopg.connect(**config,dbname=target) as check:
                tables=check.execute("SELECT tablename FROM pg_tables WHERE schemaname='public'").fetchall()
                for (table,) in tables:
                    assert check.execute(sql.SQL('SELECT count(*) FROM public.{}').format(sql.Identifier(table))).fetchone()[0]==0, 'No se reanuda sobre datos existentes'
            print('Esquema vacío verificado:',target)
            continue
        admin.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(target)))
        dump=subprocess.run([str(pg/'pg_dump.exe'),'-h','127.0.0.1','-p',config['port'],'-U',config['user'],'--schema-only','--no-owner','--no-privileges',source],env=env,capture_output=True,check=True)
        restore=subprocess.run([str(pg/'psql.exe'),'-h','127.0.0.1','-p',config['port'],'-U',config['user'],'-v','ON_ERROR_STOP=1','-d',target],input=dump.stdout,env=env,capture_output=True)
        if restore.returncode:
            print(restore.stderr.decode(errors='replace')[-1200:]);raise RuntimeError('No se pudo crear el esquema local '+key)
        print('Esquema aislado:',target)

password='Demo-local-2026!'
hashed=PasswordHasher().hash(password)
with psycopg.connect(**config,dbname=names['auth']) as c:
    c.execute((ROOT/'backend/migrations/034_pacientes_por_nutriologa.sql').read_text(encoding='utf-8'))
    for uid,name,email,role in [(6,'Ivonne · Demo local','ivonne@demo.local','Nutrióloga'),(36,'Verónica · Demo local','veronica@demo.local','Nutrióloga'),(101,'Ana · Paciente de Ivonne','ana@demo.local','Paciente'),(102,'Beatriz · Paciente de Verónica','beatriz@demo.local','Paciente'),(103,'Carla · Sin asignar','carla@demo.local','Paciente')]:
        c.execute('INSERT INTO public.usuario(id_usuario,nombre,correo,tipo,contrasena) OVERRIDING SYSTEM VALUE VALUES (%s,%s,%s,%s,%s)',(uid,name,email,role,hashed))
    c.execute("INSERT INTO public.admins(id_admin,nombre,correo,contrasena) OVERRIDING SYSTEM VALUE VALUES (1,'Administrador · Demo local','admin@demo.local',%s)",(hashed,))
    c.execute("INSERT INTO public.especialistas(id_especialista,id_usuario,cedula_profesional,telefono,estado) VALUES (1,6,'PRUEBA01','3111380611',true),(6,36,'PRUEBA02','3110000000',true)")
    c.execute('INSERT INTO public.paciente_nutriologa(id_paciente_usuario,id_nutriologa_usuario,asignada_por) VALUES (101,6,1),(102,36,1)')
    for table,col in [('usuario','id_usuario'),('admins','id_admin'),('especialistas','id_especialista')]:
        c.execute(sql.SQL("SELECT setval(pg_get_serial_sequence(%s,%s), coalesce(max({}),1)) FROM public.{}").format(sql.Identifier(col),sql.Identifier(table)),(f'public.{table}',col))
with psycopg.connect(**config,dbname=names['patients']) as c:
    for uid,name,email in [(101,'Ana · Paciente de Ivonne','ana@demo.local'),(102,'Beatriz · Paciente de Verónica','beatriz@demo.local'),(103,'Carla · Sin asignar','carla@demo.local')]:
        c.execute('INSERT INTO public.paciente(id_usuario,nombre,correo) VALUES (%s,%s,%s)',(uid,name,email))

values={**{k:str(v) for k,v in cfg.items() if v is not None},'DB_HOST':'127.0.0.1','DB_NAME':names['auth'],'AUTH_DB_NAME':names['auth'],'PATIENTS_DB_NAME':names['patients'],'DIARY_DB_NAME':names['diary'],'SCHEDULE_DB_NAME':names['schedule'],'AUTH_MODE':'postgres','DB_SSLMODE':'disable','PACIENTES_POR_NUTRIOLOGA':'1','JWT_SECRET':secrets.token_urlsafe(48),'FRONTEND_ORIGINS':'http://localhost:5173,http://127.0.0.1:5173','GOOGLE_DRIVE_ENABLED':'false','GMAIL_APP_PASSWORD':'','GOOGLE_MEET_TOKEN':'','GOOGLE_MEET_TOKEN_JSON':'','GROQ_API_KEY':'','RESEND_API_KEY':'','SUMMARY_AI_ENABLED':'false','CHATBOT_IA':'off'}
# No provider credentials or background emitters are carried into the local demo.
for key in list(values):
    if any(word in key for word in ['GOOGLE','GMAIL','FACEBOOK','RESEND','GROQ','CRON','CALENDAR']):
        values[key]=''
dest=Path('C:/Users/jaime/NURA-secretos/multi-nutriologa-local.json')
dest.write_text(json.dumps(values,ensure_ascii=False,indent=2),encoding='utf-8')
print('DEMO_LOCAL_PREPARADA; sin datos de producción, credenciales de proveedores ni cambios a las bases originales.')
