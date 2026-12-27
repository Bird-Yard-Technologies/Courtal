# The private test copy

The whole of Courtal on your own computer, with made-up people: the website, the venue calendar, the backend, its database, caught emails and a pretend WhatsApp. Use it for trying things out and for test rounds. It never touches courtal.ro, and it runs beside `infra/docker-compose.yml` without changing its data.

You need Docker and Python 3.

| What | Command |
|---|---|
| Start it, and add the made-up people when it is empty | `python infra/test-copy/test-copy.py start` |
| Wipe it and put it back as new | `python infra/test-copy/test-copy.py reset` |
| Stop it and keep its data | `python infra/test-copy/test-copy.py stop` |

The first start builds the website and the backend and takes several minutes. Later ones build only what changed, so `start` is also how you try your own branch. Add `--no-build` to `start` or `reset` to use the images you already have; `reset` then takes about two minutes.

Docker needs about 4 GB of memory while it builds and 1 GB while it runs.

## Where things are

| Service | Address |
|---|---|
| Courtal | http://localhost:8388 |
| The venue calendar | http://management.localhost:8388 |
| Caught emails | http://localhost:8325 |

Everyone's password is `test-copy-1234`. `start` prints the accounts:
- six players, for example `maria@courtal.test`. Tom reads English, the others Romanian;
- the organisers of the sample games, `<name>.organiser@courtal.test`;
- Clubul de Tenis Enjoy, as on courtal.ro, with a made-up manager (`radu@courtal.test`), WhatsApp on and no bookings;
- two venues with staff: Baza Test (`ana@courtal.test`, five tennis courts) and Baza Vecină (`mihai@courtal.test`, padel and football), both with bookings for the next five days and WhatsApp on;
- the Courtal team, `team@courtal.test`.

Games and bookings are placed on days from today, so run `reset` when they have passed.

## The pretend WhatsApp

Write to the bot as any made-up number and read what it answers, with its buttons:

```
python infra/test-copy/test-copy.py whatsapp 40700000001 "Rezervare test"
python infra/test-copy/test-copy.py whatsapp 40700000001 --tap "d:2026-12-28"
python infra/test-copy/test-copy.py whatsapp 40700000001 --voice note.ogg
```

A short id such as `d:2026-12-28` taps the newest button like it. To tap one further up in the chat, give its whole id, with the part after `@`.

A number that starts with 40 is answered in Romanian, any other in English. The whole conversation is at `http://localhost:8389/chat/40700000001`, and scripts can use `POST http://localhost:8389/send` (see `whatsapp.py`).

Without `OPENAI_API_KEY` in your environment the bot uses its buttons. With it, typed and spoken messages go to OpenAI and cost a little: send only made-up ones.

## How many people it handles

```
python infra/test-copy/load.py
```

This gives the running copy as much room as courtal.ro's server has (1 vCPU and 1 GB for the database, the backend, the website and the proxy together, with the server's Java settings), and then:
- has 25, 50, 100 and 200 made-up people browse, search and read chats, 30 seconds each. A person does something every 5 seconds;
- has 40 people book the same hour in the same moment;
- has 50 people write to the bot in the same moment.

It prints how quick the answers were, what failed and how soon the server was calm again, and gives the copy its room back. Give it other numbers to try those: `load.py 60 80`. Never point it at courtal.ro.

A computer that is short of memory makes the numbers useless, so prefer GitHub's: Actions, "Load test", Run workflow.

**On 27 December 2026, on GitHub** (AMD EPYC, held to 1 vCPU and 874 MB for the four programs):

| People at once | Calls a second | 95 of 100 answered within | Failed | Processor |
|---|---|---|---|---|
| 25 | 13 | 8 ms | 0 | 32% |
| 50 | 26 | 6 ms | 0 | 24% |
| 100 | 52 | 5 ms | 0 | 28% |
| 200 | 104 | 6 ms | 0 | 43% |

- 40 people booked the same hour at Enjoy in the same moment: its 3 winter courts were booked once each, and the other 37 heard it was taken, all within 0.8 seconds.
- 50 people wrote to the bot in the same moment: all were answered, the last after 2.7 seconds. This is without OpenAI, whose answers take longer.
- Memory peaked at 854 MB of the 874 MB, with next to nothing moved to disk. The processor gives in last, memory first: watch it when something new is added to the server.
- A server that has just started needs about five times as much processor for each call, until Java has compiled what it runs often. Right after an update it handles fewer people for a minute or two.
- The server's own vCPU is shared with others, so leave some room between these numbers and what you count on.

## What differs from courtal.ro

- No HTTPS, no Google sign-in, no Google Maps and no push notifications.
- The limits on sign-ups, sign-ins and invites are far higher, because everyone here comes from one address.
- Outside the six cities, the map behind the pages is still drawn from OpenFreeMap's tiles by your browser.
