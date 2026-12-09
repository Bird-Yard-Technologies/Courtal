-- "Open games near you" (COURTAL-67): only scheduled games open to everyone, by city and start time, with or
-- without a sport. The id breaks ties for the page cursor.

CREATE INDEX games_open_by_city ON games (city_id, starts_at, id)
    WHERE status = 'scheduled' AND visibility = 'open';

CREATE INDEX games_open_by_city_sport ON games (city_id, sport_id, starts_at, id)
    WHERE status = 'scheduled' AND visibility = 'open';

-- Spots taken per position, counted for every game on the page.
CREATE INDEX memberships_accepted_by_position ON memberships (game_id, position_id)
    WHERE status = 'accepted';
