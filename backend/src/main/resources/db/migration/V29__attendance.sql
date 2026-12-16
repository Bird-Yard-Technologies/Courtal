-- COURTAL-155: attendance next to payments (F5). From a game's start every player with a spot came, until the
-- organiser says otherwise, so only the changes are stored: a no-show or a came the organiser set, and the late
-- cancellations the backend records when a player leaves a group's game after the group's lateAfter time.
--
-- A row on a membership that is no longer accepted (status 'left') is a late leaver: they stay on the attendance and
-- cost split list with their mark. Deleting an account deletes its rows (user_id cascades); friends added by name
-- have no account, so their rows have no user.

CREATE TABLE attendance_records (
    membership_id uuid PRIMARY KEY REFERENCES memberships (id) ON DELETE CASCADE,
    game_id       uuid        NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    user_id       uuid REFERENCES users (id) ON DELETE CASCADE,
    attendance    text        NOT NULL CHECK (attendance IN ('came', 'no_show', 'late_cancel')),
    updated_at    timestamptz NOT NULL
);

CREATE INDEX attendance_records_game ON attendance_records (game_id);
CREATE INDEX attendance_records_user ON attendance_records (user_id) WHERE user_id IS NOT NULL;
