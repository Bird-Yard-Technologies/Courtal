-- COURTAL-175: a reminder before each game, the evening before and 2 hours before (decision D29, Q5), and for repeating
-- games a reminder to confirm the spot (D8). A reminder whose time had already passed when the person got their spot, or
-- when the game got its time, is skipped; the two columns below say when that was.

-- When the game got its current day and time. Kept by a trigger, so every way of setting or moving a game counts.
ALTER TABLE games ADD COLUMN time_set_at timestamptz;
UPDATE games SET time_set_at = updated_at WHERE starts_at IS NOT NULL;

CREATE FUNCTION games_time_set_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.time_set_at := CASE WHEN NEW.starts_at IS NULL THEN NULL ELSE now() END;
    ELSIF NEW.starts_at IS DISTINCT FROM OLD.starts_at THEN
        NEW.time_set_at := CASE WHEN NEW.starts_at IS NULL THEN NULL ELSE now() END;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER games_time_set_at BEFORE INSERT OR UPDATE ON games
    FOR EACH ROW EXECUTE FUNCTION games_time_set_at();

-- When the person got their spot: accepted, or confirmed for this week when the game repeats. Kept by a trigger too.
ALTER TABLE memberships ADD COLUMN spot_at timestamptz;
UPDATE memberships SET spot_at = updated_at WHERE status = 'accepted';

CREATE FUNCTION memberships_spot_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status <> 'accepted' THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'INSERT' THEN
        NEW.spot_at := now();
    ELSIF OLD.status <> 'accepted' OR (NEW.confirmed AND NOT OLD.confirmed) THEN
        NEW.spot_at := now();
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER memberships_spot_at BEFORE INSERT OR UPDATE ON memberships
    FOR EACH ROW EXECUTE FUNCTION memberships_spot_at();

-- The reminders sent: one per game time, person and kind, so the job is safe to run twice and on several backends.
-- A game moved to another time gets the reminders of its new time.
CREATE TABLE game_reminders (
    game_id   uuid        NOT NULL REFERENCES games (id) ON DELETE CASCADE,
    user_id   uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind      text        NOT NULL CHECK (kind IN ('evening', 'two_hours', 'confirm', 'not_confirmed')),
    starts_at timestamptz NOT NULL,
    sent_at   timestamptz NOT NULL,
    PRIMARY KEY (game_id, user_id, kind, starts_at)
);

CREATE INDEX game_reminders_user ON game_reminders (user_id);

-- The job looks for games starting in the next day and a half.
CREATE INDEX games_starting ON games (starts_at) WHERE status = 'scheduled';
