"""Real disposable PostgreSQL + fake Google: no personal calendar or email is changed."""
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch
import unittest
import psycopg
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from calendar_smoke_test import CalendarTest


class GoogleCalendarTest(CalendarTest):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        with psycopg.connect(**cls.config, dbname=cls.names[0]) as conn:
            conn.execute((Path(__file__).parent/'migrations/028_calendario_google.sql').read_text(encoding='utf-8'))
        cls.oauth_env = patch.dict(os.environ, GOOGLE_CALENDAR_CLIENT_ID='fixture.apps.googleusercontent.com',
            GOOGLE_CALENDAR_CLIENT_SECRET='synthetic-client-secret', GOOGLE_CALENDAR_TOKEN_KEY=Fernet.generate_key().decode(),
            FRONTEND_ORIGINS='https://nura.example')
        cls.oauth_env.start(); cls.addClassCleanup(cls.oauth_env.stop)
        from app.main import app
        from app.modules.calendario import google_calendar
        cls.google = google_calendar
        cls.client.close()
        cls.client = TestClient(app, base_url='https://testserver')
        cls.addClassCleanup(cls.client.close)

    def setUp(self):
        with self.google.connection() as conn:
            conn.execute('DELETE FROM calendario_google')
        self.client.cookies.clear()
        self.calls = []
        self.fail_event = False
        self.conflict = False
        self.provider_patch = patch.object(self.google, 'provider', side_effect=self.fake)
        self.provider_patch.start(); self.addCleanup(self.provider_patch.stop)

    def fake(self, method, path, **kwargs):
        self.calls.append((method, path, kwargs))
        if path.endswith('/token'):
            return {'access_token':'fixture-access', 'refresh_token':'fixture-refresh', 'scope': self.google.SCOPE}
        if path == '/calendars': return {'id':'fixture-calendar@group.calendar.google.com'}
        if self.fail_event:
            self.fail_event=False
            raise self.google.ProviderFailure('conexion')
        if method == 'POST' and self.conflict: return {'status':409}
        return {}

    def headers(self, user=1):
        return {**self.auth(user), 'Origin':'https://nura.example'}

    def begin(self):
        answer=self.client.post('/perfil/calendario/google/conectar', headers=self.headers())
        self.assertEqual(answer.status_code,200,answer.text)
        return parse_qs(urlsplit(answer.json()['url']).query)

    def connected(self):
        params=self.begin()
        response=self.client.get('/calendario/google/callback',params={'state':params['state'][0],'code':'synthetic-code'})
        self.assertEqual(response.status_code,200)
        self.assertIn('Calendario conectado.',response.text)
        return params

    def reset_rate(self):
        with self.google.connection() as conn:
            conn.execute('UPDATE calendario_google SET intento_en=NULL')

    def test_google_permissions_origin_and_disabled(self):
        for method,path in [('get','/perfil/calendario/google'),('post','/perfil/calendario/google/conectar'),('post','/perfil/calendario/google/sincronizar'),('delete','/perfil/calendario/google')]:
            self.assertEqual(getattr(self.client,method)(path).status_code,401)
            self.assertEqual(getattr(self.client,method)(path,headers=self.headers(9)).status_code,403)
        self.assertEqual(self.client.post('/perfil/calendario/google/conectar',headers={**self.auth(),'Origin':'https://evil.invalid'}).status_code,403)
        with patch.dict(os.environ,GOOGLE_CALENDAR_CLIENT_SECRET=''):
            result=self.client.get('/perfil/calendario/google',headers=self.auth()).json()
            self.assertFalse(result['configurado'])
            self.assertEqual(self.client.post('/perfil/calendario/google/conectar',headers=self.headers()).status_code,503)
        self.assertEqual(self.calls,[])

    def test_google_pkce_cookie_encryption_and_single_use(self):
        params=self.connected()
        self.assertEqual(params['scope'],[self.google.SCOPE])
        self.assertEqual(params['code_challenge_method'],['S256'])
        self.assertNotIn('client_secret',params)
        with self.google.connection() as conn:
            row=conn.execute('SELECT * FROM calendario_google WHERE id_usuario=1').fetchone()
            self.assertNotIn('fixture-refresh',row['refresh_cifrado'])
            self.assertEqual(self.google.settings()[2].decrypt(row['refresh_cifrado'].encode()),b'fixture-refresh')
        self.client.get('/calendario/google/callback',params={'state':params['state'][0],'code':'synthetic-code'})
        self.assertEqual(sum(path=='/calendars' for _,path,_ in self.calls),1)
        public=self.client.get('/perfil/calendario/google',headers=self.auth()).text
        for secret in ['fixture-refresh','fixture-access','synthetic-client-secret','group.calendar.google.com']:
            self.assertNotIn(secret,public)

    def test_google_wrong_browser_expiry_and_cancel(self):
        params=self.begin();original=self.client.cookies.get(self.google.COOKIE)
        self.client.cookies.clear();self.client.cookies.set(self.google.COOKIE,'wrong-browser-'*4)
        self.client.get('/calendario/google/callback',params={'state':params['state'][0],'code':'code'})
        self.assertEqual(self.calls,[])
        self.client.cookies.clear();self.client.cookies.set(self.google.COOKIE,original)
        with self.google.connection() as conn: conn.execute("UPDATE calendario_google_oauth SET vence_en=now()-interval '1 second'")
        self.client.get('/calendario/google/callback',params={'state':params['state'][0],'code':'code'})
        self.assertEqual(self.calls,[])
        params=self.begin()
        self.client.get('/calendario/google/callback',params={'state':params['state'][0],'error':'access_denied'})
        self.assertEqual(self.calls,[])
        self.assertEqual(self.client.get('/perfil/calendario/google',headers=self.auth()).json()['error'],'cancelado')

    def test_google_snapshot_owner_and_duplicate_retry(self):
        self.connected()
        self.google.sync_user(1)
        event_posts=[c for c in self.calls if c[0]=='POST' and c[1].endswith('/events')]
        self.assertEqual(len(event_posts),1)
        self.assertNotIn('fixture@example',str(event_posts))
        self.assertEqual(event_posts[0][2]['data']['summary'],'Cita en NURA')
        self.reset_rate(); self.google.sync_user(1)
        self.assertEqual(len([c for c in self.calls if c[0]=='POST' and c[1].endswith('/events')]),1)
        self.assertEqual(self.client.get('/perfil/calendario/google',headers=self.auth(2)).json()['conectado'],False)

    def test_google_change_cancel_and_uncertain_insert(self):
        self.connected();self.fail_event=True
        self.assertTrue(self.google.sync_user(1).get('error'))
        event_ids=[c[2]['data']['id'] for c in self.calls if c[0]=='POST' and c[1].endswith('/events')]
        self.reset_rate();self.conflict=True;self.google.sync_user(1)
        self.assertEqual(event_ids[0],[c[2]['data']['id'] for c in self.calls if c[0]=='POST' and c[1].endswith('/events')][-1])
        with psycopg.connect(**self.config,dbname=self.names[2]) as conn:
            conn.execute("UPDATE cita SET modalidad='presencial' WHERE id_cita=1")
        self.reset_rate();self.google.sync_user(1)
        self.assertTrue(any(c[0]=='PATCH' and 'Presencial' in str(c[2]) for c in self.calls))
        with psycopg.connect(**self.config,dbname=self.names[2]) as conn:
            conn.execute("UPDATE cita SET estado='cancelada' WHERE id_cita=1")
        self.reset_rate();self.google.sync_user(1)
        self.assertTrue(any(c[0]=='DELETE' and '/events/' in c[1] for c in self.calls))
        with psycopg.connect(**self.config,dbname=self.names[2]) as conn:
            conn.execute("UPDATE cita SET estado='confirmada',modalidad='virtual' WHERE id_cita=1")

    def test_google_disconnect_invalidates_oauth_and_no_provider_calls(self):
        params=self.begin()
        self.assertEqual(self.client.delete('/perfil/calendario/google',headers=self.headers()).status_code,200)
        self.client.get('/calendario/google/callback',params={'state':params['state'][0],'code':'code'})
        self.assertEqual(self.calls,[])
        self.connected();self.calls.clear()
        self.client.delete('/perfil/calendario/google',headers=self.headers())
        self.google.sync_user(1)
        self.assertEqual(self.calls,[])

    def test_google_invalid_grant_needs_new_consent(self):
        self.connected()
        with patch.object(self.google,'provider',side_effect=self.google.ProviderFailure('reautorizar')):
            self.assertEqual(self.google.sync_user(1)['error'],'reautorizar')
        self.assertEqual(self.client.get('/perfil/calendario/google',headers=self.auth()).json()['estado'],'reautorizar')
        self.begin()
        self.assertEqual(self.client.get('/perfil/calendario/google',headers=self.auth()).json()['estado'],'sin_conectar')

    def test_google_schedule_simulation_and_rate(self):
        self.connected();self.calls.clear()
        self.assertTrue(self.google.sync_batch(True)['simulacion'])
        self.assertEqual(self.calls,[])
        self.google.sync_user(1);count=len(self.calls)
        self.assertTrue(self.google.sync_user(1)['pendientes'])
        self.assertEqual(len(self.calls),count)


if __name__=='__main__': unittest.main(defaultTest='GoogleCalendarTest')
