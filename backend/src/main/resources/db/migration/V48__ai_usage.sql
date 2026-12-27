-- What each person's use of OpenAI cost, by day in Europe/Bucharest (COURTAL-303, decision D36), so nobody spends more
-- than the monthly limit. Only totals: never what was said, or when in the day.
--
-- person is "user:<id>" for an account, or "phone:<SHA-256 of the number>" for a WhatsApp number that is not linked to
-- one. The hash keeps readable numbers out of this table; it does not make them anonymous, so rows are deleted once
-- the month after theirs is over. There is no foreign key: an account that is deleted and made again starts no new month.
CREATE TABLE ai_usage (
    person        TEXT    NOT NULL,
    day           DATE    NOT NULL,
    cost_micros   BIGINT  NOT NULL DEFAULT 0 CHECK (cost_micros >= 0),   -- millionths of a US dollar
    voice_seconds INTEGER NOT NULL DEFAULT 0 CHECK (voice_seconds >= 0), -- talking to the assistant in the app
    PRIMARY KEY (person, day)
);

CREATE INDEX ai_usage_day ON ai_usage (day);
