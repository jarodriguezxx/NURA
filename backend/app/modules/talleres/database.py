"""PostgreSQL access for the workshops tables.

The workshops tables live in the same database as the accounts (public.usuario) so the
foreign keys to patients and specialists resolve in a single connection. Credentials are
read from the environment, never from source.
"""
from ..autenticacion.database import connection

__all__ = ["connection"]
