-- The player's place (decision D5, COURTAL-136): the town or commune they set with PUT /api/v1/me/place, and the
-- location it was found from when it came from the device. users.city_id stays the city of that place.
--
-- The location is personal data: only the player sees it (in Me), it is never logged, and it goes with the user row
-- when the account is deleted. A place picked from the search has no location.
ALTER TABLE users
    ADD COLUMN place_id     text REFERENCES places (id),
    ADD COLUMN location_lat double precision,
    ADD COLUMN location_lng double precision,
    ADD CONSTRAINT users_location_whole CHECK ((location_lat IS NULL) = (location_lng IS NULL)),
    ADD CONSTRAINT users_location_has_place CHECK (location_lat IS NULL OR place_id IS NOT NULL);
