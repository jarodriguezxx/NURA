"""Contenido privado y revocacion de sesiones despues de recuperar acceso."""
import unittest
import os
from datetime import datetime,timedelta,timezone
from unittest.mock import patch
from fastapi import HTTPException
from app import avisos
from app.security import verificar_revocacion

class Result:
    def __init__(self,row):self.row=row
    def mappings(self):return self
    def one_or_none(self):return self.row

class RevocationDB:
    def __init__(self,desde):self.desde=desde
    async def execute(self,sql,params=None):
        return Result({'present':True} if 'to_regclass' in str(sql) else {'desde':self.desde})

class RevocationTests(unittest.IsolatedAsyncioTestCase):
    async def test_sesion_anterior_o_sin_fecha_no_accede(self):
        now=datetime.now(timezone.utc)
        for payload in ({},{'iat':now.timestamp()-30}):
            with self.assertRaises(HTTPException) as e:await verificar_revocacion(RevocationDB(now),7,payload)
            self.assertEqual(e.exception.status_code,401)
        await verificar_revocacion(RevocationDB(now),7,{'iat':now.timestamp()+1})

class AvisosTests(unittest.TestCase):
    def test_propuesta_descartada_no_envia_cita_cancelada(self):
        row = {'tipo':'cancelacion','estado_cita':'cancelada','reagendada':False,'propuesta_descartada':True}
        self.assertFalse(avisos.vigente(row))
        self.assertTrue(avisos.vigente({**row,'propuesta_descartada':False}))

    def test_correo_no_expone_enlaces_privados_ni_datos_clinicos(self):
        row={'fecha_inicio':datetime(2030,1,1,18,tzinfo=timezone.utc),'modalidad':'virtual','id_cita':11,'tipo':'recordatorio','enlace_virtual':'https://meet.google.com/privado','notas':'SECRETO'}
        result=avisos.mensaje(row,'paciente@example.com','America/Mazatlan','https://nura.example.com')
        self.assertIn('11:00',result['text']);self.assertIn('?cita=11',result['text'])
        self.assertNotIn('SECRETO',str(result));self.assertNotIn('meet.google',str(result))
        self.assertEqual(result['to'],'paciente@example.com')

    def test_aceptacion_pago_con_importe_plazo_y_enlace_autenticado(self):
        for modalidad in ('presencial','virtual'):
            row={'tipo':'aceptacion_pago','id_cita':11,'modalidad':modalidad,
                 'fecha_inicio':datetime(2030,1,5,18,tzinfo=timezone.utc),
                 'pago_vence':datetime(2030,1,3,17,tzinfo=timezone.utc),
                 'precio_centavos':123450,'notas':'SECRETO','enlace_virtual':'https://meet.google.com/privado'}
            result=avisos.mensaje(row,'paciente@example.com','America/Mazatlan','https://nura.example.com')
            self.assertIn('$1,234.50 MXN',result['text']);self.assertIn('03/01/2030 a las 10:00',result['text'])
            self.assertIn('aún no está confirmada',result['text']);self.assertIn('Ver pago',result['html'])
            self.assertIn('/mi-espacio?cita=11',result['text'])
            self.assertNotIn('SECRETO',str(result));self.assertNotIn('meet.google',str(result))

    def test_aceptacion_solo_vigente_antes_del_pago_inicial(self):
        row={'tipo':'aceptacion_pago','estado_cita':'pendiente_pago','estado_pago':'pendiente',
             'pago_vigente':True,'precio_centavos':10000,'inicio':1,'fecha_inicio':1}
        self.assertTrue(avisos.vigente(row))
        for cambio in ({'estado_cita':'confirmada'},{'estado_cita':'cancelada'},
                       {'estado_pago':'revision'},{'estado_pago':'reemplazo'},{'estado_pago':'confirmado'},
                       {'pago_vigente':False},{'precio_centavos':0},{'fecha_inicio':2},
                       {'propuesta_descartada':True},{'reagendada':True}):
            with self.subTest(cambio=cambio):self.assertFalse(avisos.vigente({**row,**cambio}))

    def test_configuracion_no_acepta_origen_ajeno_a_url_valida(self):
        for url in ('https://usuario:clave@example.com','https://nura.example.com/ruta','http://example.com','https://nura.example.com?q=1'):
            with patch.dict(os.environ,GMAIL_USER='nura@example.com',GMAIL_APP_PASSWORD='sintetica',NURA_RECORDATORIOS_URL=url):
                with self.assertRaises(ValueError):avisos.configuracion()

if __name__=='__main__':unittest.main()
