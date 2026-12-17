-- COURTAL-180: the level survey's new shape (COURTAL-178, docs/level-survey.md "The new shape").
-- Which survey version a level came from: every result so far is from the first survey, version 1.
ALTER TABLE player_levels ADD COLUMN survey_version integer NOT NULL DEFAULT 1 CHECK (survey_version >= 1);

-- True while the preferred position is the one a survey answer set, so a later survey may replace it but never a
-- position the player chose by hand.
ALTER TABLE sport_profiles ADD COLUMN position_from_survey boolean NOT NULL DEFAULT false;
