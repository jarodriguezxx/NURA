"""Correo transaccional: usa la configuracion privada existente, sin imprimir datos."""
import json
from urllib.request import Request, urlopen
from recordatorios_actividades import configuracion, enviar_gmail


def enviar(contenido, identificador):
    proveedor, usuario, password, key, remitente, _sitio = configuracion()
    if proveedor == 'gmail':
        enviar_gmail(contenido, usuario, password, identificador)
    else:
        body = dict(contenido, **{'from': remitente})
        req = Request('https://api.resend.com/emails', method='POST',
            data=json.dumps(body).encode('utf-8'), headers={
                'Authorization': 'Bearer '+key, 'Content-Type':'application/json',
                'Idempotency-Key': identificador, 'User-Agent':'NURA/1.0'})
        with urlopen(req, timeout=20):
            pass
