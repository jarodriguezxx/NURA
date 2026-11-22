"""Bounded cloud inference; no real provider calls or patient data."""
import json
import os
import unittest
from unittest.mock import Mock, patch
from fastapi import HTTPException
from app.modules.paciente import summary, summary_cloud


class CloudSummaryTest(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {
            'AI_SUMMARY_ENABLED': 'true', 'AI_SUMMARY_PROVIDER': 'groq',
            'GROQ_API_KEY': 'fake-private-key', 'GROQ_MODEL': 'openai/gpt-oss-20b'})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.conn = Mock()
        self.response = self.conn.getresponse.return_value
        self.response.status = 200
        self.reply({'choices': [{'finish_reason': 'stop', 'message': {'content': ' Borrador ficticio. '}}]})
        self.transport = patch.object(summary_cloud.http.client, 'HTTPSConnection', return_value=self.conn)
        self.factory = self.transport.start()
        self.addCleanup(self.transport.stop)

    def reply(self, value):
        self.response.read.return_value = json.dumps(value).encode()

    def generate(self):
        return summary.generate_summary([{'tipo': 'diario', 'texto': 'Dato ficticio.'}], 'general', '')

    def test_fixed_https_endpoint_and_bounded_payload(self):
        self.assertEqual(self.generate(), 'Borrador ficticio.')
        args, kwargs = self.factory.call_args
        self.assertEqual(args, ('api.groq.com',))
        self.assertEqual(kwargs['timeout'], 40)
        method, path, body, headers = self.conn.request.call_args.args
        self.assertEqual((method, path), ('POST', '/openai/v1/chat/completions'))
        data = json.loads(body)
        self.assertFalse(data['stream'])
        self.assertFalse(data['include_reasoning'])
        self.assertEqual(data['max_completion_tokens'], 1200)
        self.assertEqual(headers['Authorization'], 'Bearer fake-private-key')
        self.assertNotIn('fake-private-key', body.decode())
        self.assertEqual(self.response.read.call_args.args, (65537,))
        self.conn.close.assert_called_once()

    def test_configuration_fails_closed(self):
        for provider, key in [('groq', ''), ('unknown', 'fake')]:
            with self.subTest(provider=provider), patch.dict(os.environ, AI_SUMMARY_PROVIDER=provider, GROQ_API_KEY=key):
                self.assertFalse(summary.summary_enabled())
        with patch.dict(os.environ, AI_SUMMARY_ENABLED='false'):
            self.assertFalse(summary.summary_enabled())

    def test_missing_key_and_invalid_model_do_not_call_provider(self):
        for values in [{'GROQ_API_KEY': ''}, {'GROQ_API_KEY': 'bad\nkey'}, {'GROQ_MODEL': 'https://other.invalid'}]:
            with self.subTest(values=values), patch.dict(os.environ, values):
                with self.assertRaises(HTTPException) as failure:
                    self.generate()
                self.assertEqual(failure.exception.status_code, 503)
        self.factory.assert_not_called()

    def test_http_errors_sanitized_no_retry(self):
        for status, expected in [(401,503),(403,503),(404,503),(400,503),(429,429),(500,503),(302,503)]:
            with self.subTest(status=status):
                self.conn.request.reset_mock()
                self.response.read.reset_mock()
                self.response.status = status
                with self.assertRaises(HTTPException) as failure:
                    self.generate()
                self.assertEqual(failure.exception.status_code, expected)
                self.assertNotIn('fake-private-key', failure.exception.detail)
                self.conn.request.assert_called_once()
                self.response.read.assert_not_called()

    def test_malformed_empty_and_truncated_responses_rejected(self):
        for value in [None, [], {}, {'choices': []}, {'choices': [None]},
                      {'choices': [{'message': {'content': ''}, 'finish_reason': 'stop'}]},
                      {'choices': [{'message': {'content': 'Incomplete'}, 'finish_reason': 'length'}]},
                      {'choices': [{'message': {'content': 'x'*4001}, 'finish_reason': 'stop'}]}]:
            with self.subTest(value_type=type(value).__name__):
                self.reply(value)
                with self.assertRaises(HTTPException) as failure:
                    self.generate()
                self.assertEqual(failure.exception.status_code, 502)
        self.response.read.return_value = b'x'*65537
        with self.assertRaises(HTTPException):
            self.generate()
        self.response.read.return_value = b'not json'
        with self.assertRaises(HTTPException):
            self.generate()

    def test_network_error_releases_slot_without_local_fallback(self):
        for error, expected in [(TimeoutError(),504),(OSError(),503)]:
            with self.subTest(error=type(error).__name__):
                self.conn.request.side_effect = error
                with self.assertRaises(HTTPException) as failure:
                    self.generate()
                self.assertEqual(failure.exception.status_code, expected)
        self.conn.request.side_effect = None
        self.assertEqual(self.generate(), 'Borrador ficticio.')

    def test_concurrent_generation_does_not_call_provider(self):
        summary._SLOT.acquire()
        try:
            with self.assertRaises(HTTPException) as failure:
                self.generate()
            self.assertEqual(failure.exception.status_code, 429)
            self.factory.assert_not_called()
        finally:
            summary._SLOT.release()

    def test_input_names_contacts_removed(self):
        text = summary.redact_note('Paciente Ficticia contacto a@example.invalid 3111380611', ['Paciente Ficticia'])
        self.assertNotIn('Paciente Ficticia', text)
        self.assertNotIn('a@example.invalid', text)
        self.assertNotIn('3111380611', text)

    def test_local_mode_keeps_ollama_path(self):
        with patch.dict(os.environ, AI_SUMMARY_PROVIDER='ollama', OLLAMA_BASE_URL='http://127.0.0.1:11434', OLLAMA_MODEL='qwen3:4b'):
            with patch.object(summary.http.client, 'HTTPConnection') as local:
                local.return_value.getresponse.return_value.status = 200
                local.return_value.getresponse.return_value.read.return_value = b'{"message":{"content":"Local"}}'
                self.assertTrue(summary.summary_enabled())
                self.assertEqual(self.generate(), 'Local')
        self.factory.assert_not_called()


if __name__ == '__main__':
    unittest.main()
