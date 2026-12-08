-- Users, their sign-in methods and the sports they play (COURTAL-48).
--
-- Deletion: deleting a user row deletes their identities and sport profiles. Games and chats that come later keep
-- their rows but point to no user ("Former player"); the exact data protection rule is decision D15.

CREATE TABLE users (
    id                    uuid PRIMARY KEY,
    email                 text        NOT NULL CHECK (email = lower(email)), -- stored lower case, so unique ignores case
    first_name            text        NOT NULL CHECK (length(trim(first_name)) > 0),
    last_name             text,
    city_id               text        NOT NULL DEFAULT 'cluj' REFERENCES cities (id),
    main_sport_id         text        REFERENCES sports (id), -- null means "All"
    language              text        NOT NULL CHECK (language IN ('ro', 'en')),
    avatar_url            text,
    notification_settings jsonb       NOT NULL DEFAULT '{}'::jsonb,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_email_unique UNIQUE (email)
);

-- How a user signs in. One person can have several: email and password, Google, Apple.
CREATE TABLE user_identities (
    id             uuid PRIMARY KEY,
    user_id        uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    provider       text        NOT NULL CHECK (provider IN ('email', 'google', 'apple')),
    subject        text        NOT NULL, -- email: the lower-case email; Google and Apple: their stable subject id
    password_hash  text,                 -- email only
    provider_email text,                 -- the email the provider reported, maybe an Apple private relay address
    created_at     timestamptz NOT NULL DEFAULT now(),
    last_used_at   timestamptz,
    CONSTRAINT user_identities_subject_unique UNIQUE (provider, subject),
    CONSTRAINT user_identities_one_per_provider UNIQUE (user_id, provider),
    CONSTRAINT user_identities_password_only_for_email CHECK ((provider = 'email') = (password_hash IS NOT NULL))
);

-- The sports a user plays. Level and position are optional: sign-up does not ask (decision D3).
CREATE TABLE sport_profiles (
    id                    uuid PRIMARY KEY,
    user_id               uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    sport_id              text        NOT NULL REFERENCES sports (id),
    level_id              text        REFERENCES levels (id),
    preferred_position_id text        REFERENCES positions (id),
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT sport_profiles_one_per_sport UNIQUE (user_id, sport_id)
);

CREATE INDEX user_identities_user ON user_identities (user_id);
CREATE INDEX sport_profiles_user ON sport_profiles (user_id);
