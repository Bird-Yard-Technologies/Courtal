-- COURTAL-127: a player's level per sport from 0 to 7, from the level survey (decision D24, docs/level-survey.md).
-- Kept apart from sport_profiles, so removing a sport from my list and adding it back keeps my result. No trust yet
-- (COURTAL-126).
CREATE TABLE player_levels (
    user_id      uuid         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    sport_id     text         NOT NULL REFERENCES sports (id),
    survey_level numeric(2,1) NOT NULL CHECK (survey_level BETWEEN 0 AND 7),
    adjustment   numeric(2,1) NOT NULL DEFAULT 0 CHECK (adjustment BETWEEN -0.5 AND 0.5),
    level        numeric(2,1) NOT NULL CHECK (level BETWEEN 0 AND 7), -- survey_level + adjustment, kept within 0 to 7
    answers      jsonb        NOT NULL, -- {questionId: answerId}, to rescore if the survey's values change
    surveyed_at  timestamptz  NOT NULL,
    updated_at   timestamptz  NOT NULL,
    PRIMARY KEY (user_id, sport_id)
);
