"""Comprueba o aplica las dos migraciones aditivas. Respaldar antes de --apply."""
import argparse
from pathlib import Path
from urllib.parse import urlsplit,unquote
import certifi
from dotenv import dotenv_values
import psycopg

BASE=Path(__file__).resolve().parent

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env-file',type=Path,default=BASE/'.env')
    parser.add_argument('--auth-db')
    parser.add_argument('--schedule-db')
    parser.add_argument('--apply',action='store_true')
    args=parser.parse_args()
    values=dotenv_values(args.env_file)
    if values.get('DATABASE_URL'):
        url=urlsplit(values['DATABASE_URL'])
        config=dict(host=url.hostname,port=url.port or 5432,user=unquote(url.username),password=unquote(url.password),sslmode='verify-full',sslrootcert=certifi.where())
    else:
        config=dict(host=values.get('DB_HOST','127.0.0.1'),port=values.get('DB_PORT','5433'),user=values.get('DB_USER','admin'),password=values.get('DB_PASSWORD'),sslmode=values.get('DB_SSLMODE','prefer'))
        if config['sslmode'] in ('verify-ca','verify-full'):config['sslrootcert']=certifi.where()
    auth=args.auth_db or values.get('AUTH_DB_NAME') or values.get('DB_NAME','auth_db')
    schedule=args.schedule_db or values.get('SCHEDULE_DB_NAME')
    if not schedule:parser.error('Indica --schedule-db con la base activa de agenda.')
    for name,filename,tables,required in ((auth,'023_recuperacion_contrasena.sql',['recuperacion_contrasena','recuperacion_limite','revocacion_sesion'],['usuario','admins']), (schedule,'024_schedule_avisos.sql',['aviso_cita','preferencia_avisos_cita'],['cita','reagenda_cita'])):
        with psycopg.connect(**config,dbname=name,connect_timeout=15,autocommit=True) as conn:
            assert all(conn.execute('SELECT to_regclass(%s)',('public.'+t,)).fetchone()[0] for t in required),'Falta el esquema base; no se aplico la migracion.'
            if args.apply:
                conn.execute((BASE/'migrations'/filename).read_text(encoding='utf-8'))
            present=all(conn.execute('SELECT to_regclass(%s)',('public.'+t,)).fetchone()[0] for t in tables)
            print(filename+': '+('OK' if present else 'PENDIENTE'))
    return 0

if __name__=='__main__':raise SystemExit(main())
