from pathlib import Path
import json,os,subprocess,sys

root=Path(__file__).resolve().parents[2]
values=json.loads(Path('C:/Users/jaime/NURA-secretos/multi-nutriologa-local.json').read_text(encoding='utf-8'))
assert values['DB_HOST']=='127.0.0.1' and all(values[k].startswith('nura_multi_demo_') for k in ['DB_NAME','AUTH_DB_NAME','PATIENTS_DB_NAME','DIARY_DB_NAME','SCHEDULE_DB_NAME'])
env={**os.environ,**values}
mode=sys.argv[1]
if mode=='api':
    cmd=[str(root/'backend/.venv/Scripts/python.exe'),'-m','uvicorn','main:app','--host','127.0.0.1','--port','8000']
    cwd=root/'backend'
elif mode=='agenda':
    cmd=[str(root/'backend/.venv/Scripts/python.exe'),'-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8001']
    cwd=root/'backend/schedule_service'
else:
    raise ValueError('Usa api o agenda')
print('Demo multi local:',mode,flush=True)
raise SystemExit(subprocess.call(cmd,cwd=cwd,env=env))
