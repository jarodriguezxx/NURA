"""Groq inference: fixed HTTPS endpoint, bounded messages and no automatic retries."""
import http.client
import json
import os
import ssl

import certifi
from fastapi import HTTPException

DEFAULT_MODEL = 'openai/gpt-oss-20b'
MODELS = {DEFAULT_MODEL, 'openai/gpt-oss-120b'}
MAX_RESPONSE = 65536


def generate_groq(messages, max_chars):
    key = os.getenv('GROQ_API_KEY', '').strip()
    model = os.getenv('GROQ_MODEL', DEFAULT_MODEL).strip()
    if not key or any(c.isspace() for c in key):
        raise HTTPException(503, 'El resumen con IA no está disponible. Solicita revisar su configuración.')
    if model not in MODELS:
        raise HTTPException(503, 'El modelo de resumen con IA no está configurado correctamente.')
    conn = http.client.HTTPSConnection('api.groq.com', timeout=40,
                                      context=ssl.create_default_context(cafile=certifi.where()))
    payload = {'model': model, 'messages': messages, 'stream': False,
               'temperature': 0.2, 'max_completion_tokens': 1200,
               'reasoning_effort': 'low', 'include_reasoning': False}
    try:
        conn.request('POST', '/openai/v1/chat/completions',
                     json.dumps(payload, ensure_ascii=False).encode('utf-8'),
                     {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
        response = conn.getresponse()
        if response.status == 429:
            raise HTTPException(429, 'Se alcanzó el límite de uso de la IA. Intenta más tarde.',
                                headers={'Retry-After': '60'})
        if response.status in (401, 403):
            raise HTTPException(503, 'El servicio de IA necesita revisar su clave o permisos. Contacta a soporte.')
        if response.status in (400, 404):
            raise HTTPException(503, 'El modelo de IA no está disponible. Solicita revisar su configuración.')
        if response.status != 200:
            raise HTTPException(503, 'El servicio de IA no está disponible por el momento. Intenta más tarde.')
        raw = response.read(MAX_RESPONSE + 1)
        if len(raw) > MAX_RESPONSE:
            raise ValueError('Oversized response')
        result = json.loads(raw)
        if not isinstance(result, dict) or not isinstance(result.get('choices'), list):
            raise ValueError('Invalid response')
        choice = result['choices'][0]
        if not isinstance(choice, dict) or not isinstance(choice.get('message'), dict):
            raise ValueError('Invalid choice')
        draft = choice['message']['content']
        if (choice.get('finish_reason') != 'stop' or not isinstance(draft, str)
                or not draft.strip() or len(draft.strip()) > max_chars):
            raise ValueError('Incomplete draft')
        return draft.strip()
    except TimeoutError:
        raise HTTPException(504, 'La IA tardó demasiado. Intenta de nuevo con un periodo más corto.') from None
    except (OSError, http.client.HTTPException):
        raise HTTPException(503, 'No se pudo conectar con el servicio de IA. Intenta más tarde.') from None
    except (ValueError, TypeError, KeyError, IndexError):
        raise HTTPException(502, 'La IA no devolvió un resumen completo. Intenta de nuevo.') from None
    finally:
        conn.close()
