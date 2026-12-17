-- COURTAL-157: with the rotation rule, the subgroup with priority in each game of a group. It moves on by one with
-- each game of the series, and is kept once known, so it never changes under the members.
ALTER TABLE games ADD COLUMN sign_up_priority text CHECK (sign_up_priority IN ('a', 'b', 'c', 'd'));
