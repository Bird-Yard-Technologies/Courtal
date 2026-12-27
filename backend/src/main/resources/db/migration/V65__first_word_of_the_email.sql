-- Accounts named after the whole part of their email before the "@" showed other players a last name (COURTAL-343).
-- They get its first word, as new accounts do (AuthService.nameFrom). Names somebody chose are left alone.
UPDATE users
SET first_name = coalesce(
        initcap(substring(split_part(email, '@', 1) FROM '[[:alpha:]]+')),
        CASE WHEN language = 'ro' THEN 'Jucător' ELSE 'Player' END)
WHERE first_name = split_part(email, '@', 1);
