-- COURTAL-189: a game outside a group can say how many hours before the start leaving counts as late.
ALTER TABLE games ADD COLUMN late_cancel_hours SMALLINT
    CHECK (late_cancel_hours IN (2, 6, 12, 24, 48));
