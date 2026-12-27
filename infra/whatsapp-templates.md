# WhatsApp message templates

Meta lets the bot write freely only within 24 hours of a player's last message. Later than that, a message must use a
template Meta has approved (COURTAL-270).

Create them in [WhatsApp Manager](https://business.facebook.com/wa/manage/message-templates/), Message templates, with the
category **Utility**, once in Romanian (`ro`) and once in English (`en`) under the same name. Then put the name in
`infra/.env` on the server and restart the backend. Until a name is set, players with an account get the message in Courtal
instead, and the others get none.

The number and the order of the variables and the buttons must stay as written here. The words may change.

## Reminder of a booking (COURTAL-280)

- Name: `booking_reminder`
- Setting: `WHATSAPP_TEMPLATE_REMINDER=booking_reminder`

| | Romanian | English |
|---|---|---|
| Body | Reamintire: ai o rezervare la {{1}}. {{2}}. Ne vedem pe teren. | Reminder: you have a booking at {{1}}. {{2}}. See you on court. |
| Example for {{1}} | Clubul de Tenis Enjoy | Clubul de Tenis Enjoy |
| Example for {{2}} | Teren 2, vineri 18 decembrie, 19:00-20:00 | Teren 2, Friday 18 December, 19:00-20:00 |
| Quick reply 1 | Anulează | Cancel it |
| Quick reply 2 | Rezervările mele | My bookings |
| Quick reply 3 | Fără reamintiri | Stop reminders |
