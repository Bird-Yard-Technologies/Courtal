-- Profile photos (COURTAL-205, decision D29 Q3). The image itself is in the file storage; a person has at most one.
-- version is part of the photo's address, so a new photo gets a new address.
CREATE TABLE profile_photos (
    user_id     uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    version     text        NOT NULL,
    storage_key text        NOT NULL,
    created_at  timestamptz NOT NULL
);

-- Photos used to be an address the person typed (PATCH /me). Nothing on the website ever set it.
ALTER TABLE users
    DROP COLUMN avatar_url;

-- The photo the reported player had, as it was when reported, like message_text. A copy in the file storage.
ALTER TABLE reports
    ADD COLUMN photo_key text;
