from uuid import uuid4
from datetime import datetime,timedelta,timezone
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import httpx,json,psycopg

BASE='http://127.0.0.1:8000'
AGENDA='http://127.0.0.1:8001'
count=0
def call(method,path,token=None,body=None,expected=200,base=BASE):
    global count
    r=httpx.request(method,base+path,headers={'Authorization':'Bearer '+token} if token else {},json=body,timeout=20)
    assert r.status_code==expected,(method,path,r.status_code,r.text[:450])
    count+=1
    return r.json()
def login(email):
    return call('POST','/login',body={'correo':email,'password':'Demo-local-2026!'})['access_token']
a,b,p,q,u,admin=[login(x+'@demo.local') for x in ['ivonne','veronica','ana','beatriz','carla','admin']]
for token,own,other in [(a,101,102),(b,102,101)]:
    listing=call('GET','/pacientes',token)
    assert [v['id'] for v in listing['pacientes']]==[own]
    assert call('GET',f'/pacientes?q={"Beatriz" if own==101 else "Ana"}',token)['total']==0
    call('GET',f'/pacientes/{own}',token)
    for path in ['', '/notas','/consultas']:
        call('GET',f'/pacientes/{other}'+path,token,expected=404)
    call('POST',f'/pacientes/{other}/datos-generales',token,{'nombre':'No permitido'},404)
    call('POST',f'/pacientes/{other}/expediente',token,{'motivo_consulta':'No permitido'},404)
    call('POST',f'/pacientes/{other}/expediente/editar',token,{'version':1,'motivo_consulta':'No permitido'},404)
    call('POST',f'/pacientes/{other}/notas',token,{'texto':'No permitido','solicitud':str(uuid4())},404)
    call('DELETE',f'/pacientes/{other}/notas/1',token,expected=404)
    call('POST',f'/pacientes/{other}/resumen-ia',token,{'desde':'2026-01-01','hasta':'2026-01-02'},404)
    call('GET','/pacientes/103',token,expected=404)
    call('GET','/admin/pacientes',token,expected=401)
for token in [p,q,u]:
    call('GET','/pacientes',token,expected=403)
    call('GET','/admin/pacientes',token,expected=401)
for uid,token,patient_token in [(101,a,p),(102,b,q)]:
    before=call('GET',f'/pacientes/{uid}',token)
    record=call('POST',f'/pacientes/{uid}/expediente',token,{'motivo_consulta':f'Consulta ficticia {uid}'},expected=201 if before['expediente'] is None else 200)
    call('POST',f'/pacientes/{uid}/notas',token,{'texto':f'Nota ficticia de paciente {uid}','solicitud':str(uuid4())},201)
    body=dict(fecha=(datetime.now(timezone.utc)-timedelta(hours=1)).isoformat(),momento='Desayuno',lugar='Demo',comida=f'Alimento ficticio {uid}',hambre=5,tipoHambre='Fisiológica',emociones=['Tranquila / En calma'],otraEmocion='',atencion=3,satisfaccion=7,pensamientos='Prueba local',culpa=0,solicitud=str(uuid4()))
    existing=call('GET','/diario',patient_token)['entradas']
    entry=existing[0] if existing else call('POST','/diario',patient_token,body,201)
    own=call('GET','/especialista/diario',token)
    assert own['total']==1
    assert own['entradas'][0]['comida']==f'Alimento ficticio {uid}'
    other=b if token==a else a
    call('GET','/especialista/diario/'+str(entry['id']),other,expected=404)
    call('GET','/especialista/diario?paciente='+str(before['paciente']['id_paciente']),other,expected=404)
    answer=call('POST','/api/v1/chat',token,{'pregunta':'cuáles son mis pacientes','zona_horaria':'America/Mazatlan'})['respuesta']
    assert ('Ana' if uid==101 else 'Beatriz') in answer and ('Beatriz' if uid==101 else 'Ana') not in answer,answer
for token,expected_id in [(p,1),(q,6),(u,None)]:
    people=call('GET','/api/agenda/especialistas',token,base=AGENDA)['especialistas']
    assert [x['id_especialista'] for x in people]==([] if expected_id is None else [expected_id])
call('POST','/api/agenda/citas',p,{'id_especialista':6,'inicio_utc':(datetime.now(timezone.utc)+timedelta(days=3)).isoformat(),'zona_horaria':'America/Mazatlan'},403,base=AGENDA)
assert call('GET','/admin/pacientes',admin)['total']==3
call('PUT','/admin/pacientes/101/nutriologa',admin,{'id_nutriologa':6})
call('PUT','/admin/pacientes/101/nutriologa',admin,{'id_nutriologa':36},409)
call('PUT','/admin/pacientes/103/nutriologa',admin,{'id_nutriologa':101},422)
def assign(owner):
    return httpx.put(BASE+'/admin/pacientes/103/nutriologa',headers={'Authorization':'Bearer '+admin},json={'id_nutriologa':owner},timeout=20).status_code
with ThreadPoolExecutor(max_workers=2) as pool:
    assert sorted(pool.map(assign,[6,36]))==[200,409]
values=json.loads(Path('C:/Users/jaime/NURA-secretos/multi-nutriologa-local.json').read_text(encoding='utf-8'))
assert values['DB_HOST']=='127.0.0.1' and values['DB_NAME']=='nura_multi_demo_auth'
with psycopg.connect(host=values['DB_HOST'],port=values['DB_PORT'],user=values['DB_USER'],password=values['DB_PASSWORD'],dbname=values['DB_NAME']) as c:
    c.execute('DELETE FROM public.paciente_nutriologa WHERE id_paciente_usuario=103')
print(f'PASS: {count} comprobaciones HTTP, dos profesionales, aislamiento de expediente/diario/IA/notas/asistente, roles y agenda. Asignación concurrente: una aceptada y otra rechazada.')
