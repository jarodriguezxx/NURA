-- Active web sessions use opaque HttpOnly refresh credentials; the JWT stays in memory.
BEGIN;
CREATE TABLE IF NOT EXISTS public.auth_session (
    session_id uuid PRIMARY KEY,
    cookie_hash char(64) NOT NULL UNIQUE,
    account_type text NOT NULL CHECK (account_type IN ('usuario', 'admin')),
    account_id integer NOT NULL CHECK (account_id > 0),
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    last_activity_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS auth_session_account_active
    ON public.auth_session(account_type, account_id, last_activity_at DESC)
    WHERE revoked_at IS NULL;
COMMIT;
