-- The in-app notifications list (COURTAL-78). One row per person and thing that happened; bursts of the same kind
-- about the same game or chat are grouped into the unread row while it stays unread.

CREATE TABLE notifications (
    id         uuid PRIMARY KEY,
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    type       text        NOT NULL CHECK (type IN ('join_request', 'request_accepted', 'request_declined',
                                                    'game_changed', 'game_cancelled', 'chat_message', 'match_found',
                                                    'payment_request', 'payment_reminder', 'next_occurrence')),
    text       text        NOT NULL, -- in the user's language when written (D4)
    game_id    uuid REFERENCES games (id) ON DELETE CASCADE,
    chat_id    uuid,                 -- the group chat, once it exists (E5)
    group_key  text        NOT NULL, -- what bursts are grouped by, for example the game id
    count      integer     NOT NULL DEFAULT 1 CHECK (count > 0),
    read_at    timestamptz,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
);

-- The list, newest activity first, and the unread count.
CREATE INDEX notifications_list ON notifications (user_id, updated_at DESC, id DESC);
-- At most one unread row per person, type and group: the one a burst updates.
CREATE UNIQUE INDEX notifications_one_unread_group
    ON notifications (user_id, type, group_key) WHERE read_at IS NULL;
