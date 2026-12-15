-- Reports, blocks and suspensions (COURTAL-170, decision D29 Q2).

-- "Report" on a player's sheet or on a chat message. The team gets each one by email; no response ever shows who
-- reported whom. Deleting an account deletes the reports it made (reporter_id cascades). Reports about a deleted
-- account are kept with reported_id null: E11-S6 has no retention rule for them yet, and its retention job will
-- delete them once it has one.
CREATE TABLE reports (
    id           uuid PRIMARY KEY,
    reporter_id  uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    reported_id  uuid REFERENCES users (id) ON DELETE SET NULL,
    message_id   uuid REFERENCES chat_messages (id) ON DELETE SET NULL, -- null for a report on a player
    message_text text,                                                  -- the message as it was when reported
    reason       text        NOT NULL CHECK (reason IN ('harassment', 'offensive', 'spam', 'other')),
    text         text CHECK (char_length(text) BETWEEN 1 AND 500),
    created_at   timestamptz NOT NULL,
    CONSTRAINT reports_not_self CHECK (reporter_id <> reported_id)
);

CREATE INDEX reports_reporter ON reports (reporter_id);
CREATE INDEX reports_reported ON reports (reported_id);

-- "Block" on a player's sheet. It works both ways for what each of the two sees (D29 Q2); only the blocker sees it in
-- their blocked list. Deleting either account deletes the block.
CREATE TABLE blocks (
    blocker_id uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    blocked_id uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL,
    PRIMARY KEY (blocker_id, blocked_id),
    CONSTRAINT blocks_not_self CHECK (blocker_id <> blocked_id)
);

-- "Who blocked me", for the checks that work both ways; the blocked list uses the primary key.
CREATE INDEX blocks_blocked ON blocks (blocked_id, blocker_id);

-- An account the team suspended: it cannot sign in and its sessions end. Lifting the suspension deletes the row.
CREATE TABLE suspensions (
    user_id      uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    note         text        NOT NULL CHECK (char_length(note) BETWEEN 1 AND 1000), -- the team's own record
    suspended_by uuid REFERENCES users (id) ON DELETE SET NULL,
    suspended_at timestamptz NOT NULL
);
