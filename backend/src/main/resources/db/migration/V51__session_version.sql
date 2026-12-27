-- Goes up when every session of the account ends: a password change or reset, or a suspension (COURTAL-313). An access
-- token carries the number it was issued with, and one with an older number is refused at once instead of living on
-- until it expires.
ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0;
