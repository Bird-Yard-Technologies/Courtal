-- The booking a player was asked to confirm cancelling (COURTAL-254, decision D34), so a yes in their own words ("da",
-- "e ok") can confirm it as well as the button can. Cleared once they answer.
ALTER TABLE whatsapp_chats ADD COLUMN pending_cancel UUID;
