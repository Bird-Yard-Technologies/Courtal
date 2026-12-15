-- Confirming the email address (COURTAL-167, decision D29). users.email_confirmed_at is set by the emailed link, by a
-- password reset and from the start for accounts created with Google. Existing accounts start unconfirmed: no backfill.
--
-- The links work like password reset links: only a SHA-256 hash of the token is stored, a token works once, for one
-- hour. Each link keeps the address it was sent to, so a link to an address the account no longer has stops working.

ALTER TABLE users
    ADD COLUMN email_confirmed_at timestamptz;

CREATE TABLE email_confirmation_tokens (
    id         uuid PRIMARY KEY,
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    email      text        NOT NULL,
    token_hash text        NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at    timestamptz,
    CONSTRAINT email_confirmation_tokens_hash_unique UNIQUE (token_hash)
);

CREATE INDEX email_confirmation_tokens_user ON email_confirmation_tokens (user_id);
