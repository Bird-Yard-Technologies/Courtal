-- A whole name typed as the first name was shown to other players (COURTAL-400). Its first word stays the first name,
-- with an initial or a number after it, as in PublicName.java. The rest becomes the last name, which only the venue sees
-- with a court booking, so nothing that was typed is lost.
WITH typed AS (
    SELECT id,
           btrim(first_name) AS name,
           nullif(btrim(last_name), '') AS last,
           substring(btrim(first_name) FROM '^\S+(?:\s+(?:[[:alpha:]]\.?|\d{1,3})(?!\S))?') AS shown
    FROM users
)
UPDATE users u
SET first_name = t.shown,
    last_name = coalesce(t.last, btrim(substr(t.name, length(t.shown) + 1)))
FROM typed t
WHERE t.id = u.id
  AND t.name <> t.shown
  -- With a last name of its own, "Ana Maria" is two first names, as Google gives them, unless it ends with the last name.
  AND (t.last IS NULL OR right(lower(t.name), length(t.last) + 1) = ' ' || lower(t.last));
