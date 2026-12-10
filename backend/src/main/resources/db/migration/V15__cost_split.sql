-- The cost split and payment requests (COURTAL-93). Decision D9: Courtal never moves money; it works out each share,
-- sends requests and keeps the Paid marks the organiser sets by hand (memberships.paid).

ALTER TABLE games
    ADD COLUMN payment_details          text CHECK (char_length(payment_details) <= 200), -- Revolut link or IBAN
    ADD COLUMN payment_requests_sent_at timestamptz,
    ADD CONSTRAINT games_payment_method CHECK (payment_method IS NULL OR payment_method IN ('revolut', 'transfer', 'cash'));

-- One request per player who has an account, with the amount it asked for.
CREATE TABLE payment_requests (
    membership_id uuid PRIMARY KEY REFERENCES memberships (id) ON DELETE CASCADE,
    game_id       uuid        NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    user_id       uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    amount_ron    integer     NOT NULL CHECK (amount_ron > 0),
    method        text        NOT NULL CHECK (method IN ('revolut', 'transfer', 'cash')),
    requested_at  timestamptz NOT NULL,
    reminded_at   timestamptz
);

CREATE INDEX payment_requests_user ON payment_requests (user_id, game_id);

-- The chat says when requests and reminders go out.
ALTER TABLE chat_messages DROP CONSTRAINT chat_messages_system_key_check;
ALTER TABLE chat_messages
    ADD CONSTRAINT chat_messages_system_key_check
        CHECK (system_key IN ('chat_opened', 'payment_requested', 'payment_reminder'));
