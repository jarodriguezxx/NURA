"""Comprueba las fechas de pago; --apply aplica la migracion tras respaldar auth_db."""
import argparse
from pathlib import Path
from dotenv import load_dotenv
from app.modules.autenticacion.database import connection

BASE=Path(__file__).resolve().parent

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply',action='store_true')
    args=parser.parse_args();load_dotenv(BASE/'.env')
    with connection() as conn:
        conn.autocommit=True
        if args.apply:conn.execute((BASE/'migrations/025_actividades_fechas_pago.sql').read_text(encoding='utf-8'))
        n=conn.execute("SELECT count(*) AS n FROM information_schema.columns WHERE table_schema='public' AND ((table_name='taller' AND column_name IN ('fecha_pago_inicio','fecha_pago_fin')) OR (table_name='taller_inscripcion' AND column_name='pago_desde'))").fetchone()['n']
    print('025_actividades_fechas_pago.sql: '+('OK' if n==3 else 'PENDIENTE'))

if __name__=='__main__':main()
