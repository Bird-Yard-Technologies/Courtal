-- Games left behind by organisers who deleted their account (COURTAL-363). Nobody could change or cancel them, and
-- their links still offered spots. From now on they are cancelled together with the account.
UPDATE games SET status = 'cancelled', cancelled_at = now(), updated_at = now()
WHERE organiser_id IS NULL AND status = 'scheduled' AND (starts_at IS NULL OR starts_at > now());

UPDATE game_series SET status = 'ended', updated_at = now() WHERE organiser_id IS NULL AND status <> 'ended';
