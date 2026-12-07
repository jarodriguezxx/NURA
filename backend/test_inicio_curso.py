"""Regresion del inicio del curso: no usa base de datos ni Google."""
import unittest
from datetime import date
from fastapi import HTTPException
from app.modules.talleres.schemas import TallerCreate
from app.modules.talleres.service import _preparar_programa

class InicioCurso(unittest.TestCase):
    def programa(self, **campos):
        return TallerCreate(nombre='Curso prueba', cupo_maximo=10,
            calendario=[{'fecha':'2026-12-15','modalidad':'En línea'}], **campos).model_dump()

    def test_no_permite_activar_confirmacion_automatica(self):
        campos=self.programa(confirmacion_automatica=True,precio_centavos=10000)
        _preparar_programa(campos)
        self.assertFalse(campos['confirmacion_automatica'])

    def test_conserva_inicio_distinto_de_primera_sesion(self):
        campos=self.programa(fecha_inicio='2026-12-10')
        _preparar_programa(campos)
        self.assertEqual(campos['fecha_inicio'],date(2026,12,10))
        self.assertEqual(campos['fecha_fin'],date(2026,12,15))

    def test_editar_sesiones_no_reemplaza_inicio_guardado(self):
        actual=self.programa(fecha_inicio='2026-12-10')
        cambios={'calendario':[{'fecha':date(2026,12,20),'modalidad':'En línea'}]}
        _preparar_programa(cambios,actual)
        self.assertEqual(cambios['fecha_inicio'],date(2026,12,10))
        self.assertEqual(cambios['fecha_fin'],date(2026,12,20))

    def test_inicio_posterior_a_sesion_se_rechaza(self):
        with self.assertRaises(HTTPException) as error:
            _preparar_programa(self.programa(fecha_inicio='2026-12-16'))
        self.assertEqual(error.exception.status_code,422)

    def test_pago_no_puede_terminar_despues_del_inicio(self):
        campos=self.programa(fecha_inicio='2026-12-10',precio_centavos=10000,
            fecha_pago_inicio='2026-12-01',fecha_pago_fin='2026-12-12')
        with self.assertRaises(HTTPException) as error:
            _preparar_programa(campos)
        self.assertEqual(error.exception.status_code,422)

    def test_cliente_anterior_sin_inicio_explicito(self):
        campos=self.programa()
        _preparar_programa(campos)
        self.assertEqual(campos['fecha_inicio'],date(2026,12,15))

    def test_pago_puede_cerrar_el_dia_de_inicio(self):
        campos=self.programa(fecha_inicio='2026-12-10',precio_centavos=10000,
            fecha_pago_inicio='2026-12-01',fecha_pago_fin='2026-12-10')
        _preparar_programa(campos)
        self.assertEqual(campos['fecha_inicio'],date(2026,12,10))

if __name__=='__main__': unittest.main()
