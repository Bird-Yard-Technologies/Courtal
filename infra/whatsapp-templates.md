# WhatsApp message templates

Meta lets the bot write freely only within 24 hours of a player's last message. Later than that, a message must use a
template Meta has approved (COURTAL-270).

Create them in [WhatsApp Manager](https://business.facebook.com/wa/manage/message-templates/), Message templates, with the
category **Utility**, once in Romanian (`ro`) and once in English (`en`) under the same name. Then put the name in
`infra/.env` on the server and restart the backend. Until a name is set, players with an account get the message in Courtal
instead. The others get no reminder, and for a change the calendar asks the staff to call them.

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

## The venue moved a booking (COURTAL-281)

- Name: `booking_moved`
- Setting: `WHATSAPP_TEMPLATE_MOVED=booking_moved`

| | Romanian | English |
|---|---|---|
| Body | Baza ți-a mutat rezervarea de la {{1}}. Acum: {{2}}. Înainte: {{3}}. Dacă nu îți convine, o poți anula de aici. | Your booking was moved by {{1}}. Now: {{2}}. Before: {{3}}. If that does not suit you, cancel it here. |
| Example for {{1}} | Clubul de Tenis Enjoy | Clubul de Tenis Enjoy |
| Example for {{2}} | Teren 2, vineri 18 decembrie, 20:00-21:00 | Teren 2, Friday 18 December, 20:00-21:00 |
| Example for {{3}} | Teren 1, vineri 18 decembrie, 19:00-20:00 | Teren 1, Friday 18 December, 19:00-20:00 |
| Quick reply 1 | Anulează | Cancel it |
| Quick reply 2 | Rezervările mele | My bookings |

## The venue cancelled a booking (COURTAL-281)

- Name: `booking_cancelled`
- Setting: `WHATSAPP_TEMPLATE_CANCELLED=booking_cancelled`

| | Romanian | English |
|---|---|---|
| Body | Rezervarea ta la {{1}} a fost anulată de bază: {{2}}. Poți alege altă oră de aici. | Your booking at {{1}} was cancelled by the venue: {{2}}. You can pick another time here. |
| Example for {{1}} | Clubul de Tenis Enjoy | Clubul de Tenis Enjoy |
| Example for {{2}} | Teren 2, vineri 18 decembrie, 19:00-20:00 | Teren 2, Friday 18 December, 19:00-20:00 |
| Quick reply 1 | Alege altă oră | Pick another time |
| Quick reply 2 | Rezervările mele | My bookings |
