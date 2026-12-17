-- Notes for players (COURTAL-213, decision D29 Q8): the organiser's own words, at most 200 characters. The app refuses
-- phone numbers, email addresses and links in them.
ALTER TABLE games
    ADD COLUMN notes text CHECK (char_length(notes) BETWEEN 1 AND 200);

-- A report on a game's notes names the organiser, keeps the notes as they were when reported, like message_text, and
-- points to the game while it exists.
ALTER TABLE reports
    ADD COLUMN notes_game_id uuid REFERENCES games (id) ON DELETE SET NULL,
    ADD COLUMN notes_text    text;
