-- COURTAL-158: replacements in waves (F4). A free spot in a group's game, after its list is decided, is offered first
-- to the game's reserves, then to the group's members, then to the group's last wave. The first to take it gets it.
--
-- status: running (waves going on), no_taker (every wave passed; earlier offers can still be taken until the game
-- starts), filled (someone took it, or the spot was filled another way).

CREATE TABLE replacements (
    id           uuid PRIMARY KEY,
    game_id      uuid        NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    position_id  text REFERENCES positions (id), -- null when positions are off
    status       text        NOT NULL CHECK (status IN ('running', 'no_taker', 'filled')),
    wave         smallint    NOT NULL CHECK (wave BETWEEN 1 AND 3),
    started_at   timestamptz NOT NULL,
    next_wave_at timestamptz,                    -- null in the last wave
    filled_by    uuid REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX replacements_game ON replacements (game_id);
CREATE INDEX replacements_due ON replacements (next_wave_at) WHERE status = 'running';

-- Who a spot was offered to, and in which wave. Earlier waves keep the offer when the next wave gets it.
CREATE TABLE spot_offer_recipients (
    replacement_id uuid        NOT NULL REFERENCES replacements (id) ON DELETE CASCADE,
    user_id        uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    wave           smallint    NOT NULL CHECK (wave BETWEEN 1 AND 3),
    offered_at     timestamptz NOT NULL,
    PRIMARY KEY (replacement_id, user_id)
);

CREATE INDEX spot_offer_recipients_user ON spot_offer_recipients (user_id);
