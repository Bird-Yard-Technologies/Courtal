package app.courtal.whatsapp;

import static app.courtal.whatsapp.Texts.t;

import app.courtal.ai.AiBudget;
import app.courtal.ai.AiBudget.Left;
import app.courtal.ai.AiPerson;
import app.courtal.whatsapp.Chat.Step;
import app.courtal.whatsapp.VenueCalendar.Booking;
import app.courtal.whatsapp.VenueCalendar.Outcome;
import app.courtal.whatsapp.VenueCalendar.Slot;
import app.courtal.whatsapp.VenueCalendar.Venue;
import app.courtal.whatsapp.WhatsAppSender.Choice;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * The booking conversation (COURTAL-224, decision D30). A player opens a venue's link ("Rezervare demo"), picks the
 * sport, day, length and a free time, gives a name once and confirms; the booking goes into the venue calendar. "My
 * bookings", "cancel" and the language work at any point. Choices are WhatsApp buttons and lists, so nothing typed has
 * to be understood except the venue's name and the player's name.
 */
@Component
class Bot implements MessageHandler {

    private static final Logger log = LoggerFactory.getLogger(Bot.class);

    /** Times per list: Meta allows 10 rows, and the last one may be "Later". */
    private static final int TIMES_PER_PAGE = 9;

    private static final Set<String> BOOK = Set.of(
            "rezervare",
            "rezerva",
            "rezervare noua",
            "book",
            "booking",
            "new booking",
            "start",
            "salut",
            "buna",
            "hello",
            "hi");
    private static final Set<String> MENU = Set.of("meniu", "menu", "ajutor", "help");
    private static final Set<String> MINE =
            Set.of("rezervarile mele", "rezervari", "rezervarile", "my bookings", "bookings");
    private static final Set<String> CANCEL = Set.of("anuleaza", "anulare", "anulez", "cancel");
    private static final Set<String> ENGLISH = Set.of("english", "engleza", "en");
    private static final Set<String> ROMANIAN = Set.of("romana", "romanian", "ro");

    private final WhatsAppChats chats;
    private final VenueCalendar calendar;
    private final WhatsAppSender sender;
    private final Texts texts;
    private final Clock clock;
    private final Assistant assistant;
    private final VoiceNotes voice;
    private final AiBudget budget;

    Bot(
            WhatsAppChats chats,
            VenueCalendar calendar,
            WhatsAppSender sender,
            Texts texts,
            Clock clock,
            Assistant assistant,
            VoiceNotes voice,
            AiBudget budget) {
        this.budget = budget;
        this.assistant = assistant;
        this.voice = voice;
        this.chats = chats;
        this.calendar = calendar;
        this.sender = sender;
        this.texts = texts;
        this.clock = clock;
    }

    @Override
    public void handle(IncomingMessage m) {
        chats.with(m.from(), m.language(), chat -> {
            try {
                boolean mayUseModel = m.choice() == null && (assistant.on() || voice.on());
                Left before = mayUseModel ? budget.check(AiPerson.ofPhone(chat.phone)) : Left.ENOUGH;
                if (m.audioId() == null) {
                    answer(chat, m);
                } else {
                    IncomingMessage heard = hear(chat, m);
                    if (heard != null) {
                        answer(chat, heard);
                    }
                }
                if (mayUseModel
                        && before == Left.ENOUGH
                        && budget.check(AiPerson.ofPhone(chat.phone)) == Left.NEARLY_SPENT) {
                    text(chat, nearlySpent(chat));
                }
            } catch (VenueCalendar.Unavailable e) {
                log.warn("WhatsApp message {}: {}", m.id(), e.getMessage());
                text(
                        chat,
                        t(
                                chat,
                                "Booking isn't working right now. Try again in a few minutes.",
                                "Rezervările nu merg acum. Încearcă din nou în câteva minute."));
            } catch (RuntimeException e) {
                // Never silence. The booking may have been made just before, so the player is sent to look first.
                log.error("WhatsApp message {} could not be answered", m.id(), e);
                chat.restart(true);
                chat.step = Step.DONE;
                sender.buttons(
                        chat.phone,
                        t(
                                chat,
                                "Something went wrong on my side. Check your bookings before you try again.",
                                "Ceva n-a mers la mine. Uită-te la rezervările tale înainte să încerci din nou."),
                        List.of(
                                new Choice("menu:mine", t(chat, "My bookings", "Rezervările mele")),
                                new Choice("menu:new", t(chat, "New booking", "Rezervare nouă"))));
            }
        });
    }

    /** A voice message as words, or {@code null} once the player has been asked to write instead (COURTAL-255). */
    private IncomingMessage hear(Chat chat, IncomingMessage m) {
        if (!voice.on()) {
            text(
                    chat,
                    t(
                            chat,
                            "I can't listen to voice messages here. Write to me, for example: tennis tomorrow at 7pm.",
                            "Nu pot asculta mesaje vocale aici. Scrie-mi, de exemplu: tenis mâine la 19."));
            return null;
        }
        AiPerson person = AiPerson.ofPhone(chat.phone);
        if (!budget.check(person).allowed()) {
            sayLimit(chat);
            buttons(chat, m);
            return null;
        }
        VoiceNotes.Heard heard = voice.hear(m.audioId());
        budget.spend(person, heard.costMicros());
        Optional<String> words = heard.words();
        if (words.isEmpty()) {
            text(
                    chat,
                    t(
                            chat,
                            "I couldn't make out your voice message. Write it, or send it again.",
                            "Nu am înțeles mesajul vocal. Scrie-l sau trimite-l din nou."));
            return null;
        }
        return m.heard(words.get());
    }

    /** Says once why the bot no longer understands messages, and until when; the buttons work as always. */
    private void sayLimit(Chat chat) {
        String why = budget.check(AiPerson.ofPhone(chat.phone)) == Left.ALL_SPENT_TODAY
                ? t(
                        chat,
                        "For the rest of today I can only use buttons. You can write to me again tomorrow.",
                        "Azi mai pot răspunde doar cu butoane. De mâine îmi poți scrie din nou.")
                : t(
                        chat,
                        "You've reached this month's limit for written and voice messages. I'll understand them again "
                                + "from " + Texts.date(chat, budget.nextMonth())
                                + ". Until then, everything works with buttons.",
                        "Ai ajuns la limita lunii pentru mesaje scrise și vocale. Le înțeleg din nou din "
                                + Texts.date(chat, budget.nextMonth())
                                + ". Până atunci, totul merge cu butoane.");
        if (chat.history.stream().noneMatch(turn -> turn.text().equals(why))) {
            text(chat, why);
        }
    }

    private static String nearlySpent(Chat chat) {
        return t(
                chat,
                "You're close to this month's limit for written and voice messages. After it, everything still works "
                        + "with buttons.",
                "Ești aproape de limita lunii pentru mesaje scrise și vocale. După ea, totul merge în continuare cu "
                        + "butoane.");
    }

    /** The buttons for where the chat is: the booking in progress, or the menu. */
    private void buttons(Chat chat, IncomingMessage m) {
        if (chat.step == Step.DONE) {
            menu(chat);
        } else {
            ask(chat, m);
        }
    }

    private void answer(Chat chat, IncomingMessage m) {
        String said = Texts.fold(m.text())
                .replaceAll("[^a-z0-9 -]", " ")
                .replaceAll("\\s+", " ")
                .trim();
        String choice = m.choice();
        chat.remember(true, m.text());
        if (choice != null) {
            choose(chat, m, choice);
            return;
        }
        if (ENGLISH.contains(said) || ROMANIAN.contains(said)) {
            chat.language = ENGLISH.contains(said) ? "en" : "ro";
            menu(chat);
            return;
        }
        if (MINE.contains(said)) {
            showMine(chat);
            return;
        }
        if (CANCEL.contains(said)) {
            askWhichToCancel(chat);
            return;
        }
        if (MENU.contains(said)) {
            menu(chat);
            return;
        }
        if (BOOK.contains(said) && !assistant.on()) {
            chat.restart(true);
            ask(chat, m);
            return;
        }
        if (chat.step == Step.NAME && !m.text().isBlank() && assistant.on()) {
            setName(chat, m);
            return;
        }
        if (assistant.on()) {
            // "Rezervare demo": the venue's link picks the venue without the model; the model takes it from there.
            for (String word : List.of("rezervare ", "rezerva ", "book ")) {
                if (said.startsWith(word)) {
                    calendar.venueBySlug(said.substring(word.length()).trim().replace(' ', '-'))
                            .ifPresent(v -> {
                                chat.restart(false);
                                chat.venueId = v.id();
                            });
                }
            }
            Assistant.Result r = assistant.handle(chat, m);
            switch (r.kind()) {
                case REPLY -> {
                    text(chat, r.text());
                    return;
                }
                case BOOK -> {
                    // Straight away (decision D34); without a name the bot asks for it first.
                    if (chat.step == Step.NAME) {
                        ask(chat, m);
                    } else {
                        book(chat, m);
                    }
                    return;
                }
                case PROPOSED_CANCEL -> {
                    proposeCancel(chat, r.bookingId());
                    return;
                }
                case LIMIT_REACHED -> sayLimit(chat);
                case NOT_HANDLED -> {
                    // The buttons below.
                }
            }
            if (BOOK.contains(said)) {
                // "Salut" is no venue's name: without the model, it starts a booking.
                chat.restart(true);
                ask(chat, m);
                return;
            }
        }
        // "Rezervare demo", "Book demo": the venue's link.
        for (String word : List.of("rezervare ", "rezerva ", "book ")) {
            if (said.startsWith(word)) {
                if (findVenue(chat, m, said.substring(word.length()).trim())) {
                    return;
                }
            }
        }
        if (chat.step == Step.VENUE || chat.isNew) {
            findVenue(chat, m, said);
            return;
        }
        if (chat.step == Step.NAME && !m.text().isBlank()) {
            setName(chat, m);
            return;
        }
        if (chat.step == Step.DONE) {
            menu(chat);
            return;
        }
        ask(chat, m);
    }

    private void setName(Chat chat, IncomingMessage m) {
        String name = m.text().trim();
        chat.name = name.length() > 60 ? name.substring(0, 60).trim() : name;
        chat.step = Step.CONFIRM;
        if (assistant.on() && chat.bookingKey != null) {
            // The model already chose the booking; it only waited for the name.
            book(chat, m);
        } else {
            ask(chat, m);
        }
    }

    /** Asks the player to confirm cancelling a booking the language model picked (decision D34). */
    private void proposeCancel(Chat chat, UUID bookingId) {
        Optional<Booking> booking = calendar.upcoming("+" + chat.phone).stream()
                .filter(b -> b.id().equals(bookingId))
                .findFirst();
        if (booking.isEmpty()) {
            showMine(chat);
            return;
        }
        Booking b = booking.get();
        chat.pendingCancel = b.id();
        String where = calendar.venue(b.venueId()).map(Venue::name).orElse("");
        String body = t(chat, "Cancel this booking: ", "Anulez rezervarea: ")
                + Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt())
                + (where.isEmpty() ? "" : t(chat, ", at ", ", la ") + where) + "?";
        chat.remember(false, body);
        sender.buttons(
                chat.phone,
                body,
                List.of(
                        new Choice("c:" + b.id(), t(chat, "Cancel it", "Anulează")),
                        new Choice("keep", t(chat, "Keep it", "Păstrează"))));
    }

    /** Finds the venue by its link's word, then by name. Returns whether anything was answered. */
    private boolean findVenue(Chat chat, IncomingMessage m, String text) {
        if (text.length() < 2) {
            chat.restart(false);
            ask(chat, m);
            return true;
        }
        Optional<Venue> bySlug = calendar.venueBySlug(text.replace(' ', '-'));
        if (bySlug.isPresent()) {
            chat.restart(false);
            chat.venueId = bySlug.get().id();
            chat.step = Step.SPORT;
            ask(chat, m);
            return true;
        }
        List<Venue> found = calendar.searchVenues(text);
        chat.restart(false);
        if (found.size() == 1) {
            chat.venueId = found.getFirst().id();
            chat.step = Step.SPORT;
            ask(chat, m);
        } else if (found.isEmpty()) {
            text(
                    chat,
                    t(
                            chat,
                            "I couldn't find a venue called \"" + text
                                    + "\". Write its name as it appears on its sign or page.",
                            "Nu am găsit nicio bază cu numele „" + text
                                    + "”. Scrie numele așa cum apare pe firma sau pagina ei."));
        } else {
            List<Choice> rows =
                    found.stream().map(v -> new Choice("v:" + v.id(), v.name())).toList();
            sender.list(chat.phone, t(chat, "Which venue?", "Care bază?"), t(chat, "Venues", "Baze"), rows);
        }
        return true;
    }

    private void choose(Chat chat, IncomingMessage m, String choice) {
        String id = choice.contains("@") ? choice.substring(0, choice.indexOf('@')) : choice;
        String kind = id.contains(":") ? id.substring(0, id.indexOf(':')) : id;
        String value = id.contains(":") ? id.substring(id.indexOf(':') + 1) : "";
        try {
            Chat.About about = Chat.About.of(choice);
            switch (kind) {
                case "menu" -> {
                    switch (value) {
                        case "mine" -> showMine(chat);
                        case "cancel" -> askWhichToCancel(chat);
                        default -> {
                            chat.restart(true);
                            ask(chat, m);
                        }
                    }
                }
                case "keep" -> {
                    chat.pendingCancel = null;
                    text(chat, t(chat, "OK, your booking stays.", "Bine, rezervarea rămâne."));
                }
                case "lang" -> {
                    chat.language = chat.romanian() ? "en" : "ro";
                    menu(chat);
                }
                case "v" -> {
                    chat.restart(false);
                    chat.venueId = UUID.fromString(value);
                    chat.step = Step.SPORT;
                    ask(chat, m);
                }
                case "s" -> {
                    if (about.venueId() == null) {
                        old(chat, m);
                        return;
                    }
                    chat.backTo(about, Step.DAY);
                    chat.sportId = value;
                    ask(chat, m);
                }
                case "d" -> {
                    if (about.sportId() == null) {
                        old(chat, m);
                        return;
                    }
                    LocalDate day = LocalDate.parse(value);
                    chat.backTo(about, Step.LENGTH);
                    chat.day = day;
                    ask(chat, m);
                }
                case "l" -> {
                    if (about.day() == null) {
                        old(chat, m);
                        return;
                    }
                    int minutes = Integer.parseInt(value);
                    chat.backTo(about, Step.TIME);
                    chat.lengthMinutes = minutes;
                    ask(chat, m);
                }
                case "m", "chg" -> {
                    if (about.lengthMinutes() == null) {
                        old(chat, m);
                        return;
                    }
                    int page = kind.equals("m") ? Integer.parseInt(value) : 0;
                    chat.backTo(about, Step.TIME);
                    chat.page = page;
                    ask(chat, m);
                }
                case "t" -> {
                    if (about.lengthMinutes() == null) {
                        old(chat, m);
                        return;
                    }
                    Instant startsAt = Instant.ofEpochSecond(Long.parseLong(value));
                    chat.backTo(about, chat.name == null ? Step.NAME : Step.CONFIRM);
                    chat.startsAt = startsAt;
                    ask(chat, m);
                }
                case "n" -> {
                    if (chat.step != Step.NAME || chat.startsAt == null || !chat.startsAt.equals(about.startsAt())) {
                        old(chat, m);
                        return;
                    }
                    chat.name = m.profileName() == null ? m.text() : m.profileName();
                    chat.step = Step.CONFIRM;
                    ask(chat, m);
                }
                case "ok" -> {
                    // Only the booking its own message described: any change since gave the chat another key, or none.
                    if (chat.bookingKey == null || !chat.bookingKey.equals(about.bookingKey())) {
                        text(
                                chat,
                                t(
                                        chat,
                                        "That message is an old one, so nothing more was booked.",
                                        "Mesajul acela e vechi, așa că nu am rezervat nimic în plus."));
                        buttons(chat, m);
                        return;
                    }
                    chat.step = Step.CONFIRM;
                    book(chat, m);
                }
                case "c" -> {
                    chat.pendingCancel = null;
                    cancel(chat, UUID.fromString(value));
                }
                default -> ask(chat, m);
            }
        } catch (IllegalArgumentException | java.time.DateTimeException e) {
            // An id this version does not know.
            old(chat, m);
        }
    }

    /** A button that no longer means anything: says so, and shows where the chat is now. */
    private void old(Chat chat, IncomingMessage m) {
        text(
                chat,
                t(
                        chat,
                        "That message is an old one. Let's go on from here.",
                        "Mesajul acela e vechi. Continuăm de aici."));
        buttons(chat, m);
    }

    /** Asks the question of the chat's step, skipping a step that has only one answer. */
    private void ask(Chat chat, IncomingMessage m) {
        if (chat.step == Step.VENUE) {
            text(
                    chat,
                    t(
                            chat,
                            "Which venue would you like to book at? Write its name.",
                            "La ce bază vrei să rezervi? Scrie numele ei."));
            return;
        }
        if (chat.step == Step.DONE) {
            menu(chat);
            return;
        }
        Optional<Venue> found = calendar.venue(chat.venueId);
        if (found.isEmpty()) {
            chat.restart(false);
            ask(chat, m);
            return;
        }
        Venue venue = found.get();
        switch (chat.step) {
            case SPORT -> {
                List<String> sports = venue.sportIds();
                if (sports.size() == 1) {
                    chat.sportId = sports.getFirst();
                    chat.step = Step.DAY;
                    ask(chat, m);
                    return;
                }
                List<Choice> choices = sports.stream()
                        .map(s -> new Choice(chat.about("s:" + s), texts.sport(chat, s)))
                        .toList();
                String body = venue.name() + ". " + t(chat, "What would you like to play?", "Ce vrei să joci?");
                if (choices.size() <= WhatsAppSender.MAX_BUTTONS) {
                    sender.buttons(chat.phone, body, choices);
                } else {
                    sender.list(chat.phone, body, t(chat, "Sports", "Sporturi"), choices);
                }
            }
            case DAY ->
                sender.list(chat.phone, t(chat, "Which day?", "În ce zi?"), t(chat, "Days", "Zile"), days(chat, venue));
            case LENGTH -> {
                List<Integer> lengths = venue.rules().lengthsMinutes();
                if (lengths.size() == 1) {
                    chat.lengthMinutes = lengths.getFirst();
                    chat.page = 0;
                    chat.step = Step.TIME;
                    ask(chat, m);
                    return;
                }
                List<Choice> choices = lengths.stream()
                        .map(l -> new Choice(chat.about("l:" + l), l + " min"))
                        .toList();
                if (choices.size() <= WhatsAppSender.MAX_BUTTONS) {
                    sender.buttons(chat.phone, t(chat, "How long?", "Cât timp?"), choices);
                } else {
                    sender.list(chat.phone, t(chat, "How long?", "Cât timp?"), t(chat, "Lengths", "Durate"), choices);
                }
            }
            case TIME -> askTime(chat, venue);
            case NAME -> {
                if (chat.name != null) {
                    chat.step = Step.CONFIRM;
                    ask(chat, m);
                    return;
                }
                String question = t(chat, "What name should the booking be under?", "Pe ce nume fac rezervarea?");
                if (m.profileName() != null && !m.profileName().isBlank()) {
                    sender.buttons(
                            chat.phone,
                            question + " " + t(chat, "Or write another one.", "Sau scrie altul."),
                            List.of(new Choice(chat.about("n:profile"), m.profileName())));
                } else {
                    text(chat, question);
                }
            }
            case CONFIRM -> {
                if (chat.bookingKey == null) {
                    chat.bookingKey = UUID.randomUUID();
                }
                Instant end = chat.startsAt.plusSeconds(chat.lengthMinutes * 60L);
                String summary = texts.sport(chat, chat.sportId) + t(chat, " at ", " la ") + venue.name() + ", "
                        + Texts.day(chat, Texts.localDay(chat.startsAt)) + ", " + Texts.hours(chat.startsAt, end)
                        + t(chat, ", under the name ", ", pe numele ") + chat.name + ". "
                        // The venue gets the name and the WhatsApp number with the booking; the player is told first.
                        + t(
                                chat,
                                venue.name() + " will see your name and phone number.",
                                venue.name() + " va vedea numele și numărul tău de telefon.");
                chat.remember(false, summary);
                sender.buttons(
                        chat.phone,
                        summary,
                        List.of(
                                new Choice(chat.about("ok"), t(chat, "Book", "Rezervă")),
                                new Choice(chat.about("chg"), t(chat, "Another time", "Altă oră"))));
            }
            default -> menu(chat);
        }
    }

    private List<Choice> days(Chat chat, Venue venue) {
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        int count = Math.min(venue.rules().maxDaysAhead() + 1, WhatsAppSender.MAX_ROWS);
        List<Choice> rows = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            LocalDate d = today.plusDays(i);
            rows.add(new Choice(chat.about("d:" + d), Texts.dayShort(chat, d, today)));
        }
        return rows;
    }

    private void askTime(Chat chat, Venue venue) {
        List<Slot> slots = calendar.availability(venue.id(), chat.day, chat.sportId, chat.lengthMinutes);
        if (slots.isEmpty()) {
            chat.step = Step.DAY;
            sender.list(
                    chat.phone,
                    t(
                            chat,
                            "There are no free times on " + Texts.day(chat, chat.day) + ". Pick another day.",
                            "Nu mai sunt ore libere " + Texts.day(chat, chat.day) + ". Alege altă zi."),
                    t(chat, "Days", "Zile"),
                    days(chat, venue));
            return;
        }
        int from = Math.min(chat.page * TIMES_PER_PAGE, Math.max(0, slots.size() - 1));
        List<Slot> page = slots.subList(from, Math.min(slots.size(), from + TIMES_PER_PAGE));
        List<Choice> rows = new ArrayList<>();
        page.forEach(s -> rows.add(
                new Choice(chat.about("t:" + s.startsAt().getEpochSecond()), Texts.hours(s.startsAt(), s.endsAt()))));
        if (from + TIMES_PER_PAGE < slots.size()) {
            rows.add(new Choice(chat.about("m:" + (chat.page + 1)), t(chat, "Later", "Mai târziu")));
        }
        sender.list(
                chat.phone,
                t(
                        chat,
                        "Free times on " + Texts.day(chat, chat.day) + ".",
                        "Ore libere " + Texts.day(chat, chat.day) + "."),
                t(chat, "Times", "Ore"),
                rows);
    }

    private void book(Chat chat, IncomingMessage m) {
        if (chat.step != Step.CONFIRM || chat.startsAt == null || chat.bookingKey == null) {
            ask(chat, m);
            return;
        }
        Venue venue = calendar.venue(chat.venueId).orElse(null);
        if (venue == null) {
            chat.restart(false);
            ask(chat, m);
            return;
        }
        Outcome o = calendar.book(
                venue.id(),
                new VenueCalendar.NewBooking(
                        chat.sportId, chat.startsAt, chat.lengthMinutes, chat.name, "+" + chat.phone),
                chat.bookingKey);
        if (o.booking() != null) {
            Booking b = o.booking();
            String when = Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt());
            if ("pending".equals(b.status())) {
                text(
                        chat,
                        t(
                                chat,
                                "Request sent to " + venue.name() + " for " + when + ". You'll get their answer here.",
                                "Am trimis cererea la " + venue.name() + " pentru " + when
                                        + ". Primești răspunsul aici."));
            } else {
                // The venue gets the name and the WhatsApp number with the booking: said with it, and one tap undoes
                // it.
                String body = t(
                        chat,
                        "Booked: " + when + ", at " + venue.name() + ", under the name " + b.customerName() + ". "
                                + venue.name() + " sees your name and phone number.",
                        "Gata, ai rezervat: " + when + ", la " + venue.name() + ", pe numele " + b.customerName() + ". "
                                + venue.name() + " vede numele și numărul tău de telefon.");
                chat.remember(false, body);
                sender.buttons(chat.phone, body, List.of(new Choice("c:" + b.id(), t(chat, "Cancel it", "Anulează"))));
            }
            chat.restart(true);
            chat.step = Step.DONE;
            return;
        }
        chat.bookingKey = null;
        chat.page = 0;
        chat.step = Step.TIME;
        text(
                chat,
                "slot-taken".equals(o.refusal())
                        ? t(
                                chat,
                                "Someone just took that time. Pick another one.",
                                "Cineva tocmai a luat ora asta. Alege alta.")
                        : t(
                                chat,
                                "That time can't be booked any more. Pick another one.",
                                "Ora asta nu mai poate fi rezervată. Alege alta."));
        ask(chat, m);
    }

    private void showMine(Chat chat) {
        List<Booking> mine = calendar.upcoming("+" + chat.phone);
        if (mine.isEmpty()) {
            sender.buttons(
                    chat.phone,
                    t(chat, "You have no upcoming bookings.", "Nu ai nicio rezervare."),
                    List.of(new Choice("menu:new", t(chat, "New booking", "Rezervare nouă"))));
            return;
        }
        Map<UUID, String> venues = new HashMap<>();
        StringBuilder s = new StringBuilder(t(chat, "Your bookings:", "Rezervările tale:"));
        for (Booking b : mine) {
            s.append("\n")
                    .append(Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt()))
                    .append(", ")
                    .append(venueName(venues, b.venueId()));
            if ("pending".equals(b.status())) {
                s.append(t(chat, " (waiting for the venue)", " (așteaptă confirmarea bazei)"));
            }
        }
        sender.buttons(
                chat.phone,
                s.toString(),
                List.of(
                        new Choice("menu:new", t(chat, "New booking", "Rezervare nouă")),
                        new Choice("menu:cancel", t(chat, "Cancel one", "Anulează una"))));
    }

    private void askWhichToCancel(Chat chat) {
        List<Booking> mine = calendar.upcoming("+" + chat.phone);
        if (mine.isEmpty()) {
            showMine(chat);
            return;
        }
        Map<UUID, String> venues = new HashMap<>();
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        List<Choice> rows = mine.stream()
                .limit(WhatsAppSender.MAX_ROWS)
                .map(b -> new Choice(
                        "c:" + b.id(),
                        Texts.dayShort(chat, Texts.localDay(b.startsAt()), today) + " " + Texts.time(b.startsAt()),
                        b.courtName() + ", " + venueName(venues, b.venueId())))
                .toList();
        sender.list(
                chat.phone,
                t(chat, "Which booking do you want to cancel?", "Ce rezervare vrei să anulezi?"),
                t(chat, "Bookings", "Rezervări"),
                rows);
    }

    private void cancel(Chat chat, UUID bookingId) {
        boolean mine = calendar.upcoming("+" + chat.phone).stream().anyMatch(b -> b.id().equals(bookingId));
        if (!mine) {
            // Cancelled already, over, or not theirs: never said which.
            text(
                    chat,
                    t(
                            chat,
                            "That booking isn't among your upcoming ones any more.",
                            "Rezervarea aceea nu mai e printre cele viitoare."));
            showMine(chat);
            return;
        }
        Outcome o = calendar.cancel(bookingId);
        if (o.booking() != null) {
            Booking b = o.booking();
            text(
                    chat,
                    t(
                            chat,
                            "Cancelled: " + Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt()) + ".",
                            "Am anulat: " + Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt()) + "."));
            return;
        }
        text(
                chat,
                switch (o.refusal()) {
                    case "too-late-to-cancel" ->
                        t(
                                chat,
                                "It's too late to cancel here. Call the venue.",
                                "E prea târziu să anulezi aici. Sună la bază.");
                    case "booking-past" -> t(chat, "That booking has already started.", "Rezervarea a început deja.");
                    default ->
                        t(
                                chat,
                                "That booking can't be cancelled here. Call the venue.",
                                "Rezervarea asta nu poate fi anulată aici. Sună la bază.");
                });
    }

    private void menu(Chat chat) {
        chat.step = Step.DONE;
        sender.buttons(
                chat.phone,
                t(chat, "What would you like to do?", "Ce vrei să faci?"),
                List.of(
                        new Choice("menu:new", t(chat, "New booking", "Rezervare nouă")),
                        new Choice("menu:mine", t(chat, "My bookings", "Rezervările mele")),
                        new Choice("lang", t(chat, "Română", "English"))));
    }

    private String venueName(Map<UUID, String> cache, UUID id) {
        return cache.computeIfAbsent(id, k -> calendar.venue(k).map(Venue::name).orElse(""));
    }

    private void text(Chat chat, String body) {
        chat.remember(false, body);
        sender.text(chat.phone, body);
    }
}
