-- COURTAL-154: permanent groups (decision D12, F1). A group keeps the people an organiser plays with every week, its
-- link and its sign-up settings. Games and series can belong to one group of the same sport and organiser.
--
-- Deletion:
-- - deleting a group deletes its memberships and the notifications about it. Its games stay as ordinary games of
--   their organiser (group_id becomes null), and the service ends its series before deleting it;
-- - deleting an account deletes its memberships, and the groups it organises with them. Their series lose their
--   organiser too, so the series job ends them (GameSeries.createDue), and their games stay.

CREATE TABLE groups (
    id                     uuid PRIMARY KEY,
    organiser_id           uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name                   text        NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
    sport_id               text        NOT NULL REFERENCES sports (id),
    city_id                text        NOT NULL REFERENCES cities (id),
    invite_code            text        NOT NULL UNIQUE, -- the group link's code, courtal.app/j/{code}
    link_join              text        NOT NULL CHECK (link_join IN ('instant', 'approval')),
    -- The sign-up settings (SignUpSettings in the contract). Applied by COURTAL-156 and 157.
    sign_up_rule           text        NOT NULL CHECK (sign_up_rule IN ('first_come', 'rotation', 'sat_out_first',
                                                                        'reliable_first', 'organiser_picks')),
    last_after_late_cancel boolean     NOT NULL,
    subgroup_count         smallint    CHECK (subgroup_count BETWEEN 2 AND 4), -- rotation only
    opens_days_before      smallint    NOT NULL CHECK (opens_days_before BETWEEN 0 AND 2),
    opens_time             time        NOT NULL, -- local time in Cluj
    closes_days_before     smallint    NOT NULL CHECK (closes_days_before BETWEEN 0 AND 2),
    closes_time            time        NOT NULL,
    late_days_before       smallint    NOT NULL CHECK (late_days_before BETWEEN 0 AND 2),
    late_time              time        NOT NULL,
    wave_minutes           smallint    NOT NULL CHECK (wave_minutes IN (30, 60, 120)),
    last_wave              text        NOT NULL CHECK (last_wave IN ('nobody', 'other_group', 'everyone')),
    last_wave_group_id     uuid REFERENCES groups (id) ON DELETE SET NULL, -- with last_wave = 'other_group'
    created_at             timestamptz NOT NULL,
    updated_at             timestamptz NOT NULL,
    CONSTRAINT groups_subgroups_for_rotation CHECK ((sign_up_rule = 'rotation') = (subgroup_count IS NOT NULL))
);

CREATE INDEX groups_organiser ON groups (organiser_id);

-- One row per person and group: the organiser and the members, the requests from the link and the invitations from
-- "people you played with". A declined request or a removed member stays, so asking again through the link is
-- refused (request-declined). Leaving, cancelling a request and declining an invitation delete the row.
CREATE TABLE group_members (
    id         uuid PRIMARY KEY,
    group_id   uuid        NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role       text        NOT NULL CHECK (role IN ('organiser', 'member')),
    status     text        NOT NULL CHECK (status IN ('member', 'requested', 'invited', 'declined', 'removed')),
    subgroup   text CHECK (subgroup IN ('a', 'b', 'c', 'd')), -- the priority subgroup with the rotation rule
    created_at timestamptz NOT NULL, -- when the person asked, was invited or created the group
    joined_at  timestamptz,          -- when the person became a member
    updated_at timestamptz NOT NULL,
    CONSTRAINT group_members_one_per_person UNIQUE (group_id, user_id),
    CONSTRAINT group_members_organiser_is_member CHECK (role = 'member' OR status = 'member'),
    CONSTRAINT group_members_joined CHECK (status <> 'member' OR joined_at IS NOT NULL)
);

CREATE INDEX group_members_user ON group_members (user_id);

-- "For a group": a game or a series belongs to at most one group.
ALTER TABLE games ADD COLUMN group_id uuid REFERENCES groups (id) ON DELETE SET NULL;
CREATE INDEX games_group ON games (group_id, starts_at) WHERE group_id IS NOT NULL;

ALTER TABLE game_series ADD COLUMN group_id uuid REFERENCES groups (id) ON DELETE SET NULL;
CREATE INDEX game_series_group ON game_series (group_id) WHERE group_id IS NOT NULL;

-- group_join_request, group_invitation and group_request_accepted open the group sheet.
ALTER TABLE notifications ADD COLUMN group_id uuid REFERENCES groups (id) ON DELETE CASCADE;
