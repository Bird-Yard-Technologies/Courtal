-- COURTAL-256: how many signed-in people use Courtal each day, counted without cookies, scripts or outside services.

-- The days, in Europe/Bucharest, on which each signed-in user made a request. Kept 30 days, for counting only: never
-- shown to other players or returned by the API.
CREATE TABLE user_activity_days (
    day     date NOT NULL,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    PRIMARY KEY (day, user_id)
);

CREATE INDEX user_activity_days_user_idx ON user_activity_days (user_id);

-- Each finished day's totals, kept after the per-user days are gone. emailed_at: when the team got the day's email.
CREATE TABLE daily_activity (
    day          date        PRIMARY KEY,
    active_users integer     NOT NULL,
    new_users    integer     NOT NULL,
    emailed_at   timestamptz
);
