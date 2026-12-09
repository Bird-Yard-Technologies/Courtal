-- Each person's progress towards the seed's badges and when they earned them (COURTAL-89). Rows appear once a
-- finished game moves a badge; no row means no progress yet.

CREATE TABLE user_badges (
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    badge_id   text        NOT NULL REFERENCES badges (id) ON DELETE CASCADE,
    progress   integer     NOT NULL CHECK (progress >= 0),
    earned_at  timestamptz,
    updated_at timestamptz NOT NULL,
    PRIMARY KEY (user_id, badge_id)
);
