-- The start a booking had when the player was asked to confirm cancelling it: a yes counts only for that one
-- (COURTAL-404).
ALTER TABLE whatsapp_chats ADD COLUMN pending_cancel_start TIMESTAMPTZ;
