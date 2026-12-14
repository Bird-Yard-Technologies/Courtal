-- COURTAL-131: map loads per person per day, so one person cannot use up the day's Google Maps allowance for everyone
-- (decision D25). Only the person, the day (Europe/Bucharest) and the count: nothing about places or venues.
CREATE TABLE map_loads (
    user_id uuid    NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    day     date    NOT NULL,
    count   integer NOT NULL CHECK (count > 0),
    PRIMARY KEY (user_id, day)
);

CREATE INDEX map_loads_day ON map_loads (day);
