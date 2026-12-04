"""Dos cuentas en el mismo cookie jar: sin PostgreSQL ni proveedores externos."""
import os
import unittest
from unittest.mock import patch
from uuid import uuid4
from fastapi.testclient import TestClient
from app.main import app

class SesionesPorPestana(unittest.TestCase):
    def setUp(self):
        self.env=patch.dict(os.environ,AUTH_MODE='demo',FRONTEND_ORIGIN='http://localhost:5173')
        self.env.start()
        self.client=TestClient(app)
        self.a={'Origin':'http://localhost:5173','X-Nura-Tab':str(uuid4())}
        self.b={'Origin':'http://localhost:5173','X-Nura-Tab':str(uuid4())}
    def tearDown(self):
        self.client.close();self.env.stop()
    def login(self,correo,headers):
        response=self.client.post('/login',headers=headers,json={'correo':correo,'password':'demo123'})
        self.assertEqual(response.status_code,200,response.text)
        return response
    def role(self,headers,route='/session/restore'):
        response=self.client.post(route,headers=headers)
        self.assertEqual(response.status_code,200,response.text)
        profile=self.client.get('/perfil',headers={'Authorization':'Bearer '+response.json()['access_token']})
        self.assertEqual(profile.status_code,200,profile.text)
        return profile.json()['rol']
    def test_dos_perfiles_renuevan_y_restauran_sin_cruzarse(self):
        self.login('demo@nura.com',self.a)
        self.login('nutriologa@nura.com',self.b)
        for _ in range(3):
            self.assertEqual(self.role(self.a,'/session/activity'),'Paciente')
            self.assertEqual(self.role(self.b,'/session/activity'),'Nutrióloga')
        self.assertEqual(self.role(self.a),'Paciente')
        self.assertEqual(self.role(self.b),'Nutrióloga')
        cookies=list(self.client.cookies.keys())
        self.assertIn('nura_session_'+self.a['X-Nura-Tab'].replace('-',''),cookies)
        self.assertIn('nura_session_'+self.b['X-Nura-Tab'].replace('-',''),cookies)
    def test_logout_paciente_no_cierra_profesional(self):
        self.login('demo@nura.com',self.a);self.login('nutriologa@nura.com',self.b)
        self.assertEqual(self.client.post('/logout',headers=self.a).status_code,200)
        self.assertEqual(self.client.post('/session/restore',headers=self.a).status_code,401)
        self.assertEqual(self.role(self.b),'Nutrióloga')
    def test_contexto_desconocido_no_hereda_cookie_legacy(self):
        self.login('nutriologa@nura.com',{'Origin':'http://localhost:5173'})
        self.assertEqual(self.client.post('/session/restore',headers=self.a).status_code,401)
        self.assertEqual(self.role({'Origin':'http://localhost:5173'}),'Nutrióloga')
    def test_contexto_invalido_se_rechaza(self):
        headers={**self.a,'X-Nura-Tab':'../../otra-cuenta'}
        self.assertEqual(self.client.post('/session/restore',headers=headers).status_code,400)
    def test_cookie_conserva_httponly_y_cors_admite_contexto(self):
        response=self.login('demo@nura.com',self.a)
        self.assertIn('HttpOnly',response.headers['set-cookie'])
        self.assertIn('SameSite=lax',response.headers['set-cookie'])
        cors=self.client.options('/session/restore',headers={'Origin':'http://localhost:5173','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'x-nura-tab'})
        self.assertEqual(cors.status_code,200,cors.text)

if __name__=='__main__':unittest.main()
