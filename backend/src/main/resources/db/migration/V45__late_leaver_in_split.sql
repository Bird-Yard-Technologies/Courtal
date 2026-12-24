-- Keeping a late leaver in the cost split (COURTAL-210, decision D29 Q6): the organiser's choice in each game, off by
-- default. Only the row of a player who left after the late time uses it; everyone with a spot is always in the split.
-- The row goes when the player takes a spot again, and the choice with it.
ALTER TABLE attendance_records
    ADD COLUMN in_split boolean NOT NULL DEFAULT false;
