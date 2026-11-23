"""Apply additive diary migrations to the configured local PostgreSQL databases."""
import os
from pathlib import Path
import psycopg
from dotenv import load_dotenv

base = Path(__file__).resolve().parent

def run():
    load_dotenv(base / '.env')
    for name, filename in [(os.getenv('DB_NAME', 'auth_db'), '004_especialistas_admin.sql'),
                           (os.getenv('DB_NAME', 'auth_db'), '007_nutriologa_perfil.sql'),
                           (os.getenv('PATIENTS_DB_NAME', 'patients_db'), '005_paciente_usuario.sql'),
                           (os.getenv('PATIENTS_DB_NAME', 'patients_db'), '008_expediente_paciente.sql'),
                           (os.getenv('PATIENTS_DB_NAME', 'patients_db'), '009_datos_generales.sql'),
                           (os.getenv('PATIENTS_DB_NAME', 'patients_db'), '010_valoracion_nutricional.sql'),
                           (os.getenv('PATIENTS_DB_NAME', 'patients_db'), '021_expediente_agenda_origen.sql'),
                           (os.getenv('DIARY_DB_NAME', 'diary_db'), '004_diario.sql'),
                           (os.getenv('DIARY_DB_NAME', 'diary_db'), '006_diario_permisos.sql')]:
        with psycopg.connect(host=os.getenv('DB_HOST', '127.0.0.1'), port=os.getenv('DB_PORT', '5433'),
                             user=os.getenv('DB_USER', 'admin'), password=os.getenv('DB_PASSWORD', ''),
                             dbname=name, connect_timeout=5) as conn:
            conn.execute((base / 'migrations' / filename).read_text(encoding='utf-8'))
        print(filename + ': aplicada correctamente')

if __name__ == '__main__':
    try:
        run()
    except psycopg.Error as error:
        print('No se pudo aplicar la migraciÃ³n:', type(error).__name__)
        raise SystemExit(1) from None
