"""Reglas temporales y SQL de pagos sobre PostgreSQL desechable."""
import io
import os
import unittest
from contextlib import contextmanager
from datetime import date, datetime, time, timedelta, timezone
from unittest.mock import patch

import psycopg
from psycopg.rows import dict_row
from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers
from app.modules.talleres.plazos import cierre_curso, periodo_pago, ZONA_CURSO, PLAZO_RESERVA_SQL
from app.modules.talleres.service import ESTADO_SOLICITUD, OCUPA_CUPO, _preparar_programa
from app.modules.talleres.schemas import TallerCreate
from app.modules.actividades import pagos
from test_postgres_cluster import isolated_postgres

class Clock:
    def __init__(self,now):self.now=now
    def execute(self,*args):return self
    def fetchone(self):return {'ahora':self.now}

class PlazosCurso(unittest.TestCase):
    def curso(self,**kwargs):
        return dict(tipo_programa='Curso',fecha_inicio=date(2027,1,10),hora_inicio=time(17),**kwargs)
    def test_17_horas_cierra_a_las_15_de_mazatlan(self):
        self.assertEqual(cierre_curso(self.curso()),datetime(2027,1,10,22,tzinfo=timezone.utc))
    def test_inicio_a_la_una_cierra_el_dia_anterior(self):
        c=self.curso();c['hora_inicio']=time(1)
        self.assertEqual(cierre_curso(c).astimezone(ZONA_CURSO),datetime(2027,1,9,23,tzinfo=ZONA_CURSO))
    def test_sin_hora_y_otro_tipo_conservan_legado(self):
        c=self.curso();c['hora_inicio']=None
        self.assertIsNone(cierre_curso(c));c['tipo_programa']='Taller';c['hora_inicio']=time(17)
        self.assertIsNone(cierre_curso(c))
    def test_periodo_inclusivo_se_acorta_al_inicio_menos_dos_horas(self):
        c=self.curso(fecha_pago_inicio=date(2027,1,1),fecha_pago_fin=date(2027,1,10))
        _,fin=periodo_pago(Clock(datetime(2027,1,9,tzinfo=timezone.utc)),c)
        self.assertEqual(fin,cierre_curso(c))
    def test_fecha_limite_anterior_se_respeta(self):
        c=self.curso(fecha_pago_inicio=date(2027,1,1),fecha_pago_fin=date(2027,1,8))
        _,fin=periodo_pago(Clock(datetime(2027,1,2,tzinfo=timezone.utc)),c)
        self.assertEqual(fin,datetime(2027,1,9,7,tzinfo=timezone.utc))
    def test_cierre_exacto_y_despues_rechazados(self):
        c=self.curso()
        for offset in [0,1]:
            with self.assertRaises(HTTPException) as err:
                periodo_pago(Clock(cierre_curso(c)+timedelta(seconds=offset)),c)
            self.assertEqual(err.exception.status_code,409)
        self.assertEqual(periodo_pago(Clock(cierre_curso(c)-timedelta(seconds=1)),c)[1],cierre_curso(c))
    def test_hora_se_guarda_y_sesion_anterior_se_rechaza(self):
        c=TallerCreate(nombre='Curso prueba',cupo_maximo=10,fecha_inicio='2027-01-10',hora_inicio='17:00',calendario=[{'fecha':'2027-01-10','hora':'16:00','modalidad':'En línea'}]).model_dump()
        with self.assertRaises(HTTPException):_preparar_programa(c)
        c['calendario'][0]['hora']=time(17);_preparar_programa(c)
        self.assertEqual(c['hora_inicio'],time(17))
    def test_apertura_despues_del_cierre_no_se_acepta(self):
        c=TallerCreate(nombre='Curso prueba',cupo_maximo=10,fecha_inicio='2027-01-10',hora_inicio='01:00',precio_centavos=10000,fecha_pago_inicio='2027-01-10',fecha_pago_fin='2027-01-10',calendario=[{'fecha':'2027-01-11','modalidad':'En línea'}]).model_dump()
        with self.assertRaises(HTTPException):_preparar_programa(c)

@unittest.skipUnless(os.getenv('NURA_TEST_POSTGRES_BIN'),'Requiere PostgreSQL temporal opt-in')
class PagosCursoPostgres(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cluster=isolated_postgres();cls.params=cls.cluster.__enter__()
        with psycopg.connect(**cls.params,dbname='postgres',autocommit=True) as c:
            c.execute('''CREATE TABLE taller(id_taller int PRIMARY KEY,creada_por int,tipo_programa text,fecha_inicio date,hora_inicio time);
            CREATE TABLE especialistas(id_especialista int,id_usuario int);
            CREATE TABLE cuenta_transferencia_especialista(id_especialista int,banco text,titular text,clabe text,actualizada_en timestamptz);
            CREATE TABLE taller_inscripcion(id_inscripcion int PRIMARY KEY,id_taller int,id_paciente int,estado text,inscrita_por int,inscrita_en timestamptz DEFAULT now(),reserva_pago_hasta timestamptz,pago_desde timestamptz,precio_reservado_centavos int,comprobante_nombre text,comprobante_mime text,comprobante_archivo bytea,comprobante_motivo text,comprobante_en timestamptz,comprobante_version int DEFAULT 0,comprobante_estado text,transferencia_banco text,transferencia_titular text,transferencia_clabe text,transferencia_actualizada_en timestamptz)''')
    @classmethod
    def tearDownClass(cls):cls.cluster.__exit__(None,None,None)
    @contextmanager
    def conn(self):
        with psycopg.connect(**self.params,dbname='postgres',row_factory=dict_row) as c:yield c
    def setUp(self):
        self.start=(datetime.now(ZONA_CURSO)+timedelta(hours=3)).replace(microsecond=0)
        with self.conn() as c:
            c.execute('TRUNCATE taller,taller_inscripcion,especialistas,cuenta_transferencia_especialista')
            c.execute("INSERT INTO taller VALUES(1,2,'Curso',%s,%s)",(self.start.date(),self.start.time()))
            c.execute("INSERT INTO taller_inscripcion(id_inscripcion,id_taller,id_paciente,estado,inscrita_por,reserva_pago_hasta,precio_reservado_centavos) VALUES(1,1,3,'Pendiente',2,now()+interval '2 days',10000)")
        self.taller=dict(id_taller=1,creada_por=2,tipo_programa='Curso',fecha_inicio=self.start.date(),hora_inicio=self.start.time())
    def archivo(self):return UploadFile(io.BytesIO(b'%PDF-1.4 prueba'),filename='prueba.pdf',headers=Headers({'content-type':'application/pdf'}))
    def cerrar(self):
        self.start=datetime.now(ZONA_CURSO)-timedelta(hours=1)
        self.taller.update(fecha_inicio=self.start.date(),hora_inicio=self.start.time())
        with self.conn() as c:c.execute('UPDATE taller SET fecha_inicio=%s,hora_inicio=%s',(self.start.date(),self.start.time()))
    def test_reserva_anterior_expone_tope_y_pago_cerrado_libera_cupo(self):
        with self.conn() as c:
            p=pagos._buscar_pago(c,1,3)
            self.assertEqual(p['reserva_pago_hasta'],cierre_curso(self.taller));self.assertTrue(p['pago_abierto'])
        self.cerrar()
        with self.conn() as c:
            p=pagos._buscar_pago(c,1,3);self.assertEqual(p['solicitud'],'Reserva vencida');self.assertFalse(p['pago_abierto'])
            self.assertFalse(c.execute(f'SELECT {OCUPA_CUPO} AS ocupa FROM taller_inscripcion i').fetchone()['ocupa'])
    def test_adjunto_en_plazo_queda_en_revision_y_no_se_pierde_al_cerrar(self):
        with patch.object(pagos,'connection',self.conn),patch.object(pagos,'_buscar_taller',return_value=self.taller),patch.object(pagos,'_paciente',return_value={'id_usuario':3}):
            r=pagos.adjuntar_comprobante(None,1,self.archivo());self.assertEqual(r['solicitud'],'Pago en revisión')
        self.cerrar()
        with self.conn() as c:
            p=pagos._buscar_pago(c,1,3);self.assertEqual(p['solicitud'],'Pago en revisión')
            self.assertTrue(c.execute(f'SELECT {OCUPA_CUPO} AS ocupa FROM taller_inscripcion i').fetchone()['ocupa'])
        with patch.object(pagos,'connection',self.conn),patch.object(pagos,'_buscar_taller',return_value=self.taller),patch.object(pagos,'_especialista',return_value={'id_usuario':2}),patch.object(pagos,'_regenerar_dossier'):
            self.assertEqual(pagos.resolver_pago(None,1,3,pagos.DecisionPago(accion='confirmar',version=1))['solicitud'],'Aceptada')
    def test_no_admite_subida_despues_del_cierre(self):
        self.cerrar()
        with patch.object(pagos,'connection',self.conn),patch.object(pagos,'_buscar_taller',return_value=self.taller),patch.object(pagos,'_paciente',return_value={'id_usuario':3}):
            with self.assertRaises(HTTPException) as e:pagos.adjuntar_comprobante(None,1,self.archivo())
            self.assertEqual(e.exception.status_code,409)
    def test_pedir_reemplazo_no_reabre_despues_del_cierre(self):
        with self.conn() as c:c.execute("UPDATE taller_inscripcion SET comprobante_estado='revision',comprobante_version=1")
        self.cerrar()
        with patch.object(pagos,'connection',self.conn),patch.object(pagos,'_buscar_taller',return_value=self.taller),patch.object(pagos,'_especialista',return_value={'id_usuario':2}),patch.object(pagos,'_regenerar_dossier'):
            r=pagos.resolver_pago(None,1,3,pagos.DecisionPago(accion='pedir_otro',version=1,motivo='Archivo ilegible'))
            self.assertEqual(r['solicitud'],'Reserva vencida')

if __name__=='__main__':unittest.main()
