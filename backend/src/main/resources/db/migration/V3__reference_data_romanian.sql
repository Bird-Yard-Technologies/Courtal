-- Romanian next to every English text in the reference data (decision D4, COURTAL-120).
-- Existing rows get '' here; ReferenceDataLoader fills the real values from kit/data/seed.json on the next start.

ALTER TABLE sports ADD COLUMN name_ro text NOT NULL DEFAULT '';
ALTER TABLE sports ALTER COLUMN name_ro DROP DEFAULT;

ALTER TABLE formats ADD COLUMN label_ro text NOT NULL DEFAULT '';
ALTER TABLE formats ALTER COLUMN label_ro DROP DEFAULT;

ALTER TABLE positions ADD COLUMN label_ro text NOT NULL DEFAULT '';
ALTER TABLE positions ALTER COLUMN label_ro DROP DEFAULT;

-- levels.name_ro stays the lower-case word used in invites ("nivel mediu"); label_ro is the label ("Mediu").
ALTER TABLE levels ADD COLUMN label_ro text NOT NULL DEFAULT '';
ALTER TABLE levels ALTER COLUMN label_ro DROP DEFAULT;

ALTER TABLE cities ADD COLUMN name_ro text NOT NULL DEFAULT '';
ALTER TABLE cities ALTER COLUMN name_ro DROP DEFAULT;

ALTER TABLE venues ADD COLUMN booking_how_ro text NOT NULL DEFAULT '';
ALTER TABLE venues ALTER COLUMN booking_how_ro DROP DEFAULT;

ALTER TABLE badges ADD COLUMN title_ro text NOT NULL DEFAULT '';
ALTER TABLE badges ALTER COLUMN title_ro DROP DEFAULT;
