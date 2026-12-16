-- COURTAL-156: sign-up with deadlines for the games of a group (F3). Members sign up, say "Not this week" or leave;
-- the list is decided at the game's closesAt.
--
-- A member's place in a game is a membership like any other, with three more statuses:
-- - signed_up: signed up, waiting for the list to be decided;
-- - reserve: among the reserves, in reserve_rank order (per position, with positions on);
-- - declined_week: said "Not this week", or left from signed_up or reserve (signed_up_at stays set then).
-- A member who leaves with a spot becomes 'left', as in any game, so attendance and the cost split keep them as a late
-- leaver; in a group's game that reads as declined_week. Members who have not answered have no membership yet.

ALTER TABLE memberships DROP CONSTRAINT memberships_status_check;
ALTER TABLE memberships
    ADD CONSTRAINT memberships_status_check
        CHECK (status IN ('requested', 'accepted', 'declined', 'removed', 'left', 'signed_up', 'reserve',
                          'declined_week'));

ALTER TABLE memberships DROP CONSTRAINT memberships_source_check;
ALTER TABLE memberships
    ADD CONSTRAINT memberships_source_check
        CHECK (source IN ('organiser', 'added_by_organiser', 'invite_link', 'public_list', 'group_sign_up'));

ALTER TABLE memberships ADD COLUMN signed_up_at timestamptz; -- when the member signed up; null for "Not this week"
ALTER TABLE memberships
    ADD COLUMN sign_up_reason text CHECK (sign_up_reason IN ('organiser', 'priority_group', 'sign_up_order',
                                                             'sat_out_last_time', 'most_reliable',
                                                             'cancelled_late_last_time', 'no_subgroup',
                                                             'signed_up_after_close', 'moved_by_organiser',
                                                             'took_offered_spot', 'joined_from_link'));
ALTER TABLE memberships ADD COLUMN reserve_rank integer; -- the order among the reserves; smaller goes first
ALTER TABLE memberships ADD COLUMN left_at timestamptz;   -- when the member left or said no after signing up

-- One place per person and game: a spot, a request, a sign-up or an answer.
DROP INDEX memberships_one_active_per_user;
CREATE UNIQUE INDEX memberships_one_active_per_user
    ON memberships (game_id, user_id)
    WHERE user_id IS NOT NULL AND status IN ('requested', 'accepted', 'signed_up', 'reserve', 'declined_week');

-- The three times of a group's game, from the group's settings when the game was created or last moved, and when
-- the job took the steps. Settings changed later apply to games whose sign-up has not opened yet.
ALTER TABLE games ADD COLUMN sign_up_opens_at timestamptz;
ALTER TABLE games ADD COLUMN sign_up_closes_at timestamptz;
ALTER TABLE games ADD COLUMN sign_up_late_after timestamptz;
ALTER TABLE games ADD COLUMN sign_up_opened_at timestamptz;  -- members were told sign-up is open
ALTER TABLE games ADD COLUMN sign_up_decided_at timestamptz; -- the list was decided

CREATE INDEX games_sign_up_due ON games (sign_up_opens_at)
    WHERE group_id IS NOT NULL AND status = 'scheduled' AND sign_up_decided_at IS NULL;

-- Group games created before this change: their times from the group's settings, and their steps taken, so nobody is
-- told about a game that already has its players.
UPDATE games g
SET sign_up_opens_at   = ((g.starts_at AT TIME ZONE 'Europe/Bucharest')::date - gr.opens_days_before
                             + gr.opens_time) AT TIME ZONE 'Europe/Bucharest',
    sign_up_closes_at  = ((g.starts_at AT TIME ZONE 'Europe/Bucharest')::date - gr.closes_days_before
                             + gr.closes_time) AT TIME ZONE 'Europe/Bucharest',
    sign_up_late_after = ((g.starts_at AT TIME ZONE 'Europe/Bucharest')::date - gr.late_days_before
                             + gr.late_time) AT TIME ZONE 'Europe/Bucharest',
    sign_up_opened_at  = now(),
    sign_up_decided_at = now()
FROM groups gr
WHERE g.group_id = gr.id AND g.starts_at IS NOT NULL;
