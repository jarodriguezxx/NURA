"""Validación local de comprobantes y expiración de pagos."""
import asyncio
import unittest
from datetime import datetime, timezone
from fastapi import HTTPException

from app.pagos import DecisionPago, Tarifa, _leer_comprobante
from app.solicitudes_expiracion import expirar_pagos


class PagoValidationTests(unittest.TestCase):
    def test_tarifa_y_decision_tienen_limites(self):
        self.assertEqual(Tarifa(precio_centavos=0).precio_centavos, 0)
        self.assertEqual(Tarifa(precio_centavos=99_999_999).precio_centavos, 99_999_999)
        for amount in (-1, 100_000_000):
            with self.subTest(amount=amount), self.assertRaises(ValueError):
                Tarifa(precio_centavos=amount)
        with self.assertRaises(ValueError):
            DecisionPago(accion="pedir_otro", version=0)

    def test_comprobante_valida_firma_extension_mime_y_limite(self):
        class Archivo:
            def __init__(self, name, mime, content):
                self.filename = name
                self.content_type = mime
                self.content = content

            async def read(self, limit):
                return self.content[:limit]

        async def read(name, mime, content):
            file = Archivo(name, mime, content)
            return await _leer_comprobante(file)

        valid = asyncio.run(read("transferencia.PDF", "application/pdf", b"%PDF-sintetico"))
        self.assertEqual(valid[:2], ("transferencia.PDF", "application/pdf"))
        for args, status in (
            (("recibo.png", "image/png", b"no es png"), 422),
            (("recibo.exe", "application/octet-stream", b"MZ"), 422),
            (("recibo.jpg", "image/png", b"\xff\xd8\xff"), 422),
            (("recibo.png", "image/png", b"\x89PNG\r\n\x1a\n" + b"x" * (10 * 1024 * 1024 + 1)), 413),
        ):
            with self.subTest(args=args[:2]), self.assertRaises(HTTPException) as error:
                asyncio.run(read(*args))
            self.assertEqual(error.exception.status_code, status)


class PaymentExpiryTests(unittest.TestCase):
    def test_expiracion_cancela_solo_pagos_vencidos_y_ocupa_indice(self):
        class Result:
            def scalars(self):
                return self

            def all(self):
                return [14, 15]

        class Database:
            def __init__(self):
                self.query = ""
                self.params = None

            async def execute(self, query, params):
                self.query, self.params = str(query), params
                return Result()

        db = Database()
        now = datetime(2030, 1, 1, tzinfo=timezone.utc)
        self.assertEqual(asyncio.run(expirar_pagos(db, now)), [14, 15])
        self.assertIn("estado='pendiente_pago'", db.query)
        self.assertIn("estado_pago='cancelado'", db.query)
        self.assertIn("FOR UPDATE SKIP LOCKED", db.query)
        self.assertEqual(db.params["ahora"], now)
        with self.assertRaises(ValueError):
            asyncio.run(expirar_pagos(db, datetime(2030, 1, 1)))


if __name__ == "__main__":
    unittest.main()
