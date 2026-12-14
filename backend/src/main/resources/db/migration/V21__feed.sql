-- The Home feed (COURTAL-95, decision D10): achievements, that is badges people earned, and who cheered them.
-- Events and news come later and get their own kinds.

CREATE TABLE feed_items (
    id         uuid PRIMARY KEY,
    kind       text        NOT NULL CHECK (kind IN ('achievement')),
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    badge_id   text        NOT NULL REFERENCES badges (id) ON DELETE CASCADE,
    -- The finished game that earned it, for the sport and the "Tennis doubles at Clujana" line. Empty for badges
    -- earned before the feed existed, or when the game is gone.
    game_id    uuid        REFERENCES games (id) ON DELETE SET NULL,
    sport_id   text        REFERENCES sports (id),
    created_at timestamptz NOT NULL,
    CONSTRAINT feed_items_one_per_badge UNIQUE (user_id, badge_id)
);

CREATE INDEX feed_items_by_person ON feed_items (user_id, created_at DESC, id DESC);

CREATE TABLE feed_cheers (
    item_id    uuid        NOT NULL REFERENCES feed_items (id) ON DELETE CASCADE,
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL,
    PRIMARY KEY (item_id, user_id)
);

-- Badges already earned show in the feed too, without a game or sport.
INSERT INTO feed_items (id, kind, user_id, badge_id, created_at)
SELECT gen_random_uuid(), 'achievement', user_id, badge_id, earned_at
FROM user_badges
WHERE earned_at IS NOT NULL;
