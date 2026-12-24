-- Account settings (COURTAL-200): a language the person chose, and changing the email while signed in.

-- True once the person picked the language by hand: the website then stops following the browser (decision D4 sets only
-- the default). Existing accounts keep following it.
ALTER TABLE users
    ADD COLUMN language_set_by_hand boolean NOT NULL DEFAULT false;

-- A link to confirm a new address works like the sign-up link, with one difference: opening it makes the address it was
-- sent to the account's email.
ALTER TABLE email_confirmation_tokens
    ADD COLUMN changes_email boolean NOT NULL DEFAULT false;
