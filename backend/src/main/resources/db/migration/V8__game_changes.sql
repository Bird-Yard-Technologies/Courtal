-- Edits to a game, recorded so its players can be told what changed once notifications exist (E9). COURTAL-58.

CREATE TABLE game_changes (
    id         uuid PRIMARY KEY,
    game_id    uuid        NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    changed_by uuid REFERENCES users (id) ON DELETE SET NULL,
    changed_at timestamptz NOT NULL DEFAULT now(),
    kind       text        NOT NULL CHECK (kind IN ('edited', 'cancelled')),
    changes    jsonb       NOT NULL DEFAULT '{}'::jsonb -- field -> {"from": ..., "to": ...}
);

CREATE INDEX game_changes_game ON game_changes (game_id, changed_at);
