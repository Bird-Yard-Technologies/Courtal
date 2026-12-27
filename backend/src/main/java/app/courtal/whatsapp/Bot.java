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
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * The booking conversation (COURTAL-224, decision D30). A player opens a venue's link ("Rezervare demo"), picks the
 * sport, day, length and a free time, gives a name once and confirms; the booking goes into the venue calendar. "My
 * bookings", "cancel" and the language work at any point. Choices are WhatsApp buttons and lists. Without the language
 * model it still understands the common words and simple answers, and says so when it does not (COURTAL-311).
 */
@Component
class Bot implements MessageHandler {

    private static final Logger log = LoggerFactory.getLogger(Bot.class);

    /** Times per list: Meta allows 10 rows, and the last two are "Later" and "Another day". */
    private static final int TIMES_PER_PAGE = 8;

    private static final Set<String> BOOK = Set.of(
            "rezervare",
            "rezerva",
            "rezervare noua",
            "book",
            "booking",
            "new booking",
            "vreau sa rezerv",
            "vreau o rezervare",
            "vreau sa rezerv un teren",
            "i want to book",
            "start");
    private static final Set<String> GREETINGS = Set.of(
            "salut",
            "salutare",
            "buna",
            "buna ziua",
            "buna seara",
            "buna dimineata",
            "neata",
            "servus",
            "hello",
            "hi",
            "hey",
            "good morning",
            "good afternoon",
            "good evening");
    private static final Set<String> THANKS =
            Set.of("multumesc", "multumesc mult", "mersi", "mersi mult", "ms", "merci", "thanks", "thank you", "thx");
    private static final Set<String> STOP = Set.of(
            "stop",
            "renunt",
            "renunta",
            "las",
            "lasa",
            "nu mai vreau",
            "nu mai rezerv",
            "don t book",
            "iesire",
            "exit",
            "quit");

    /** The labels of the last row of a list that goes on. */
    private static final Set<String> LATER = Set.of("mai tarziu", "zilele urmatoare", "later", "later days");

    private static final Set<String> CHANGE_MORE = Set.of("schimba altceva", "change more");
    private static final Set<String> YES = Set.of(
            "da",
            "ok",
            "okay",
            "sigur",
            "confirm",
            "da confirm",
            "da conecteaza",
            "perfect",
            "yes",
            "yep",
            "sure",
            "yes link it");
    private static final Set<String> NO =
            Set.of("nu", "no", "nope", "nu multumesc", "no thanks", "pastreaza", "keep it");
    private static final Set<String> BACK = Set.of("inapoi", "back", "go back");
    private static final Map<String, String> CHANGE = Map.ofEntries(
            Map.entry("alta zi", "day"),
            Map.entry("alta data", "day"),
            Map.entry("schimba ziua", "day"),
            Map.entry("another day", "day"),
            Map.entry("change the day", "day"),
            Map.entry("alta ora", "time"),
            Map.entry("schimba ora", "time"),
            Map.entry("alege alta ora", "time"),
            Map.entry("pick another time", "time"),
            Map.entry("another time", "time"),
            Map.entry("change the time", "time"),
            Map.entry("alta durata", "length"),
            Map.entry("schimba durata", "length"),
            Map.entry("another length", "length"),
            Map.entry("change the length", "length"),
            Map.entry("alt nume", "name"),
            Map.entry("schimba numele", "name"),
            Map.entry("another name", "name"),
            Map.entry("change the name", "name"),
            Map.entry("alt sport", "sport"),
            Map.entry("another sport", "sport"),
            Map.entry("alta baza", "venue"),
            Map.entry("another venue", "venue"));
    private static final Map<String, Integer> DAYS = Map.of(
            "azi", 0, "astazi", 0, "diseara", 0, "today", 0, "tonight", 0, "maine", 1, "tomorrow", 1, "poimaine", 2);
    private static final Map<String, Integer> WEEKDAYS = Map.ofEntries(
            Map.entry("luni", 1),
            Map.entry("marti", 2),
            Map.entry("miercuri", 3),
            Map.entry("joi", 4),
            Map.entry("vineri", 5),
            Map.entry("sambata", 6),
            Map.entry("duminica", 7),
            Map.entry("monday", 1),
            Map.entry("tuesday", 2),
            Map.entry("wednesday", 3),
            Map.entry("thursday", 4),
            Map.entry("friday", 5),
            Map.entry("saturday", 6),
            Map.entry("sunday", 7));
    /** As the bot writes them: "Mie 30 dec". */
    private static final Map<String, Integer> SHORT_WEEKDAYS = Map.ofEntries(
            Map.entry("lun", 1),
            Map.entry("mar", 2),
            Map.entry("mie", 3),
            Map.entry("vin", 5),
            Map.entry("sam", 6),
            Map.entry("dum", 7),
            Map.entry("mon", 1),
            Map.entry("tue", 2),
            Map.entry("wed", 3),
            Map.entry("thu", 4),
            Map.entry("fri", 5),
            Map.entry("sat", 6),
            Map.entry("sun", 7));
    /** "19", "19 00" (the colon is gone by then), "19 00-20 00". */
    private static final Pattern CLOCK_TIME =
            Pattern.compile("(\\d{1,2})(?: (\\d{2}))?(?: ?- ?(\\d{1,2})(?: (\\d{2}))?)?");

    /** "10 ianuarie", "january 10", "10 01". */
    private static final Pattern DATE = Pattern.compile("(\\d{1,2}) (\\d{1,2}|[a-z]+)|([a-z]+) (\\d{1,2})");

    private static final List<Set<String>> MONTHS = List.of(
            Set.of("ian", "ianuarie", "jan", "january"),
            Set.of("feb", "februarie", "february"),
            Set.of("mar", "martie", "march"),
            Set.of("apr", "aprilie", "april"),
            Set.of("mai", "may"),
            Set.of("iun", "iunie", "jun", "june"),
            Set.of("iul", "iulie", "jul", "july"),
            Set.of("aug", "august"),
            Set.of("sep", "sept", "septembrie", "september"),
            Set.of("oct", "octombrie", "october"),
            Set.of("noi", "noiembrie", "nov", "november"),
            Set.of("dec", "decembrie", "december"));

    /** A sport is not a venue's name, also when a venue has it in its name. */
    private static final Map<String, String> SPORTS = Map.of(
            "tenis", "tennis",
            "tennis", "tennis",
            "padel", "padel",
            "fotbal", "football",
            "football", "football",
            "volei", "volleyball",
            "volleyball", "volleyball",
            "baschet", "basketball",
            "basketball", "basketball");

    /** Words around a sport that still name no venue: "vreau sa joc tenis". */
    private static final Pattern FILLER = Pattern.compile(
            "\\b(vreau|as vrea|sa|joc|jucam|rezerv|un|o|teren|de|la|i|want|to|" + "play|book|a|court|for)\\b");

    private static final Pattern WHERE =
            Pattern.compile("\\b(unde|adresa|locatia|locatie|where|address|location|directions)\\b");
    private static final Pattern HOURS = Pattern.compile(
            "\\b(program|programul|orar|orarul|deschis|deschisi|deschideti|inchideti|open|opening|close|hours)\\b");
    private static final Pattern THERE = Pattern.compile(
            "\\b(parcare|parcarea|parchez|parking|park|vestiar|vestiare|dus|dusuri|rachete|racheta|echipament|"
                    + "changing|shower|showers|racket|rackets|equipment)\\b");
    private static final Pattern PHONE = Pattern.compile("\\b(telefon|telefonul|phone)\\b");

    private static final String LINK = "link_number";
    private static final String UNLINK_NUMBER = "unlink_number";

    private static final Pattern PRICE =
            Pattern.compile("\\b(cat costa|cat e|pret|pretul|preturi|preturile|tarif|tarife|how much|price|prices)\\b");
    /** Words that say a player wants to book, not a venue's name. */
    private static final Pattern WANTS_TO_BOOK =
            Pattern.compile("\\b(rezerv\\w*|teren\\w*|vreau|as vrea|book|court|courts|want)\\b");

    private static final Set<String> MENU = Set.of("meniu", "menu", "ajutor", "help");
    private static final Set<String> MINE =
            Set.of("rezervarile mele", "rezervari", "rezervarile", "my bookings", "bookings");
    private static final Set<String> CANCEL = Set.of("anuleaza", "anulare", "anulez", "cancel");
    /** A booking already made, also in the middle of a new one. */
    private static final Set<String> CANCEL_ONE =
            Set.of("anuleaza una", "anuleaza o rezervare", "cancel one", "cancel a booking");

    private static final Set<String> UNLINK = Set.of("deconectare", "deconecteaza", "disconnect", "unlink");
    /** The message the app's link types in: "Conectare K7M2Q9XD" (COURTAL-273). */
    private static final Pattern LINK_CODE = Pattern.compile(
            "(?:conectare|connect)\\s+([a-z0-9]{" + WhatsAppLinks.CODE_LENGTH + "})", Pattern.CASE_INSENSITIVE);

    private static final Set<String> REMINDERS_OFF = Set.of(
            "fara reamintiri",
            "opreste reamintirile",
            "nu mai trimite reamintiri",
            "stop reminders",
            "no reminders",
            "reminders off");
    private static final Set<String> REMINDERS_ON = Set.of(
            "reamintiri",
            "porneste reamintirile",
            "trimite reamintiri",
            "reminders",
            "start reminders",
            "reminders on");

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
    private final WhatsAppLinks links;

    Bot(
            WhatsAppChats chats,
            VenueCalendar calendar,
            WhatsAppSender sender,
            Texts texts,
            Clock clock,
            Assistant assistant,
            VoiceNotes voice,
            AiBudget budget,
            WhatsAppLinks links) {
        this.budget = budget;
        this.links = links;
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
                                + ". Until then, you can book courts with buttons.",
                        "Ai ajuns la limita lunii pentru mesaje scrise și vocale. Le înțeleg din nou din "
                                + Texts.date(chat, budget.nextMonth())
                                + ". Până atunci, poți rezerva terenuri cu butoane.");
        if (chat.history.stream().noneMatch(turn -> turn.text().equals(why))) {
            text(chat, why);
        }
    }

    private static String nearlySpent(Chat chat) {
        return t(
                chat,
                "You're close to this month's limit for written and voice messages. After it, you can still "
                        + "book courts with buttons.",
                "Ești aproape de limita lunii pentru mesaje scrise și vocale. După ea, poți rezerva "
                        + "terenuri în continuare, cu butoane.");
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
        // A typed yes answers the summary only when nothing else was said in between (COURTAL-369).
        Integer toldRon = chat.toldRon;
        chat.toldRon = null;
        if (choice == null) {
            java.util.regex.Matcher code = LINK_CODE.matcher(m.text().trim());
            if (code.matches()) {
                // Before the history: a code is never kept, nor sent to the language model.
                proposeLink(chat, code.group(1));
                return;
            }
        }
        chat.remember(true, m.text());
        if (choice != null) {
            choose(chat, m, choice);
            return;
        }
        if (ENGLISH.contains(said) || ROMANIAN.contains(said)) {
            chat.language = ENGLISH.contains(said) ? "en" : "ro";
            if (chat.bookingStarted()) {
                ask(chat, m);
            } else {
                menu(chat);
            }
            return;
        }
        if (chat.pending != null && (YES.contains(said) || NO.contains(said))) {
            if (YES.contains(said)) {
                agreed(chat);
            } else {
                chat.pending = null;
                text(chat, nothingChanged(chat));
            }
            return;
        }
        if (!assistant.on()) {
            // Another subject: a later yes answers that one. The language model sees the question and can tell.
            chat.pending = null;
        }
        if (MINE.contains(said)) {
            showMine(chat);
            return;
        }
        if (CANCEL.contains(said)) {
            if (chat.bookingStarted()) {
                leave(chat);
            } else {
                askWhichToCancel(chat, 0);
            }
            return;
        }
        if (CANCEL_ONE.contains(said)) {
            askWhichToCancel(chat, 0);
            return;
        }
        if (MENU.contains(said)) {
            menu(chat);
            return;
        }
        if (UNLINK.contains(said)) {
            proposeUnlink(chat);
            return;
        }
        if (REMINDERS_OFF.contains(said) || REMINDERS_ON.contains(said)) {
            setReminders(chat, REMINDERS_ON.contains(said));
            return;
        }
        if (BOOK.contains(said) && !assistant.on() && chat.step != Step.CONFIRM) {
            chat.restart(true);
            ask(chat, m);
            return;
        }
        if (chat.step == Step.NAME && !m.text().isBlank() && assistant.on()) {
            if (!command(chat, m, said, toldRon)) {
                setName(chat, m);
            }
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
                case AGREED -> {
                    agreed(chat);
                    return;
                }
                case PROPOSED_ACTION -> {
                    chat.remember(false, r.text());
                    sender.buttons(
                            chat.phone,
                            r.text(),
                            List.of(
                                    new Choice("ga:" + chat.pending.key(), t(chat, "Yes", "Da")),
                                    new Choice("gn", t(chat, "No", "Nu"))));
                    return;
                }
                case REMINDERS_ON, REMINDERS_OFF -> {
                    setReminders(chat, r.kind() == Assistant.Kind.REMINDERS_ON);
                    return;
                }
                case LIMIT_REACHED -> sayLimit(chat);
                case NOT_HANDLED -> {
                    // The buttons below.
                }
            }
            if (BOOK.contains(said)) {
                // No venue's name: without the model, it starts a booking.
                chat.restart(true);
                ask(chat, m);
                return;
            }
        }
        if (command(chat, m, said, toldRon)) {
            return;
        }
        // "Rezervare demo", "Book demo": the venue's link.
        for (String word : List.of("rezervare ", "rezerva ", "book ")) {
            if (said.startsWith(word)) {
                String raw = m.text().trim();
                chat.hello = hello(chat);
                findVenue(chat, m, said.substring(word.length()).trim(), raw.substring(raw.indexOf(' ') + 1));
                return;
            }
        }
        if (chat.step == Step.VENUE || chat.isNew) {
            if (chat.isNew) {
                chat.hello = hello(chat);
            }
            findVenue(chat, m, said, m.text());
            return;
        }
        if (chat.step == Step.NAME) {
            setName(chat, m);
            return;
        }
        if (typedAnswer(chat, m, said)) {
            return;
        }
        if (chat.step == Step.DONE) {
            menu(chat, t(chat, "I didn't get that. ", "Nu am înțeles. "));
            return;
        }
        text(
                chat,
                t(
                        chat,
                        "I didn't get that. Choose one of the options below, or write cancel to stop.",
                        "Nu am înțeles. Alege una dintre variantele de mai jos sau scrie „anulare” ca să renunți."));
        ask(chat, m);
    }

    /** The player said yes to {@link Chat#pending}. */
    private void agreed(Chat chat) {
        Chat.Pending pending = chat.pending;
        switch (pending.tool()) {
            case LINK -> {
                chat.pending = null;
                linked(chat, links.linkHash(String.valueOf(pending.input().get("code")), chat.phone));
            }
            case UNLINK_NUMBER -> {
                chat.pending = null;
                unlink(chat);
            }
            default -> assistant.perform(chat).forEach(body -> text(chat, body));
        }
    }

    private static String nothingChanged(Chat chat) {
        return t(chat, "OK, nothing has changed.", "Bine, nu am schimbat nimic.");
    }

    private static String hello(Chat chat) {
        return t(chat, "Hello. ", "Salut. ");
    }

    /**
     * The words that work without the language model, and at the question about the name even with it (COURTAL-311):
     * greetings, thanks, stop, yes and no, going back, and changing one answer. Returns whether it was one of them.
     * {@code toldRon} is the price in the summary, if that was the last thing said.
     */
    private boolean command(Chat chat, IncomingMessage m, String said, Integer toldRon) {
        UUID cancelling = chat.pendingCancel;
        chat.pendingCancel = null;
        if (cancelling != null && YES.contains(said)) {
            cancel(chat, cancelling);
            return true;
        }
        if (cancelling != null && NO.contains(said)) {
            keep(chat);
            return true;
        }
        if (GREETINGS.contains(said)) {
            if (chat.bookingStarted()) {
                text(chat, hello(chat) + t(chat, "Let's go on with your booking.", "Continuăm rezervarea."));
                ask(chat, m);
            } else if (chat.venueId == null) {
                welcome(chat);
            } else {
                menu(chat, hello(chat));
            }
            return true;
        }
        if (THANKS.contains(said)) {
            text(
                    chat,
                    t(
                            chat,
                            "You're welcome. Write menu when you need something else.",
                            "Cu plăcere. Scrie „meniu” când mai ai nevoie de ceva."));
            return true;
        }
        if (STOP.contains(said)) {
            if (chat.bookingStarted()) {
                leave(chat);
            } else {
                text(
                        chat,
                        t(
                                chat,
                                "OK. Write menu when you need something else.",
                                "Bine. Scrie „meniu” când mai ai nevoie de ceva."));
            }
            return true;
        }
        if (chat.step == Step.CONFIRM && (YES.contains(said) || said.equals("rezerva") || said.equals("book"))) {
            if (toldRon == null) {
                ask(chat, m);
            } else {
                book(chat, m, toldRon);
            }
            return true;
        }
        if (chat.step == Step.CONFIRM && NO.contains(said)) {
            changes(chat);
            return true;
        }
        Venue here = chat.venueId == null ? null : calendar.venue(chat.venueId).orElse(null);
        if (PRICE.matcher(said).find()) {
            String prices = here == null ? null : prices(chat, here);
            text(
                    chat,
                    prices != null
                            ? prices
                            : t(
                                    chat,
                                    "The price is next to each free time, and you see it again before you book.",
                                    "Prețul apare lângă fiecare oră liberă și îl vezi încă o dată înainte să rezervi."));
            buttons(chat, m);
            return true;
        }
        if (here != null && PHONE.matcher(said).find()) {
            text(
                    chat,
                    here.phone() != null
                            ? Texts.call(chat, here)
                            : t(
                                    chat,
                                    "I don't have a phone number for " + here.name() + ".",
                                    "Nu am un număr de telefon pentru " + here.name() + "."));
            buttons(chat, m);
            return true;
        }
        if (chat.step == Step.CONFIRM && CHANGE_MORE.contains(said)) {
            changes(chat);
            return true;
        }
        if (here != null
                && (WHERE.matcher(said).find()
                        || HOURS.matcher(said).find()
                        || THERE.matcher(said).find())) {
            text(chat, about(chat, here, said));
            buttons(chat, m);
            return true;
        }
        if (BACK.contains(said)) {
            if (chat.bookingStarted()) {
                back(chat, m);
            } else {
                buttons(chat, m);
            }
            return true;
        }
        String what = CHANGE.get(said);
        return what != null && change(chat, m, what);
    }

    /**
     * What an hour costs on the chosen day, or on the first open one, a line for the courts that cost the same;
     * {@code null} when the venue set no prices.
     */
    private String prices(Chat chat, Venue venue) {
        LocalDate from = chat.day != null ? chat.day : LocalDate.now(clock.withZone(Texts.ZONE));
        for (LocalDate day = from; day.isBefore(from.plusWeeks(1)); day = day.plusDays(1)) {
            Map<String, List<String>> courts = new java.util.LinkedHashMap<>();
            for (VenueCalendar.CourtInfo c : calendar.info(venue.id(), day).courts()) {
                String line = c.prices().stream()
                        .filter(p -> p.perHourRon() > 0)
                        .map(p -> p.hours() + " " + Texts.lei(chat, p.perHourRon())
                                + (p.memberPerHourRon() == p.perHourRon()
                                        ? ""
                                        : " (" + Texts.lei(chat, p.memberPerHourRon())
                                                + t(chat, " with a membership)", " cu abonament)")))
                        .collect(java.util.stream.Collectors.joining(", "));
                if (!line.isEmpty() && (chat.sportId == null || c.sportIds().contains(chat.sportId))) {
                    courts.computeIfAbsent(line, k -> new ArrayList<>()).add(c.name());
                }
            }
            if (!courts.isEmpty()) {
                StringBuilder s = new StringBuilder(t(
                        chat,
                        "An hour at " + venue.name() + " on " + Texts.day(chat, day) + ":",
                        "O oră la " + venue.name() + ", " + Texts.day(chat, day) + ":"));
                courts.forEach((line, names) -> s.append("\n")
                        .append(String.join(", ", names))
                        .append(": ")
                        .append(line));
                return s.toString();
            }
        }
        return null;
    }

    /** What Courtal knows of what the player asked about the venue, and whom to call for the rest. */
    private String about(Chat chat, Venue venue, String said) {
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        VenueCalendar.Info info = calendar.info(venue.id(), today);
        List<String> lines = new ArrayList<>();
        if (WHERE.matcher(said).find() && info.address() != null) {
            lines.add(venue.name() + ": " + info.address() + ".");
        }
        if (HOURS.matcher(said).find()) {
            lines.addAll(openingHours(chat, info, today));
        }
        if (THERE.matcher(said).find() && info.about() != null) {
            lines.add(info.about());
        }
        String call = Texts.call(chat, venue);
        lines.add(
                lines.isEmpty()
                        ? t(chat, "I don't know that. ", "Nu știu asta. ") + call
                        : t(chat, "For anything else: ", "Pentru altceva: ")
                                + call.substring(0, 1).toLowerCase(Locale.ROOT)
                                + call.substring(1));
        return String.join("\n", lines);
    }

    /** From when the first court opens until the last one closes, in one line when every day of the week is the same. */
    private static List<String> openingHours(Chat chat, VenueCalendar.Info info, LocalDate today) {
        List<String> days = new ArrayList<>();
        for (int i = 0; i < 7; i++) {
            LocalDate day = today.plusDays(i);
            List<String> open = info.courts().stream()
                    .flatMap(c -> c.days().stream())
                    .filter(d -> d.day().equals(day))
                    .flatMap(d -> d.hours().stream())
                    .toList();
            days.add(
                    open.isEmpty()
                            ? t(chat, "closed", "închis")
                            : open.stream()
                                            .map(h -> h.substring(0, 5))
                                            .min(String::compareTo)
                                            .orElseThrow()
                                    + "-"
                                    + open.stream()
                                            .map(h -> h.substring(6))
                                            .max(String::compareTo)
                                            .orElseThrow());
        }
        if (days.stream().distinct().count() == 1) {
            return List.of(t(chat, "Every day: ", "În fiecare zi: ") + days.getFirst() + ".");
        }
        List<String> lines = new ArrayList<>();
        for (int i = 0; i < 7; i++) {
            lines.add(Texts.capital(Texts.day(chat, today.plusDays(i))) + ": " + days.get(i));
        }
        return lines;
    }

    /** What the bot is for, and the question about the venue, for a player who only said hello. */
    private void welcome(Chat chat) {
        chat.restart(false);
        text(
                chat,
                hello(chat)
                        + t(
                                chat,
                                "Here you can book a court, see your bookings or cancel one. Which venue would you like "
                                        + "to book at? Write its name.",
                                "Aici poți rezerva un teren, îți poți vedea rezervările sau poți anula una. La ce bază "
                                        + "vrei să rezervi? Scrie numele ei."));
    }

    /** Leaves the booking in progress, which was never made. */
    private void leave(Chat chat) {
        chat.restart(true);
        String made = calendar.upcoming("+" + chat.phone).isEmpty()
                ? ""
                : t(
                        chat,
                        " To cancel a booking you already have, open My bookings.",
                        " Ca să anulezi o rezervare făcută deja, deschide „Rezervările mele”.");
        menu(chat, t(chat, "OK, nothing was booked.", "Bine, am renunțat. Nu am rezervat nimic.") + made + " ");
    }

    /** One question back; from the first one, the sport or the venue. */
    private void back(Chat chat, IncomingMessage m) {
        Venue venue = calendar.venue(chat.venueId).orElse(null);
        boolean oneLength = venue != null && venue.rules().lengthsMinutes().size() == 1;
        boolean oneSport = venue != null && venue.sportIds().size() == 1;
        String to = switch (chat.step) {
            case NAME, CONFIRM -> "time";
            case TIME -> oneLength ? "day" : "length";
            case LENGTH -> "day";
            default -> oneSport ? "venue" : "sport";
        };
        if (!change(chat, m, to)) {
            ask(chat, m);
        }
    }

    /**
     * Asks one question of the booking in progress again, keeping the answers that do not depend on it. Returns false
     * if the booking has not come that far.
     */
    private boolean change(Chat chat, IncomingMessage m, String what) {
        boolean known = switch (what) {
            case "venue" -> true;
            case "sport" -> chat.venueId != null;
            case "day" -> chat.sportId != null;
            case "length" -> chat.day != null;
            case "time" -> chat.lengthMinutes != null && chat.day != null;
            case "name" -> chat.startsAt != null;
            default -> false;
        };
        if (!known) {
            return false;
        }
        chat.bookingKey = null;
        chat.page = 0;
        if (what.equals("name")) {
            chat.name = null;
            chat.step = Step.NAME;
            ask(chat, m);
            return true;
        }
        chat.startsAt = null;
        switch (what) {
            case "venue" -> chat.restart(false);
            case "sport" -> chat.restart(true);
            case "day" -> {
                // The length stays, so the next question is the time.
                chat.day = null;
                chat.step = Step.DAY;
            }
            case "length" -> {
                chat.lengthMinutes = null;
                chat.step = Step.LENGTH;
            }
            default -> chat.step = Step.TIME;
        }
        ask(chat, m);
        return true;
    }

    /** What can be changed before booking, as a list. */
    private void changes(Chat chat) {
        Venue venue = calendar.venue(chat.venueId).orElseThrow(() -> new VenueCalendar.Unavailable("No venue"));
        List<Choice> rows = new ArrayList<>();
        rows.add(new Choice(chat.about("e:time"), t(chat, "Another time", "Altă oră")));
        rows.add(new Choice(chat.about("e:day"), t(chat, "Another day", "Altă zi")));
        if (venue.rules().lengthsMinutes().size() > 1) {
            rows.add(new Choice(chat.about("e:length"), t(chat, "Another length", "Altă durată")));
        }
        if (venue.sportIds().size() > 1) {
            rows.add(new Choice(chat.about("e:sport"), t(chat, "Another sport", "Alt sport")));
        }
        rows.add(new Choice(chat.about("e:name"), t(chat, "Another name", "Alt nume")));
        rows.add(new Choice(chat.about("e:venue"), t(chat, "Another venue", "Altă bază")));
        rows.add(new Choice(chat.about("e:stop"), t(chat, "Don't book", "Nu mai rezerv")));
        sender.list(
                chat.phone,
                t(chat, "What would you like to change?", "Ce vrei să schimbi?"),
                t(chat, "Options", "Variante"),
                rows);
    }

    /** An answer typed instead of tapped, when it can only mean one of the choices. */
    private boolean typedAnswer(Chat chat, IncomingMessage m, String said) {
        Venue venue = chat.venueId == null ? null : calendar.venue(chat.venueId).orElse(null);
        if (venue == null) {
            return false;
        }
        String word = said.replaceFirst("^(la|at|ora|pe|on) ", "");
        switch (chat.step) {
            case SPORT -> {
                Optional<String> sport = venue.sportIds().stream()
                        .filter(s -> s.equals(word)
                                || Texts.fold(texts.sport(chat, s)).equals(word))
                        .findFirst();
                if (sport.isEmpty()) {
                    return false;
                }
                chat.sportId = sport.get();
                chat.step = Step.DAY;
            }
            case DAY -> {
                LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
                Integer ahead = DAYS.get(word);
                if (LATER.contains(said)) {
                    chat.page = (chat.page + 1) * (WhatsAppSender.MAX_ROWS - 1)
                                    <= venue.rules().maxDaysAhead()
                            ? chat.page + 1
                            : 0;
                    ask(chat, m);
                    return true;
                }
                Integer weekday = WEEKDAYS.getOrDefault(word, SHORT_WEEKDAYS.get(word));
                LocalDate day = ahead != null
                        ? today.plusDays(ahead)
                        : weekday != null
                                ? today.plusDays((weekday - today.getDayOfWeek().getValue() + 7) % 7)
                                : date(word, today);
                if (day == null) {
                    return false;
                }
                chat.page = 0;
                int most = venue.rules().maxDaysAhead();
                if (day.isAfter(today.plusDays(most))) {
                    String last = Texts.day(chat, today.plusDays(most));
                    text(
                            chat,
                            t(
                                    chat,
                                    "You can book there until " + last + ". Pick another day.",
                                    "Acolo poți rezerva până " + last + ". Alege altă zi."));
                    ask(chat, m);
                    return true;
                }
                if (!calendar.open(venue.id(), chat.sportId, day)) {
                    text(chat, closed(chat, venue, day));
                    ask(chat, m);
                    return true;
                }
                chat.day = day;
                chat.step = chat.lengthMinutes == null ? Step.LENGTH : Step.TIME;
            }
            case LENGTH -> {
                Optional<Integer> length = venue.rules().lengthsMinutes().stream()
                        .filter(l -> word.matches(l + "( ?(de )?(min|minute|minutes))?"))
                        .findFirst();
                if (length.isEmpty()) {
                    return false;
                }
                chat.lengthMinutes = length.get();
                chat.step = Step.TIME;
            }
            case TIME -> {
                if (LATER.contains(said)) {
                    chat.page += TIMES_PER_PAGE;
                    ask(chat, m);
                    return true;
                }
                java.util.regex.Matcher at = CLOCK_TIME.matcher(word);
                if (!at.matches()) {
                    return false;
                }
                int minute = at.group(2) == null ? 0 : Integer.parseInt(at.group(2));
                int hour = Integer.parseInt(at.group(1));
                if (hour > 23 || minute > 59) {
                    return false;
                }
                if (at.group(3) != null) {
                    // "18:00-20:00" also says how long, when that can be booked.
                    int length = Integer.parseInt(at.group(3)) * 60
                            + (at.group(4) == null ? 0 : Integer.parseInt(at.group(4)))
                            - hour * 60
                            - minute;
                    if (venue.rules().lengthsMinutes().contains(length)) {
                        chat.lengthMinutes = length;
                    }
                }
                Instant wanted =
                        chat.day.atTime(hour, minute).atZone(Texts.ZONE).toInstant();
                Optional<Slot> slot =
                        calendar.availability(venue.id(), chat.day, chat.sportId, chat.lengthMinutes).stream()
                                .filter(s -> s.startsAt().equals(wanted))
                                .findFirst();
                if (slot.isEmpty()) {
                    String time = Texts.time(wanted);
                    text(
                            chat,
                            calendar.canStart(venue.id(), chat.sportId, chat.lengthMinutes, wanted)
                                    ? t(
                                            chat,
                                            time + " is taken. These times are free.",
                                            "Ora " + time + " e ocupată. Acestea sunt libere.")
                                    : t(
                                            chat,
                                            "A booking can't start at " + time + " there. These times are free.",
                                            "Acolo nu poți începe la " + time + ". Acestea sunt orele libere."));
                    chat.near = wanted;
                } else {
                    chat.startsAt = slot.get().startsAt();
                    chat.step = chat.name == null ? Step.NAME : Step.CONFIRM;
                }
            }
            default -> {
                return false;
            }
        }
        ask(chat, m);
        return true;
    }

    /** The next such date, also with its weekday before it, or {@code null} if this is no date. */
    private static LocalDate date(String said, LocalDate today) {
        String first = said.split(" ")[0];
        boolean named = WEEKDAYS.containsKey(first) || SHORT_WEEKDAYS.containsKey(first);
        java.util.regex.Matcher d =
                DATE.matcher(named ? said.substring(first.length()).trim() : said);
        if (named && !d.matches()) {
            // "mar 10" is a date in March, not a Tuesday.
            d = DATE.matcher(said);
        }
        if (!d.matches()) {
            return null;
        }
        int day = Integer.parseInt(d.group(1) != null ? d.group(1) : d.group(4));
        String inMonth = d.group(1) != null ? d.group(2) : d.group(3);
        int month = 0;
        if (Character.isDigit(inMonth.charAt(0))) {
            month = Integer.parseInt(inMonth);
        } else {
            for (int i = 0; i < MONTHS.size(); i++) {
                if (MONTHS.get(i).contains(inMonth)) {
                    month = i + 1;
                }
            }
        }
        if (month < 1
                || month > 12
                || day < 1
                || day > YearMonth.of(today.getYear(), month).lengthOfMonth()) {
            return null;
        }
        LocalDate date = LocalDate.of(today.getYear(), month, day);
        return date.isBefore(today) ? date.plusYears(1) : date;
    }

    /** A name for the booking: letters, not a link, a number or one of the bot's own words. */
    private static boolean isName(String name) {
        String said = Texts.fold(name).replaceAll("[^a-z ]", "").trim();
        return name.length() >= 2
                && name.codePoints().filter(Character::isLetter).count() >= 2
                && name.codePoints().noneMatch(Character::isDigit)
                && !name.matches("(?is).*([@/\\\\]|www\\.|\\.(ro|com|net|org|eu)\\b).*")
                && !YES.contains(said)
                && !NO.contains(said)
                && !BOOK.contains(said)
                && !LATER.contains(said)
                && !DAYS.containsKey(said)
                && !WEEKDAYS.containsKey(said);
    }

    private void setName(Chat chat, IncomingMessage m) {
        String name = m.text().trim();
        if (!isName(name)) {
            text(
                    chat,
                    t(
                            chat,
                            "Write only the name, for example Andrei Popescu. To stop, write cancel.",
                            "Scrie doar numele, de exemplu Andrei Popescu. Ca să renunți, scrie „anulare”."));
            return;
        }
        chat.name = shortened(name);
        chat.step = Step.CONFIRM;
        if (assistant.on() && chat.bookingKey != null) {
            // The model already chose the booking; it only waited for the name.
            book(chat, m);
        } else {
            ask(chat, m);
        }
    }

    private static String shortened(String name) {
        return name.length() > 60 ? name.substring(0, 60).trim() : name;
    }

    /**
     * Asks before linking this number to the code's account, by its first name (COURTAL-273). The code may come from
     * someone else, whose account would get this number's bookings.
     */
    private void proposeLink(Chat chat, String code) {
        Optional<WhatsAppLinks.Account> account = links.accountFor(code, chat.phone);
        if (account.isEmpty()) {
            oldCode(chat);
            return;
        }
        String name = account.get().firstName();
        String whose = name == null || name.isBlank()
                ? t(chat, "the Courtal account that asked for this code", "contul Courtal care a cerut codul acesta")
                : t(chat, name + "'s Courtal account", "contul Courtal „" + name + "”");
        String question = account.get().elsewhere()
                ? t(
                        chat,
                        "This number is linked to another Courtal account. Move it to " + whose + "?",
                        "Numărul acesta e conectat la alt cont Courtal. Îl mut la " + whose + "?")
                : t(chat, "Link this number to " + whose + "?", "Conectez numărul acesta la " + whose + "?");
        chat.pending = new Chat.Pending(UUID.randomUUID(), LINK, Map.of("code", WhatsAppLinks.hash(code)), question);
        sender.buttons(
                chat.phone,
                question
                        + t(
                                chat,
                                " That account will see the court bookings made from here, and can cancel them. If you "
                                        + "didn't ask for this in Courtal, choose No.",
                                " Contul va vedea rezervările de teren făcute de aici și le va putea anula. Dacă nu ai "
                                        + "cerut tu asta în Courtal, alege Nu."),
                List.of(
                        new Choice("wl:" + code, t(chat, "Yes, link it", "Da, conectează")),
                        new Choice("wn", t(chat, "No", "Nu"))));
    }

    private void linked(Chat chat, Optional<WhatsAppLinks.Account> account) {
        if (account.isEmpty()) {
            oldCode(chat);
            return;
        }
        text(
                chat,
                t(
                        chat,
                        "Done, this number is linked to your Courtal account. To undo it, write disconnect.",
                        "Gata, numărul acesta e conectat la contul tău Courtal. Ca să renunți, scrie „deconectare”."));
    }

    /** The same answer for a code that was used, is too old or never existed. */
    private void oldCode(Chat chat) {
        text(
                chat,
                t(
                        chat,
                        "That code no longer works. Ask for a new one in Courtal, in your profile.",
                        "Codul acesta nu mai e valabil. Cere altul în Courtal, din profilul tău."));
    }

    private void proposeUnlink(Chat chat) {
        if (links.accountOf(chat.phone).isEmpty()) {
            text(
                    chat,
                    t(
                            chat,
                            "This number isn't linked to a Courtal account.",
                            "Numărul acesta nu e conectat la un cont Courtal."));
            return;
        }
        chat.pending = new Chat.Pending(
                UUID.randomUUID(),
                UNLINK_NUMBER,
                Map.of(),
                t(
                        chat,
                        "Unlink this number from your Courtal account?",
                        "Deconectez numărul acesta de la contul tău Courtal?"));
        sender.buttons(
                chat.phone,
                t(
                        chat,
                        "Unlink this number from your Courtal account? Your bookings stay, but the app won't show the "
                                + "ones made here.",
                        "Deconectez numărul acesta de la contul tău Courtal? Rezervările rămân, dar aplicația nu le va "
                                + "mai arăta pe cele făcute de aici."),
                List.of(new Choice("wu", t(chat, "Unlink it", "Deconectează")), new Choice("wn", t(chat, "No", "Nu"))));
    }

    private void unlink(Chat chat) {
        links.unlinkPhone(chat.phone);
        text(
                chat,
                t(
                        chat,
                        "Done. This number is no longer linked to a Courtal account. Your bookings stay.",
                        "Gata. Numărul acesta nu mai e conectat la un cont Courtal. Rezervările tale rămân."));
    }

    /** Reminders of bookings, here (COURTAL-280). With an account they come in Courtal instead, by its settings. */
    private void setReminders(Chat chat, boolean on) {
        chats.setReminders(chat.phone, on);
        if (on) {
            text(
                    chat,
                    t(
                            chat,
                            "Done. I'll remind you here 24 hours and 3 hours before each booking.",
                            "Gata. Îți reamintesc aici de fiecare rezervare, cu 24 de ore și cu 3 ore înainte."));
            return;
        }
        boolean account = links.accountOf(chat.phone).isPresent();
        text(
                chat,
                t(
                        chat,
                        "Done, no more reminders here." + (account ? " You'll get them in Courtal." : "")
                                + " To turn them on again, write: start reminders.",
                        "Gata, nu îți mai trimit reamintiri aici." + (account ? " Le primești în Courtal." : "")
                                + " Ca să le pornești din nou, scrie „pornește reamintirile”."));
    }

    /** Asks the player to confirm cancelling a booking they or the language model picked (decision D34). */
    private void proposeCancel(Chat chat, UUID bookingId) {
        Optional<Booking> booking = calendar.upcoming("+" + chat.phone).stream()
                .filter(b -> b.id().equals(bookingId))
                .findFirst();
        if (booking.isEmpty()) {
            notUpcoming(chat);
            return;
        }
        Booking b = booking.get();
        Optional<Venue> venue = calendar.venueOf(b);
        if (venue.isPresent()
                && Texts.cancelUntil(venue.get(), b.startsAt()).isBefore(clock.instant())
                && b.startsAt().isAfter(clock.instant())) {
            text(chat, Texts.tooLateToCancel(chat, venue.get(), b.startsAt()));
            return;
        }
        chat.pendingCancel = b.id();
        String where = venue.map(Venue::name).orElse("");
        String body = t(chat, "Cancel this booking: ", "Anulez rezervarea: ")
                + Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt())
                + (where.isEmpty() ? "" : t(chat, ", at ", ", la ") + where) + "?";
        chat.remember(false, body);
        sender.buttons(
                chat.phone,
                body,
                List.of(
                        new Choice("cy:" + b.id(), t(chat, "Cancel it", "Anulează")),
                        new Choice("keep", t(chat, "Keep it", "Păstrează"))));
    }

    /** Finds the venue by its link's word, then by name. {@code raw} is the same name as the player wrote it. */
    private void findVenue(Chat chat, IncomingMessage m, String text, String raw) {
        if (text.length() < 2) {
            welcome(chat);
            return;
        }
        Optional<Venue> bySlug = calendar.venueBySlug(text.replace(' ', '-'));
        if (bySlug.isPresent()) {
            chat.restart(false);
            chat.venueId = bySlug.get().id();
            chat.step = Step.SPORT;
            ask(chat, m);
            return;
        }
        Optional<Venue> notHere = calendar.notHere(text.replace(' ', '-'));
        if (notHere.isPresent()) {
            Venue v = notHere.get();
            chat.restart(false);
            text(
                    chat,
                    t(
                                    chat,
                                    v.name() + " doesn't take bookings on WhatsApp now. ",
                                    v.name() + " nu primește acum rezervări pe WhatsApp. ")
                            + Texts.call(chat, v));
            return;
        }
        String sport = SPORTS.get(
                FILLER.matcher(text).replaceAll(" ").replaceAll("\\s+", " ").trim());
        List<Venue> found = sport == null
                ? calendar.searchVenues(text)
                : calendar.names().stream()
                        .flatMap(n -> calendar.venue(n.id()).stream())
                        .filter(v -> v.sportIds().contains(sport))
                        .limit(WhatsAppSender.MAX_ROWS)
                        .toList();
        boolean guessed = sport == null && found.isEmpty();
        if (guessed) {
            found = VenueNames.closest(text, calendar.names()).stream()
                    .flatMap(n -> calendar.venue(n.id()).stream())
                    .toList();
        }
        if (found.isEmpty()) {
            noSuchVenue(chat, m, text, raw.trim());
            return;
        }
        chat.restart(false);
        if (found.size() == 1 && !guessed) {
            chat.venueId = found.getFirst().id();
            chat.step = Step.SPORT;
            ask(chat, m);
        } else {
            List<Choice> rows =
                    found.stream().map(v -> new Choice("v:" + v.id(), v.name())).toList();
            sender.list(chat.phone, t(chat, "Which venue?", "Care bază?"), t(chat, "Venues", "Baze"), rows);
        }
    }

    private void noSuchVenue(Chat chat, IncomingMessage m, String text, String raw) {
        String name = raw.length() > 60 ? raw.substring(0, 60).trim() + "..." : raw;
        String unknown = t(
                chat,
                "I couldn't find a venue called \"" + name + "\".",
                "Nu am găsit nicio bază cu numele „" + name + "”.");
        Optional<Venue> current = chat.venueId == null ? Optional.empty() : calendar.venue(chat.venueId);
        if (current.isPresent()) {
            // The booking in progress stays.
            chat.hello = "";
            text(
                    chat,
                    unknown
                            + t(
                                    chat,
                                    " We're still at " + current.get().name() + ".",
                                    " Suntem în continuare la " + current.get().name() + "."));
            buttons(chat, m);
            return;
        }
        if (chat.isNew) {
            welcome(chat);
            return;
        }
        chat.restart(false);
        // A sentence is no venue's name: quoting it back helps nobody.
        boolean sentence = text.split(" ").length > 5
                || WANTS_TO_BOOK.matcher(text).find()
                || YES.contains(text)
                || NO.contains(text);
        text(
                chat,
                sentence
                        ? t(
                                chat,
                                "Write only the name of the venue you want to book at.",
                                "Scrie doar numele bazei la care vrei să rezervi.")
                        : unknown
                                + t(
                                        chat,
                                        " Write its name as it appears on its sign or page.",
                                        " Scrie numele așa cum apare pe firma sau pagina ei."));
    }

    private void choose(Chat chat, IncomingMessage m, String choice) {
        String id = choice.contains("@") ? choice.substring(0, choice.indexOf('@')) : choice;
        String kind = id.contains(":") ? id.substring(0, id.indexOf(':')) : id;
        String value = id.contains(":") ? id.substring(id.indexOf(':') + 1) : "";
        try {
            Chat.About about = Chat.About.of(choice);
            if (!Set.of("c", "cy", "keep").contains(kind)) {
                // Going on to something else leaves the question about cancelling.
                chat.pendingCancel = null;
            }
            Chat.Pending pending = chat.pending;
            chat.pending = null;
            switch (kind) {
                case "ga" -> {
                    if (pending == null || !pending.key().toString().equals(value)) {
                        text(
                                chat,
                                t(
                                        chat,
                                        "That question is an old one. Tell me again what you want to do.",
                                        "Întrebarea asta e veche. Spune-mi din nou ce vrei să faci."));
                        return;
                    }
                    chat.pending = pending;
                    assistant.perform(chat).forEach(body -> text(chat, body));
                }
                case "gn" -> text(chat, nothingChanged(chat));
                case "menu" -> {
                    switch (value) {
                        case "mine" -> showMine(chat);
                        case "cancel" -> askWhichToCancel(chat, 0);
                        case "cancel-more" -> askWhichToCancel(chat, 1);
                        default -> {
                            chat.restart(true);
                            ask(chat, m);
                        }
                    }
                }
                case "keep" -> keep(chat);
                case "roff" -> setReminders(chat, false);
                case "wl" -> linked(chat, links.link(value, chat.phone));
                case "wu" -> unlink(chat);
                case "wn" -> text(chat, nothingChanged(chat));
                case "more" -> {
                    if (about.startsAt() == null) {
                        old(chat, m);
                        return;
                    }
                    restore(chat, about);
                    changes(chat);
                }
                case "e" -> {
                    if (about.venueId() == null) {
                        old(chat, m);
                        return;
                    }
                    if (value.equals("stop")) {
                        leave(chat);
                        return;
                    }
                    restore(chat, about);
                    if (!change(chat, m, value)) {
                        old(chat, m);
                    }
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
                    // Another day for the same length goes straight to its times.
                    chat.backTo(about, about.lengthMinutes() == null ? Step.LENGTH : Step.TIME);
                    chat.day = day;
                    ask(chat, m);
                }
                case "dm" -> {
                    if (about.sportId() == null) {
                        old(chat, m);
                        return;
                    }
                    int page = Integer.parseInt(value);
                    chat.backTo(about, Step.DAY);
                    chat.page = page;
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
                case "m", "mi", "chg" -> {
                    if (about.lengthMinutes() == null) {
                        old(chat, m);
                        return;
                    }
                    int from = switch (kind) {
                        case "m" -> Integer.parseInt(value) * TIMES_PER_PAGE;
                        case "mi" -> Integer.parseInt(value);
                        default -> 0;
                    };
                    chat.backTo(about, Step.TIME);
                    chat.page = from;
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
                    String name = m.profileName() == null
                            ? m.text().trim()
                            : m.profileName().trim();
                    if (!isName(name)) {
                        // From before the button was only offered for a name.
                        text(chat, t(chat, "Write a name for the booking.", "Scrie un nume pentru rezervare."));
                        return;
                    }
                    chat.name = shortened(name);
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
                    book(chat, m, value.isEmpty() ? null : Integer.valueOf(value));
                }
                case "c" -> proposeCancel(chat, UUID.fromString(value));
                case "cy" -> {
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

    /** Puts back the booking a button's message was about, before one of its answers is changed. */
    private static void restore(Chat chat, Chat.About about) {
        chat.backTo(about, Step.CONFIRM);
        chat.startsAt = about.startsAt();
        chat.bookingKey = about.bookingKey();
    }

    private void keep(Chat chat) {
        chat.pendingCancel = null;
        text(chat, t(chat, "OK, your booking stays.", "Bine, rezervarea rămâne."));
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
        String hello = chat.hello;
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
                String body = hello + venue.name() + ". " + t(chat, "What would you like to play?", "Ce vrei să joci?");
                if (choices.size() <= WhatsAppSender.MAX_BUTTONS) {
                    sender.buttons(chat.phone, body, choices);
                } else {
                    sender.list(chat.phone, body, t(chat, "Sports", "Sporturi"), choices);
                }
            }
            case DAY ->
                sender.list(
                        chat.phone,
                        hello + texts.sport(chat, chat.sportId) + t(chat, " at ", " la ") + venue.name() + ". "
                                + t(chat, "Which day?", "În ce zi?"),
                        t(chat, "Days", "Zile"),
                        days(chat, venue));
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
                if (m.profileName() != null && isName(m.profileName().trim())) {
                    sender.buttons(
                            chat.phone,
                            question + " " + t(chat, "Or write another one.", "Sau scrie altul."),
                            List.of(new Choice(
                                    chat.about("n:profile"),
                                    shortened(m.profileName().trim()))));
                } else {
                    text(chat, question);
                }
            }
            case CONFIRM -> {
                Optional<Slot> slot = calendar
                        .availability(venue.id(), Texts.localDay(chat.startsAt), chat.sportId, chat.lengthMinutes)
                        .stream()
                        .filter(s -> s.startsAt().equals(chat.startsAt))
                        .findFirst();
                if (slot.isEmpty()) {
                    gone(chat, m, false);
                    return;
                }
                VenueCalendar.Quote quote =
                        calendar.quote(venue.id(), slot.get(), chat.lengthMinutes, "+" + chat.phone);
                if (chat.bookingKey == null) {
                    chat.bookingKey = UUID.randomUUID();
                }
                Instant end = chat.startsAt.plusSeconds(chat.lengthMinutes * 60L);
                String summary = texts.sport(chat, chat.sportId) + t(chat, " at ", " la ") + venue.name() + ", "
                        + quote.courtName() + "\n"
                        + Texts.capital(Texts.day(chat, Texts.localDay(chat.startsAt))) + ", "
                        + Texts.hours(chat.startsAt, end) + "\n"
                        + t(chat, "Under the name ", "Pe numele ") + chat.name + "\n"
                        + terms(
                                chat,
                                venue,
                                quote.priceRon(),
                                quote.memberUntil() != null,
                                quote.memberUntil(),
                                chat.startsAt)
                        + (quote.membershipEnds() == null ? "" : membershipEnds(chat, quote.membershipEnds()) + "\n")
                        // The venue gets the name and the WhatsApp number with the booking; the player is told first.
                        + t(
                                chat,
                                venue.name() + " will see your name and phone number.",
                                venue.name() + " va vedea numele și numărul tău de telefon.");
                chat.toldRon = quote.priceRon();
                chat.toldCourt = quote.courtName();
                chat.remember(false, summary);
                sender.buttons(
                        chat.phone,
                        summary,
                        List.of(
                                new Choice(chat.about("ok:" + quote.priceRon()), t(chat, "Book", "Rezervă")),
                                new Choice(chat.about("chg"), t(chat, "Another time", "Altă oră")),
                                new Choice(chat.about("more"), t(chat, "Change more", "Schimbă altceva"))));
            }
            default -> menu(chat);
        }
    }

    /** The price and until when it can be cancelled, one line each. */
    private String terms(
            Chat chat, Venue venue, int priceRon, boolean member, LocalDate memberUntil, Instant startsAt) {
        StringBuilder s = new StringBuilder();
        if (priceRon > 0) {
            s.append(Texts.lei(chat, priceRon));
            if (member) {
                s.append(t(chat, " with your membership", " cu abonamentul tău"));
            }
            if (memberUntil != null) {
                s.append(t(chat, ", valid until ", ", valabil până pe ")).append(Texts.date(chat, memberUntil));
            }
            s.append(t(chat, ". You pay at the venue.\n", ". Plătești la bază.\n"));
        }
        Instant until = Texts.cancelUntil(venue, startsAt);
        return s.append(
                        until.isAfter(clock.instant())
                                ? t(
                                        chat,
                                        "You can cancel here until " + Texts.moment(chat, until) + ".\n",
                                        "Poți anula aici până " + Texts.moment(chat, until) + ".\n")
                                : t(
                                        chat,
                                        "It's too close to the start to cancel here afterwards.\n",
                                        "E prea aproape de începere ca să o mai poți anula aici.\n"))
                .toString();
    }

    private List<Choice> days(Chat chat, Venue venue) {
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        int count = venue.rules().maxDaysAhead() + 1;
        // A list takes ten rows: nine days and the way to the later ones, while there are more.
        int from = Math.min(chat.page * (WhatsAppSender.MAX_ROWS - 1), count - 1);
        boolean more = count - from > WhatsAppSender.MAX_ROWS;
        int to = more ? from + WhatsAppSender.MAX_ROWS - 1 : count;
        List<Choice> rows = new ArrayList<>();
        for (int i = from; i < to; i++) {
            LocalDate d = today.plusDays(i);
            if (!offered(chat, venue, d, today)) {
                continue;
            }
            rows.add(new Choice(chat.about("d:" + d), Texts.dayShort(chat, d, today)));
        }
        if (more) {
            rows.add(new Choice(chat.about("dm:" + (chat.page + 1)), t(chat, "Later days", "Zilele următoare")));
        }
        if (rows.isEmpty()) {
            // Closed for all of them, and a list needs a row.
            rows.add(new Choice(chat.about("e:venue"), t(chat, "Another venue", "Altă bază")));
        }
        return rows;
    }

    /** Not a day the venue is closed, nor today once its last free time is gone. */
    private boolean offered(Chat chat, Venue venue, LocalDate day, LocalDate today) {
        if (!day.equals(today)) {
            return calendar.open(venue.id(), chat.sportId, day);
        }
        int length = chat.lengthMinutes != null
                ? chat.lengthMinutes
                : venue.rules().lengthsMinutes().stream().min(Integer::compare).orElseThrow();
        return !calendar.availability(venue.id(), day, chat.sportId, length).isEmpty();
    }

    private static String closed(Chat chat, Venue venue, LocalDate day) {
        return t(
                chat,
                venue.name() + " is closed on " + Texts.day(chat, day) + ". Pick another day.",
                Texts.capital(Texts.day(chat, day)) + " e închis la " + venue.name() + ". Alege altă zi.");
    }

    /** Why a member sees the full price. */
    private static String membershipEnds(Chat chat, LocalDate last) {
        return t(
                chat,
                "Your membership ends on " + Texts.date(chat, last) + ", so you see the full price.",
                "Abonamentul tău e valabil până pe " + Texts.date(chat, last) + ", așa că vezi prețul întreg.");
    }

    private void askTime(Chat chat, Venue venue) {
        List<Slot> slots = calendar.availability(venue.id(), chat.day, chat.sportId, chat.lengthMinutes);
        Instant near = chat.near;
        chat.near = null;
        if (slots.isEmpty()) {
            chat.step = Step.DAY;
            chat.page = 0;
            sender.list(
                    chat.phone,
                    calendar.open(venue.id(), chat.sportId, chat.day)
                            ? t(
                                    chat,
                                    "There are no free times on " + Texts.day(chat, chat.day) + ". Pick another day.",
                                    "Nu mai sunt ore libere " + Texts.day(chat, chat.day) + ". Alege altă zi.")
                            : closed(chat, venue, chat.day),
                    t(chat, "Days", "Zile"),
                    days(chat, venue));
            return;
        }
        if (near != null) {
            // Two earlier ones too, then those after it.
            long before =
                    slots.stream().filter(s -> s.startsAt().isBefore(near)).count();
            chat.page = Math.max(0, (int) before - 2);
        }
        // After the last ones, from the start again.
        int from = chat.page < slots.size() ? chat.page : 0;
        chat.page = from;
        LocalDate ends = null;
        List<Slot> page = slots.subList(from, Math.min(slots.size(), from + TIMES_PER_PAGE));
        List<Choice> rows = new ArrayList<>();
        for (Slot s : page) {
            VenueCalendar.Quote quote = calendar.quote(venue.id(), s, chat.lengthMinutes, "+" + chat.phone);
            int price = quote.priceRon();
            ends = quote.membershipEnds() == null ? ends : quote.membershipEnds();
            rows.add(new Choice(
                    chat.about("t:" + s.startsAt().getEpochSecond()),
                    Texts.hours(s.startsAt(), s.endsAt()),
                    price > 0 ? Texts.lei(chat, price) : null));
        }
        if (from + TIMES_PER_PAGE < slots.size()) {
            int next = from + TIMES_PER_PAGE;
            String later = next % TIMES_PER_PAGE == 0 ? "m:" + next / TIMES_PER_PAGE : "mi:" + next;
            rows.add(new Choice(chat.about(later), t(chat, "Later", "Mai târziu")));
        }
        rows.add(new Choice(chat.about("e:day"), t(chat, "Another day", "Altă zi")));
        sender.list(
                chat.phone,
                t(
                                chat,
                                "Free times on " + Texts.day(chat, chat.day) + ".",
                                "Ore libere " + Texts.day(chat, chat.day) + ".")
                        + (ends == null ? "" : " " + membershipEnds(chat, ends)),
                t(chat, "Times", "Ore"),
                rows);
    }

    private void book(Chat chat, IncomingMessage m) {
        book(chat, m, null);
    }

    /** Books what the chat is at. {@code toldRon} is the price the player agreed to, if they were told one. */
    private void book(Chat chat, IncomingMessage m, Integer toldRon) {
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
                        chat.sportId, chat.startsAt, chat.lengthMinutes, chat.name, "+" + chat.phone, toldRon),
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
                boolean another = toldRon != null && chat.toldCourt != null && !chat.toldCourt.equals(b.courtName());
                String body = !another
                        ? ""
                        : t(
                                chat,
                                chat.toldCourt + " was taken meanwhile, so you got another court.\n",
                                chat.toldCourt + " s-a ocupat între timp, așa că ai primit alt teren.\n");
                body += t(
                        chat,
                        "Booked: " + when + ", at " + venue.name() + ", under the name " + b.customerName() + ".\n"
                                + terms(chat, venue, b.priceRon(), b.member(), null, b.startsAt()) + venue.name()
                                + " sees your name and phone number.",
                        "Gata, ai rezervat: " + when + ", la " + venue.name() + ", pe numele " + b.customerName()
                                + ".\n" + terms(chat, venue, b.priceRon(), b.member(), null, b.startsAt())
                                + venue.name()
                                + " vede numele și numărul tău de telefon.");
                if (Texts.cancelUntil(venue, b.startsAt()).isAfter(clock.instant())) {
                    chat.remember(false, body);
                    sender.buttons(
                            chat.phone, body, List.of(new Choice("c:" + b.id(), t(chat, "Cancel it", "Anulează"))));
                } else {
                    // Too close to the start: a button would only say so.
                    text(chat, body);
                }
            }
            chat.restart(true);
            chat.step = Step.DONE;
            return;
        }
        if ("price-changed".equals(o.refusal())) {
            chat.bookingKey = null;
            text(
                    chat,
                    t(
                            chat,
                            "The price has changed meanwhile, so nothing was booked. This is the new one.",
                            "Prețul s-a schimbat între timp, așa că nu am rezervat nimic. Acesta e cel nou."));
            ask(chat, m);
            return;
        }
        if ("too-many-bookings".equals(o.refusal())) {
            chat.restart(true);
            menu(
                    chat,
                    t(
                            chat,
                            "You already have 10 upcoming bookings at " + venue.name()
                                    + ", so nothing was booked. You can cancel one from My bookings. ",
                            "Ai deja 10 rezervări viitoare la " + venue.name()
                                    + ", așa că nu am rezervat nimic. Poți anula una din „Rezervările mele”. "));
            return;
        }
        gone(chat, m, "slot-taken".equals(o.refusal()));
    }

    /** The time cannot be booked: says why, and shows the ones that can. */
    private void gone(Chat chat, IncomingMessage m, boolean taken) {
        chat.bookingKey = null;
        chat.page = 0;
        chat.near = chat.startsAt;
        chat.step = Step.TIME;
        text(
                chat,
                taken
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
        chat.pendingCancel = null;
        chat.pending = null;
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
                    .append(venueName(venues, b));
            if (b.priceRon() > 0) {
                s.append(", ").append(Texts.lei(chat, b.priceRon()));
            }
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

    /** Nine at a time when they do not fit in one list. */
    private void askWhichToCancel(Chat chat, int page) {
        chat.pendingCancel = null;
        chat.pending = null;
        List<Booking> mine = calendar.upcoming("+" + chat.phone);
        if (mine.isEmpty()) {
            showMine(chat);
            return;
        }
        Map<UUID, String> venues = new HashMap<>();
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        boolean fit = mine.size() <= WhatsAppSender.MAX_ROWS;
        int most = WhatsAppSender.MAX_ROWS - 1;
        List<Choice> rows = new ArrayList<>(mine.stream()
                .skip(fit ? 0 : (long) page * most)
                .limit(fit ? WhatsAppSender.MAX_ROWS : most)
                .map(b -> new Choice(
                        "c:" + b.id(),
                        Texts.dayShort(chat, Texts.localDay(b.startsAt()), today) + " " + Texts.time(b.startsAt()),
                        b.courtName() + ", " + venueName(venues, b)))
                .toList());
        if (!fit && page == 0) {
            rows.add(new Choice("menu:cancel-more", t(chat, "Later bookings", "Următoarele")));
        }
        sender.list(
                chat.phone,
                t(chat, "Which booking do you want to cancel?", "Ce rezervare vrei să anulezi?"),
                t(chat, "Bookings", "Rezervări"),
                rows);
    }

    private void cancel(Chat chat, UUID bookingId) {
        Optional<Booking> mine = calendar.upcoming("+" + chat.phone).stream()
                .filter(b -> b.id().equals(bookingId))
                .findFirst();
        if (mine.isEmpty()) {
            notUpcoming(chat);
            return;
        }
        Outcome o = calendar.cancel(bookingId);
        Optional<Venue> venue = calendar.venueOf(mine.get());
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
                        venue.map(v -> Texts.tooLateToCancel(chat, v, mine.get().startsAt()))
                                .orElse(t(
                                        chat,
                                        "It's too late to cancel here. Call the venue.",
                                        "E prea târziu să anulezi aici. Sună la bază."));
                    case "booking-past" -> t(chat, "That booking has already started.", "Rezervarea a început deja.");
                    default ->
                        t(
                                chat,
                                "That booking can't be cancelled here. Call the venue.",
                                "Rezervarea asta nu poate fi anulată aici. Sună la bază.");
                });
    }

    /** Cancelled already, over, or not theirs: never said which. */
    private void notUpcoming(Chat chat) {
        text(
                chat,
                t(
                        chat,
                        "That booking isn't among your upcoming ones any more.",
                        "Rezervarea aceea nu mai e printre cele viitoare."));
        showMine(chat);
    }

    private void menu(Chat chat) {
        menu(chat, "");
    }

    /** The menu, after a word about what just happened. */
    private void menu(Chat chat, String before) {
        chat.pendingCancel = null;
        chat.pending = null;
        chat.step = Step.DONE;
        sender.buttons(
                chat.phone,
                before + t(chat, "What would you like to do?", "Ce vrei să faci?"),
                List.of(
                        new Choice("menu:new", t(chat, "New booking", "Rezervare nouă")),
                        new Choice("menu:mine", t(chat, "My bookings", "Rezervările mele")),
                        new Choice("lang", t(chat, "Română", "English"))));
    }

    private String venueName(Map<UUID, String> cache, Booking b) {
        return cache.computeIfAbsent(
                b.venueId(), k -> calendar.venueOf(b).map(Venue::name).orElse(""));
    }

    private void text(Chat chat, String body) {
        chat.remember(false, body);
        sender.text(chat.phone, body);
    }
}
