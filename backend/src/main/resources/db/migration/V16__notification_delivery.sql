-- COURTAL-79: notifications also reach people by email and browser push.

-- Which types go by email and push. Only changed types have a row; the others use the defaults in code
-- (NotificationSettings).
CREATE TABLE notification_settings (
    user_id uuid    NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    type    text    NOT NULL CHECK (type IN ('join_request', 'request_accepted', 'request_declined', 'game_changed',
                                             'game_cancelled', 'chat_message', 'match_found', 'payment_request',
                                             'payment_reminder', 'next_occurrence')),
    email   boolean NOT NULL,
    push    boolean NOT NULL,
    PRIMARY KEY (user_id, type)
);

-- The browsers that receive someone's push. One endpoint belongs to one person: the newest sign-in in that browser.
CREATE TABLE push_subscriptions (
    id           uuid PRIMARY KEY,
    user_id      uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    endpoint     text        NOT NULL UNIQUE,
    p256dh       text        NOT NULL,
    auth         text        NOT NULL,
    created_at   timestamptz NOT NULL,
    last_sent_at timestamptz
);

CREATE INDEX push_subscriptions_user ON push_subscriptions (user_id);

-- Emails and pushes still to send. A row is deleted once sent. At most one waiting row per notification and channel,
-- so a burst of updates sends one push with the latest text.
CREATE TABLE notification_deliveries (
    id              uuid PRIMARY KEY,
    notification_id uuid        NOT NULL REFERENCES notifications (id) ON DELETE CASCADE,
    channel         text        NOT NULL CHECK (channel IN ('email', 'push')),
    attempts        integer     NOT NULL DEFAULT 0,
    due_at          timestamptz NOT NULL,
    created_at      timestamptz NOT NULL,
    UNIQUE (notification_id, channel)
);

CREATE INDEX notification_deliveries_due ON notification_deliveries (due_at);
