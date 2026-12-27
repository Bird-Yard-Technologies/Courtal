-- "Find one later" (COURTAL-315): a game whose court is still to be found has no venue yet. Every other game still has
-- exactly one, from the list or typed.
ALTER TABLE games DROP CONSTRAINT games_one_venue;
ALTER TABLE games ADD CONSTRAINT games_one_venue CHECK (
    NOT (venue_id IS NOT NULL AND custom_venue_name IS NOT NULL)
    AND (court = 'find_later' OR venue_id IS NOT NULL OR custom_venue_name IS NOT NULL)
);
