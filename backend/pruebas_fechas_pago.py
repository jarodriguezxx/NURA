"""Integracion de fechas sobre la base temporal de actividades; sin archivos reales."""
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
import psycopg


def verificar_fechas_pago(client,headers,specialist,workshops,endpoint,config,name):
    assert name.startswith('nura_auth_test_actividades_')
    zona=ZoneInfo('America/Mazatlan');hoy=datetime.now(zona).date()
    desde=hoy+timedelta(days=1);hasta=hoy+timedelta(days=3);inicio=hoy+timedelta(days=7)
    body={'nombre':'Curso con fechas de pago','modalidad':'En línea','tipo_programa':'Curso','estado':'Publicado','precio_centavos':12000,'cupo_maximo':5,'fecha_inicio':inicio.isoformat(),'fecha_pago_inicio':desde.isoformat(),'fecha_pago_fin':hasta.isoformat()}
    def create(values):return client.post(workshops,headers=specialist,json=values)
    assert create({**body,'fecha_pago_fin':None}).status_code==422
    assert create({**body,'fecha_pago_fin':hoy.isoformat()}).status_code==422
    assert create({**body,'fecha_pago_fin':(inicio+timedelta(days=1)).isoformat()}).status_code==422
    mixed={**body,'modalidad':'En línea y presencial','calendario':[{'fecha':hoy.isoformat(),'modalidad':'En línea'},{'fecha':inicio.isoformat(),'modalidad':'Presencial'}]}
    assert create(mixed).status_code==422
    r=create(body);assert r.status_code==201,r.text
    course=r.json()['id'];assert r.json()['fecha_pago_inicio']==desde.isoformat()
    assert client.get(f'{workshops}/{course}',headers=specialist).json()['fecha_pago_fin']==hasta.isoformat()
    rows=client.get(endpoint+'/proximas?q=Curso%20con%20fechas',headers=headers(1)).json()['actividades'];assert rows[0]['fecha_pago_inicio']==desde.isoformat()
    def reserve(user):
        assert client.post(f'{endpoint}/{course}/solicitudes',headers=headers(user)).status_code==201
        result=client.patch(f'{workshops}/{course}/requests/{user}',headers=specialist,json={'accion':'aceptar'});assert result.status_code==200,result.text
        return result.json()
    reservation=reserve(1)
    deadline=datetime.fromisoformat(reservation['reserva_pago_hasta']).astimezone(zona)
    assert deadline.date()==hasta+timedelta(days=1) and deadline.hour==0
    pay=f'{endpoint}/{course}/pago'
    assert client.get(pay,headers=headers(1)).json()['pago_abierto'] is False
    receipt={'archivo':('prueba.pdf',b'%PDF-1.4 comprobante sintetico','application/pdf')}
    assert client.post(pay+'/comprobante',headers=headers(1),files=receipt).status_code==409
    # Editar el formulario conserva el plazo ya aprobado, incluido el inicio.
    updated=client.patch(f'{workshops}/{course}',headers=specialist,json={'fecha_pago_inicio':(hoy-timedelta(days=2)).isoformat(),'fecha_pago_fin':(hasta+timedelta(days=1)).isoformat()})
    assert updated.status_code==200,updated.text
    previous=client.get(pay,headers=headers(1)).json()
    assert previous['reserva_pago_hasta']==reservation['reserva_pago_hasta'] and not previous['pago_abierto']
    reserve(2)
    assert client.get(pay,headers=headers(2)).json()['pago_abierto'] is True
    assert client.post(pay+'/comprobante',headers=headers(2),files=receipt).status_code==201
    saved=client.get(pay,headers=headers(2)).json()['reserva_pago_hasta']
    review=f'{endpoint}/{course}/pagos/2'
    assert client.patch(review,headers=specialist,json={'accion':'pedir_otro','version':1,'motivo':'Adjunta el archivo completo.'}).status_code==200
    assert client.get(pay,headers=headers(2)).json()['reserva_pago_hasta']==saved
    assert client.post(pay+'/comprobante',headers=headers(2),files=receipt).status_code==201
    assert client.patch(review,headers=specialist,json={'accion':'confirmar','version':2}).status_code==200
    # El cierre es inclusivo: pagar durante el ultimo dia sigue permitido.
    same=create({**body,'fecha_pago_inicio':hoy.isoformat(),'fecha_pago_fin':hoy.isoformat()});assert same.status_code==201,same.text
    same_id=same.json()['id']
    assert client.post(f'{endpoint}/{same_id}/solicitudes',headers=headers(1)).status_code==201
    assert client.patch(f'{workshops}/{same_id}/requests/1',headers=specialist,json={'accion':'aceptar'}).status_code==200
    assert client.get(f'{endpoint}/{same_id}/pago',headers=headers(1)).json()['pago_abierto'] is True
    assert client.post(f'{endpoint}/{same_id}/pago/comprobante',headers=headers(1),files=receipt).status_code==201
    with psycopg.connect(**config,dbname=name) as conn:
        conn.execute("UPDATE taller_inscripcion SET reserva_pago_hasta=now()-interval '1 minute' WHERE id_taller=%s AND id_paciente=1",(same_id,))
    late=client.patch(f'{endpoint}/{same_id}/pagos/1',headers=specialist,json={'accion':'pedir_otro','version':1,'motivo':'Archivo incompleto.'})
    assert late.status_code==200 and late.json()['solicitud']=='Reserva vencida'
    closed=create({**body,'fecha_pago_inicio':(hoy-timedelta(days=4)).isoformat(),'fecha_pago_fin':(hoy-timedelta(days=1)).isoformat()});assert closed.status_code==201
    assert client.post(f"{endpoint}/{closed.json()['id']}/solicitudes",headers=headers(1)).status_code==409
    free=create({**body,'precio_centavos':0});assert free.status_code==201 and free.json()['fecha_pago_inicio'] is None and free.json()['fecha_pago_fin'] is None
    with psycopg.connect(**config,dbname=name) as conn:
        assert conn.execute('SELECT fecha_pago_inicio,fecha_pago_fin FROM taller WHERE id_taller=%s',(course,)).fetchone()==(hoy-timedelta(days=2),hasta+timedelta(days=1))
    print('OK: fechas de pago, validacion con calendario mixto, snapshots, apertura, cierre y reemplazo sin extender plazo.')
