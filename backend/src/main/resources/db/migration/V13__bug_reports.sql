-- Bug reports from "Something not working?" (COURTAL-97). Screenshots live in object storage under screenshot_key.

CREATE TABLE bug_reports (
    id              uuid PRIMARY KEY,
    user_id         uuid REFERENCES users (id) ON DELETE SET NULL, -- null once the reporter deleted their account
    area            text        NOT NULL CHECK (area IN ('home', 'find', 'organise', 'games', 'chat', 'courts',
                                                         'profile', 'other')),
    text            text        NOT NULL CHECK (char_length(text) BETWEEN 1 AND 2000),
    severity        text        NOT NULL CHECK (severity IN ('small', 'annoying', 'blocks')),
    screen          text,
    device          text,
    os              text,
    browser         text,
    app_version     text,
    screenshot_key  text,
    screenshot_type text CHECK (screenshot_type IN ('image/png', 'image/jpeg', 'image/webp')),
    created_at      timestamptz NOT NULL,
    CONSTRAINT bug_reports_whole_screenshot CHECK ((screenshot_key IS NULL) = (screenshot_type IS NULL))
);

-- The team's list, newest first.
CREATE INDEX bug_reports_list ON bug_reports (created_at DESC, id DESC);
