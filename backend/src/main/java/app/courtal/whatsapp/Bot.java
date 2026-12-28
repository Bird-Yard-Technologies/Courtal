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

    /** Upcoming at one venue, as the calendar allows (PlayerBookings). */
    private static final int MOST_BOOKINGS = 10;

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
    /** As the button under the summary: in the middle of a booking they mean that one, not a new one. */
    private static final Set<String> BOOK_IT = Set.of("rezerva", "book", "vreau sa rezerv", "i want to book");

    /** A first message in the other language than the number's (COURTAL-388). "Hey" is written in both. */
    private static final Pattern FIRST_IN_ENGLISH =
            Pattern.compile("(hello|hi|good (morning|afternoon|evening)|book|i want)\\b.*");

    private static final Pattern FIRST_IN_ROMANIAN =
            Pattern.compile("(salut|salutare|buna|buna (ziua|seara|dimineata)|neata|rezervare|vreau)\\b.*");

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
    /** "mulțumesc frumos", "thanks a lot". */
    private static final Pattern THANKS =
            Pattern.compile("(?:iti |va |ok |super )?(?:multumesc|multumim|mersi|ms|merci|thanks|thank you|thx|ty)"
                    + "(?: (?:mult|tare|frumos|anticipat|inca|o data|mult de tot|a|lot|so|very|much|again|you))*");

    /** A thumb or a heart and nothing else. */
    private static final Pattern THUMB =
            Pattern.compile("[\\s\\p{Mn}\\x{1F3FB}-\\x{1F3FF}\\x{1F44D}\\x{1F44C}\\x{1F64F}\\x{1F642}\\x{1F600}"
                    + "\\x{1F60A}\\x{1F44F}\\x{2764}\\x{2705}]+");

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

    /** Of these, the ones about a booking: right after it is made, whether to cancel it (COURTAL-414). */
    private static final Set<String> NOT_WANTED = Set.of(
            "renunt",
            "renunta",
            "nu mai vreau",
            "nu o mai vreau",
            "nu mai rezerv",
            "don t book",
            "i don t want it",
            "i don t want it anymore");

    /** Where a name was asked for: not one. */
    private static final Set<String> WAIT = Set.of(
            "stai",
            "stai putin",
            "stai un pic",
            "asteapta",
            "asteapta putin",
            "o secunda",
            "un moment",
            "un minut",
            "imediat",
            "wait",
            "wait a minute",
            "one moment",
            "one second",
            "just a moment",
            "just a second",
            "hold on");

    /** What is written around a name: "pe numele Oana", "my name is Kate". */
    private static final Pattern BEFORE_A_NAME = Pattern.compile(
            "(?iu)^(?:pe numele(?: de| lui)?|numele(?: meu)?(?: e| este)?|pentru|sunt|eu sunt|m[aă] numesc"
                    + "|m[aă] cheam[aă]|under the name(?: of)?|(?:the|my) name is|my name's|i am|i'm|i’m|it's|it’s|for)"
                    + "[ :]+(?=\\p{L})");

    /** The labels of the last row of a list that goes on. */
    private static final Set<String> LATER = Set.of("mai tarziu", "zilele urmatoare", "later", "later days");

    private static final Set<String> EARLIER = Set.of("mai devreme", "earlier");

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
            "yeah",
            "da da",
            "da sigur",
            "sure",
            "yes sure",
            "yes link it");
    /** Nothing to answer to: after a booking was made, say. */
    private static final Set<String> ALL_RIGHT = Set.of(
            "bine",
            "foarte bine",
            "e bine",
            "super",
            "gata",
            "am inteles",
            "inteles",
            "in regula",
            "excelent",
            "grozav",
            "great",
            "good",
            "fine",
            "cool",
            "got it",
            "all right",
            "alright");

    /** "te rog", "please": said next to an answer, never one of their own (COURTAL-404). */
    private static final Pattern POLITE = Pattern.compile(
            "\\b(va rog frumos|te rog frumos|va rog|te rog|multumesc|mersi|merci|please|pls|thank you|thanks|thx)\\b");

    /** "da, rezervă": the yes in front of the answer itself. */
    private static final Pattern YES_AND = Pattern.compile("^(?:da|yes|ok|yeah|yep) (?=.)");

    private static final Set<String> NO =
            Set.of("nu", "no", "nope", "nu multumesc", "no thanks", "pastreaza", "keep it");
    /** A yes to the summary only. */
    private static final Set<String> CONFIRM_IT = Set.of("rezerva", "book", "confirma", "confirm it", "bine", "e bine");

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

    private static final Pattern WHERE = Pattern.compile(
            "\\b(unde|adresa|locatia|locatie|ajung|ajungem|harta|where|address|location|directions|map|get there)\\b");
    private static final Pattern HOURS = Pattern.compile(
            "\\b(program|programul|orar|orarul|deschis|deschisi|deschideti|inchideti|open|opening|close|hours)\\b");
    private static final Pattern THERE = Pattern.compile(
            "\\b(parcare|parcarea|parchez|parking|park|vestiar|vestiare|dus|dusuri|rachete|racheta|echipament|"
                    + "changing|shower|showers|racket|rackets|equipment)\\b");
    /** Words of a question about the venue that are last names too: "Vlad Dus", "Min Park". */
    private static final Set<String> ALSO_NAMES = Set.of("dus", "park", "price", "deschis", "close");

    /** Words of a question, never of a name. */
    private static final Set<String> ASKING = Set.of(
            "ce", "cat", "cand", "unde", "cum", "ai", "ati", "au", "aveti", "are", "este", "e", "exista", "la", "de",
            "si", "sunt", "care", "gratuit", "do", "does", "you", "is", "it", "what", "when", "where", "how", "much",
            "have", "there", "the", "a", "car", "free", "any", "still", "inca", "mai");

    private static final Pattern PHONE = Pattern.compile("\\b(telefon|telefonul|phone)\\b");

    private static final String LINK = "link_number";
    private static final String UNLINK_NUMBER = "unlink_number";
    private static final String MOVE_HERE = "move_with_buttons";

    /** Answered by the venue, but for what Courtal knows: it is paid there. */
    private static final Pattern PAYING =
            Pattern.compile("\\b(card|cardul|cash|numerar|platesc|platim|plata|platit|pay|paying|payment)\\b");

    private static final Pattern MEMBERS =
            Pattern.compile("\\b(abonament|abonamente|abonamentul|abonamentele|membership|memberships|member)\\b");

    private static final Pattern PRICE = Pattern.compile(
            "\\b(cat costa|cat platesc|cat am de platit|cat e|pret|pretul|preturi|preturile|tarif|tarife|how much|price|prices)\\b");
    /** Words that say a player wants to book, not a venue's name. */
    private static final Pattern WANTS_TO_BOOK =
            Pattern.compile("\\b(rezerv\\w*|teren\\w*|vreau|as vrea|book|court|courts|want)\\b");

    private static final Set<String> MENU = Set.of("meniu", "menu", "ajutor", "help");
    private static final Set<String> MINE =
            Set.of("rezervarile mele", "rezervari", "rezervarile", "my bookings", "bookings");
    private static final Set<String> CANCEL = Set.of("anuleaza", "anulare", "anulez", "cancel");
    /** A booking already made, also in the middle of a new one. */
    private static final Set<String> CANCEL_ONE = Set.of(
            "anuleaza una",
            "anuleaza o rezervare",
            "anuleaza rezervarea",
            "anulare rezervare",
            "anularea rezervarii",
            "anuleaza-mi rezervarea",
            "vreau sa anulez",
            "pot anula",
            "pot sa anulez",
            "can i cancel",
            "vreau sa anulez rezervarea",
            "vreau sa anulez o rezervare",
            "cancel one",
            "cancel a booking",
            "cancel booking",
            "cancel the booking",
            "cancel my booking",
            "i want to cancel",
            "i want to cancel my booking",
            "i want to cancel a booking");

    /** At the question that confirms cancelling a booking, as its button. Not "anulare", which leaves things. */
    private static final Set<String> CANCEL_IT = Set.of(
            "anuleaza",
            "anuleaz-o",
            "anuleaza-o",
            "anuleaza rezervarea",
            "anulez",
            "cancel",
            "cancel it",
            "cancel my booking");

    /** Another day or hour for a booking already made (COURTAL-389). */
    private static final Set<String> MOVE = Set.of(
            "mut",
            "muta",
            "muta una",
            "muta-o",
            "muta rezervarea",
            "muta o rezervare",
            "vreau sa mut rezervarea",
            "vreau sa mut o rezervare",
            "reprogramare",
            "reprogrameaza",
            "move",
            "move it",
            "move one",
            "move a booking",
            "move my booking",
            "reschedule");

    private static final Set<String> MORE_BOOKINGS = Set.of("mai multe", "more");

    private static final Set<String> LATER_BOOKINGS = Set.of("urmatoarele", "later bookings");

    /** At the question that confirms unlinking, as its button. */
    private static final Set<String> UNLINK_IT = Set.of("deconecteaza", "unlink it");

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
            chat.interrupted = false;
        });
    }

    /** A voice message as words, or {@code null} once the player has been asked to write instead (COURTAL-255). */
    private IncomingMessage hear(Chat chat, IncomingMessage m) {
        if (!voice.on()) {
            text(
                    chat,
                    assistant.on()
                            ? t(
                                    chat,
                                    "I can't listen to voice messages here. Write to me, for example: tennis tomorrow "
                                            + "at 7pm.",
                                    "Nu pot asculta mesaje vocale aici. Scrie-mi, de exemplu: tenis mâine la 19.")
                            : t(
                                    chat,
                                    "I can't listen to voice messages here. Write to me or use the buttons.",
                                    "Nu pot asculta mesaje vocale aici. Scrie-mi sau folosește butoanele."));
            if (!assistant.on()) {
                buttons(chat, m);
            }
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
        String said = THUMB.matcher(m.text()).matches() ? "multumesc" : answerIn(plain(m.text()));
        String choice = m.choice();
        // A typed yes answers the summary only when nothing else was said in between (COURTAL-369).
        Integer toldRon = chat.toldRon;
        chat.toldRon = null;
        Chat.Listed listed = chat.listed;
        chat.listed = null;
        chat.offered = listed == null
                ? List.of()
                : listed.rows().values().stream()
                        .filter(id -> id.startsWith("v:"))
                        .distinct()
                        .toList();
        chat.moving = null;
        chat.movingTo = null;
        chat.unanswered = false;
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
        if (chat.isNew && FIRST_IN_ENGLISH.matcher(said).matches()) {
            chat.language = "en";
        } else if (chat.isNew && FIRST_IN_ROMANIAN.matcher(said).matches()) {
            chat.language = "ro";
        }
        if (ENGLISH.contains(said) || ROMANIAN.contains(said)) {
            otherLanguage(chat, m, ENGLISH.contains(said) ? "en" : "ro", listed);
            return;
        }
        if (chat.interrupted && YES.contains(said) && askAgain(chat, m, toldRon)) {
            return;
        }
        if (chat.interrupted && chat.pending != null && MOVE_HERE.equals(chat.pending.tool()) && MOVE.contains(said)) {
            // Which one is no longer sure: the venue may have written about another booking.
            askWhich(chat, true, 0);
            return;
        }
        if (chat.interrupted
                && chat.step == Step.CONFIRM
                && toldRon != null
                && (said.equals("rezerva") || said.equals("book"))) {
            ask(chat, m);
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
        if (chat.pending != null && UNLINK_NUMBER.equals(chat.pending.tool()) && UNLINK_IT.contains(said)) {
            agreed(chat);
            return;
        }
        if (chat.pending != null && MOVE_HERE.equals(chat.pending.tool()) && MOVE.contains(said)) {
            agreed(chat);
            return;
        }
        if (chat.pendingCancel != null && CANCEL_IT.contains(said) && justAskedToCancel(chat)) {
            UUID cancelling = chat.pendingCancel;
            chat.pendingCancel = null;
            cancel(chat, cancelling, chat.pendingCancelStart);
            return;
        }
        Chat.Pending asked = chat.pending;
        if (listed == null && asked != null && MOVE_HERE.equals(asked.tool())) {
            // Instead of a yes, another day or hour for the same booking.
            Instant to = Instant.parse(String.valueOf(asked.input().get("start")));
            listed = new Chat.Listed(
                    UUID.fromString(String.valueOf(asked.input().get("booking"))), Texts.localDay(to), Map.of());
            chat.movingTo = to;
        } else {
            chat.unanswered = asked != null;
        }
        if (listed != null && listed.booking() != null) {
            chat.moving = listed;
        }
        if (!assistant.on()) {
            // Another subject: a later yes answers that one. The language model sees the question and can tell.
            chat.pending = null;
        }
        if (listed != null && typedRow(chat, m, said, listed)) {
            if (chat.pending == asked) {
                chat.pending = null;
            }
            return;
        }
        if ((NO.contains(said) || STOP.contains(said)) && askedWhich(chat)) {
            text(chat, nothingChanged(chat));
            return;
        }
        if (MINE.contains(said)) {
            showMine(chat, 0);
            return;
        }
        if (CANCEL.contains(said)) {
            if (chat.bookingStarted()) {
                leave(chat);
            } else {
                askWhich(chat, false, 0);
            }
            return;
        }
        if (CANCEL_ONE.contains(said)) {
            if (chat.bookingStarted() && calendar.upcoming("+" + chat.phone).isEmpty()) {
                leave(chat);
            } else {
                askWhich(chat, false, 0);
            }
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
        if (BOOK_IT.contains(said) && !assistant.on() && chat.step != Step.CONFIRM && chat.bookingStarted()) {
            // The day and the length stay: the question they are at, once more.
            ask(chat, m);
            return;
        }
        if (BOOK.contains(said) && !assistant.on() && chat.step != Step.CONFIRM) {
            newBooking(chat, m);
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
                newBooking(chat, m);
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
        if (typedBooking(chat, said)) {
            return;
        }
        if (chat.moving != null) {
            // Still moving: the question they are at, once more.
            chat.movingTo = null;
            goOn(chat, m, t(chat, "I didn't get that. ", "Nu am înțeles. "));
            return;
        }
        if (chat.step == Step.VENUE || chat.isNew) {
            if (chat.isNew) {
                chat.hello = hello(chat);
            }
            if (chat.isNew || !keptForVenue(chat, said)) {
                findVenue(chat, m, said, m.text());
            }
            return;
        }
        if (chat.step == Step.NAME) {
            setName(chat, m);
            return;
        }
        if (chat.step == Step.DONE
                && (ALL_RIGHT.contains(said) || YES.contains(said))
                && !lastSaid(chat).endsWith("?")) {
            nothingElse(chat);
            return;
        }
        if (typedAnswer(chat, m, said) || otherVenue(chat, m, said) || otherName(chat, m, said)) {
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

    /** As words are compared: without accents, capitals and signs. */
    private static String plain(String text) {
        return Texts.fold(text)
                .replaceAll("[^a-z0-9 -]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    /** Whether the last thing said to the player is the question about cancelling. */
    /** What was answered, without the politeness around it. A thank you alone stays one. */
    private static String answerIn(String said) {
        if (THANKS.matcher(said).matches() || NO.contains(said) || YES.contains(said)) {
            return said;
        }
        String short_ =
                POLITE.matcher(said).replaceAll(" ").replaceAll("\\s+", " ").trim();
        if (short_.isEmpty()) {
            return said;
        }
        if (YES.contains(short_)) {
            return short_;
        }
        String rest = YES_AND.matcher(short_).replaceFirst("");
        return rest.equals("rezerva")
                        || rest.equals("book")
                        || rest.equals("book it")
                        || rest.equals("rezerv-o")
                        || MOVE.contains(rest)
                        || CANCEL_IT.contains(rest)
                ? rest.replace("book it", "book").replace("rezerv-o", "rezerva")
                : short_;
    }

    /** The question they are at, once more after something else was answered: the move's, or the step's. */
    private void goOn(Chat chat, IncomingMessage m, String before) {
        Chat.Listed moving = chat.moving;
        if (moving == null) {
            if (!before.isEmpty()) {
                text(chat, before.trim());
            }
            buttons(chat, m);
        } else if (chat.movingTo != null) {
            proposeMove(chat, moving.booking(), chat.movingTo, before);
        } else if (moving.day() == null) {
            askDayToMoveTo(chat, moving.booking(), 0, before);
        } else {
            askTimeToMoveTo(chat, moving.booking(), moving.day(), 0, before);
        }
    }

    /**
     * The booking that is being talked about, when no new one is under way: the one being moved, else the one last made,
     * moved or written about by its venue, else the only one there is.
     */
    private Optional<Booking> talkedOf(Chat chat) {
        if (chat.moving == null && chat.step != Step.DONE && !(chat.interrupted && chat.spokenOf != null)) {
            return Optional.empty();
        }
        List<Booking> mine = calendar.upcoming("+" + chat.phone);
        UUID id = chat.moving != null ? chat.moving.booking() : chat.spokenOf;
        return mine.stream()
                .filter(b -> b.id().equals(id))
                .findFirst()
                .or(() -> mine.size() == 1 ? Optional.of(mine.getFirst()) : Optional.empty());
    }

    /** The booking last made, moved or written about by its venue, while it is still to come. */
    private Optional<Booking> justSpokenOf(Chat chat) {
        return chat.spokenOf == null || chat.step != Step.DONE
                ? Optional.empty()
                : talkedOf(chat).filter(b -> b.id().equals(chat.spokenOf));
    }

    /**
     * "Another time" for a booking that is made already: it moves, instead of a second one being made (COURTAL-414).
     *
     * @param what what they want to change, as in {@link #CHANGE}, or null when they have not said
     */
    private void changeMade(Chat chat, Booking b, String what) {
        switch (what == null ? "" : what) {
            case "time" -> askTimeToMoveTo(chat, b.id(), Texts.localDay(b.startsAt()), 0, "");
            case "day" -> askDayToMoveTo(chat, b.id(), 0);
            case "stop" -> proposeCancel(chat, b.id());
            default -> {
                String when = Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt());
                String body = t(
                        chat,
                        "You have already booked: " + when
                                + ". Only its day and time can be changed. For anything else, "
                                + "cancel it and make another one.",
                        "Ai făcut deja rezervarea: " + when + ". Îi poți schimba doar ziua și ora. Pentru altceva, "
                                + "anuleaz-o și fă alta.");
                chat.remember(false, body);
                sender.buttons(
                        chat.phone,
                        body,
                        List.of(
                                new Choice("mv:" + b.id(), t(chat, "Move it", "Mută")),
                                new Choice("c:" + b.id(), t(chat, "Cancel it", "Anulează")),
                                new Choice("menu:new", t(chat, "New booking", "Rezervare nouă"))));
            }
        }
    }

    /** What was booked from the summary a button belongs to, while it is still to come. */
    private Optional<Booking> madeFrom(Chat chat, Chat.About about) {
        if (about.bookingKey() == null) {
            return Optional.empty();
        }
        Optional<Booking> made = calendar.bookedWith(about.bookingKey());
        return made.isEmpty()
                ? made
                : calendar.upcoming("+" + chat.phone).stream()
                        .filter(b -> b.id().equals(made.get().id()))
                        .findFirst();
    }

    /** The open question again, in the language that was asked for: a move or a cancellation is not lost (COURTAL-426). */
    private void otherLanguage(Chat chat, IncomingMessage m, String language, Chat.Listed listed) {
        boolean cancelling = chat.pendingCancel != null && justAskedToCancel(chat);
        boolean which = askedWhich(chat);
        boolean moving = lastSaid(chat).equals(whichToMove(chat));
        Chat.Pending asked = chat.pending;
        boolean atVenue = chat.step == Step.VENUE && lastSaid(chat).equals(whichVenue(chat));
        chat.language = language;
        if (cancelling) {
            proposeCancel(chat, chat.pendingCancel);
        } else if (which) {
            askWhich(chat, moving, 0);
        } else if (asked != null && MOVE_HERE.equals(asked.tool())) {
            proposeMove(
                    chat,
                    UUID.fromString(String.valueOf(asked.input().get("booking"))),
                    Instant.parse(String.valueOf(asked.input().get("start"))));
        } else if (listed != null && listed.booking() != null) {
            chat.moving = listed;
            goOn(chat, m, "");
        } else if (!chat.offered.isEmpty()) {
            offerVenuesAgain(chat, "");
        } else if (chat.bookingStarted() || atVenue) {
            ask(chat, m);
        } else {
            menu(chat);
        }
    }

    private static boolean askedWhich(Chat chat) {
        return List.of(whichToCancel(chat), whichToMove(chat)).contains(lastSaid(chat));
    }

    private static boolean justAskedToCancel(Chat chat) {
        return lastSaid(chat).contains(cancelQuestion(chat));
    }

    private static String lastSaid(Chat chat) {
        return chat.history.reversed().stream()
                .filter(turn -> !turn.fromPlayer())
                .findFirst()
                .map(LanguageModel.Turn::text)
                .orElse("");
    }

    private static String cancelQuestion(Chat chat) {
        return t(chat, "Cancel this booking: ", "Anulez rezervarea: ");
    }

    private void nothingElse(Chat chat) {
        text(
                chat,
                t(
                        chat,
                        "OK. Write menu when you need something else.",
                        "Bine. Scrie „meniu” când mai ai nevoie de ceva."));
    }

    /** Starts a booking at the last venue, if there is one, and says how to choose another. */
    private void newBooking(Chat chat, IncomingMessage m) {
        chat.restart(true);
        if (chat.venueId != null && calendar.names().size() > 1) {
            chat.hello = t(chat, "For another venue, write its name. ", "Pentru altă bază, scrie-i numele. ");
        }
        ask(chat, m);
    }

    /** A row of the list of bookings to cancel or to move, typed: "Vin 8 ian 15:00". */
    private boolean typedBooking(Chat chat, String said) {
        boolean which = askedWhich(chat);
        if (chat.bookingStarted() && !which) {
            return false;
        }
        boolean moving = lastSaid(chat).equals(whichToMove(chat));
        List<Booking> mine = calendar.upcoming("+" + chat.phone);
        if (LATER_BOOKINGS.contains(said) && mine.size() > WhatsAppSender.MAX_ROWS) {
            askWhich(chat, moving, chat.page + 1);
            return true;
        }
        if (MORE_BOOKINGS.contains(said) && !mine.isEmpty()) {
            showMine(chat, chat.page);
            return true;
        }
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        Optional<Booking> named = mine.stream()
                .filter(b -> plain(bookingRow(chat, b, today)).equals(said))
                .findFirst();
        if (named.isEmpty() && which) {
            // "miercuri", "la 16": the one that is then.
            List<Booking> then =
                    mine.stream().filter(b -> isThen(b, said, today)).toList();
            if (then.size() == 1) {
                named = Optional.of(then.getFirst());
            } else if (then.size() > 1
                    || chat.bookingStarted()
                    || said.matches("\\d+")
                    || TypedAnswer.day(said, today) != null
                    || TypedAnswer.start(said) != null) {
                text(chat, t(chat, "I didn't get which one.", "Nu am înțeles care."));
                askWhich(chat, moving, 0);
                return true;
            }
        }
        named.ifPresent(b -> {
            if (moving) {
                askDayToMoveTo(chat, b.id(), 0);
            } else {
                proposeCancel(chat, b.id());
            }
        });
        return named.isPresent();
    }

    private static boolean isThen(Booking b, String said, LocalDate today) {
        TypedAnswer.DayAndTime both = TypedAnswer.dayAndTime(said, today);
        LocalDate day = both != null ? both.day() : TypedAnswer.day(said, today);
        TypedAnswer.Start at = TypedAnswer.start(both != null ? both.time() : said);
        java.time.LocalTime starts = b.startsAt().atZone(Texts.ZONE).toLocalTime();
        boolean thatDay = Texts.localDay(b.startsAt()).equals(day);
        boolean thatHour = at != null && (starts.equals(at.early()) || starts.equals(at.late()));
        return both != null ? thatDay && thatHour : thatDay || thatHour;
    }

    private static String bookingRow(Chat chat, Booking b, LocalDate today) {
        return Texts.dayShort(chat, Texts.localDay(b.startsAt()), today) + " " + Texts.time(b.startsAt());
    }

    /**
     * An answer to the bot's last question, typed instead of tapped (COURTAL-397): one of its rows, or another day or
     * hour for the booking being moved.
     */
    private boolean typedRow(Chat chat, IncomingMessage m, String said, Chat.Listed listed) {
        String row = listed.rows().get(said);
        if (row != null) {
            choose(chat, m, row);
            return true;
        }
        UUID booking = listed.booking();
        if (booking == null && chat.offered.size() == 1 && YES.contains(said)) {
            choose(chat, m, chat.offered.getFirst());
            return true;
        }
        if (booking == null) {
            return false;
        }
        if (NO.contains(said) || STOP.contains(said)) {
            text(chat, nothingChanged(chat));
            return true;
        }
        String change = CHANGE.get(said);
        if ("day".equals(change)) {
            askDayToMoveTo(chat, booking, 0);
            return true;
        }
        if ("time".equals(change) && listed.day() != null) {
            askTimeToMoveTo(chat, booking, listed.day(), 0, "");
            return true;
        }
        if ((EARLIER.contains(said) || LATER.contains(said)) && listed.day() != null) {
            askTimeToMoveTo(chat, booking, listed.day(), 0, "");
            return true;
        }
        TypedAnswer.Start at = listed.day() == null ? null : TypedAnswer.start(said);
        if (at != null) {
            moveToTyped(chat, booking, listed.day(), at);
            return true;
        }
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        LocalDate day = TypedAnswer.day(said, today);
        if (day == null && listed.day() == null && TypedAnswer.isHour(said)) {
            // An hour alone: the same day, at that hour. The question that follows names the day (COURTAL-426).
            Optional<Booking> sameDay = toMove(chat, booking);
            sameDay.ifPresent(b -> moveToTyped(chat, booking, Texts.localDay(b.startsAt()), TypedAnswer.start(said)));
            return true;
        }
        TypedAnswer.DayAndTime both = day == null ? TypedAnswer.dayAndTime(said, today) : null;
        if (both != null) {
            day = both.day();
        }
        if (day == null) {
            return false;
        }
        Optional<Booking> mine = toMove(chat, booking);
        if (mine.isEmpty()) {
            return true;
        }
        Venue venue = calendar.venueOf(mine.get()).orElseThrow(() -> new VenueCalendar.Unavailable("No venue"));
        if (day.isBefore(today)
                || day.isAfter(today.plusDays(venue.rules().maxDaysAhead()))
                || !calendar.open(venue.id(), mine.get().sportId(), day)) {
            String when = Texts.day(chat, day);
            askDayToMoveTo(
                    chat,
                    mine.get(),
                    0,
                    t(chat, "It can't be moved to " + when + ". ", "Nu poate fi mutată pe " + when + ". "));
        } else if (both != null) {
            moveToTyped(chat, booking, day, TypedAnswer.start(both.time()));
        } else {
            askTimeToMoveTo(chat, booking, day, 0, "");
        }
        return true;
    }

    /** Asks before moving to the hour that was typed, when it is free. The booking keeps its length. */
    private void moveToTyped(Chat chat, UUID bookingId, LocalDate day, TypedAnswer.Start said) {
        Optional<Booking> mine = toMove(chat, bookingId);
        if (mine.isEmpty()) {
            return;
        }
        Booking b = mine.get();
        TypedAnswer.Start at = said.where(time -> calendar.canStart(
                b.venueId(),
                b.sportId(),
                minutes(b),
                day.atTime(time).atZone(Texts.ZONE).toInstant()));
        Instant early = day.atTime(at.early()).atZone(Texts.ZONE).toInstant();
        Instant late = at.late() == null
                ? null
                : day.atTime(at.late()).atZone(Texts.ZONE).toInstant();
        List<Slot> free = calendar.timesToMoveTo(b, day).stream()
                .filter(s -> s.startsAt().equals(early) || s.startsAt().equals(late))
                .toList();
        if (free.size() == 1) {
            proposeMove(chat, bookingId, free.getFirst().startsAt());
        } else if (free.isEmpty()) {
            boolean meantLate = late != null
                    && calendar.canStart(b.venueId(), b.sportId(), minutes(b), late)
                    && !calendar.canStart(b.venueId(), b.sportId(), minutes(b), early);
            String time = Texts.time(meantLate ? late : early);
            askTimeToMoveTo(chat, bookingId, day, 0, t(chat, time + " isn't free. ", "Ora " + time + " nu e liberă. "));
        } else {
            morningOrEvening(
                    chat,
                    b.id(),
                    day,
                    free.stream()
                            .map(s -> new Choice(
                                    "mt:" + b.id() + "/" + s.startsAt().getEpochSecond(), Texts.time(s.startsAt())))
                            .toList());
        }
    }

    /** "9" can be two free times: which one. Each can also be written as a word. */
    private void morningOrEvening(Chat chat, UUID moving, LocalDate day, List<Choice> two) {
        String question = t(chat, "Morning or evening?", "Dimineața sau seara?");
        chat.remember(false, question);
        sender.buttons(chat.phone, question, two);
        Map<String, String> rows = rows(two);
        for (String word : List.of("dimineata", "de dimineata", "morning", "in the morning")) {
            rows.put(word, two.getFirst().id());
        }
        for (String word : List.of("seara", "evening", "in the evening")) {
            rows.put(word, two.getLast().id());
        }
        chat.listed = new Chat.Listed(moving, day, rows);
    }

    /** What each choice's label sends, by the label as words are compared. The first of two that read the same. */
    private static Map<String, String> rows(List<Choice> choices) {
        Map<String, String> rows = new HashMap<>();
        choices.forEach(c -> rows.putIfAbsent(plain(c.title()), c.id()));
        return rows;
    }

    /** The rows, also by their number: "2" is the second one, not the second of the month (COURTAL-431). */
    private static Map<String, String> numbered(List<Choice> choices) {
        Map<String, String> rows = rows(choices);
        for (int i = 0; i < choices.size(); i++) {
            rows.putIfAbsent(String.valueOf(i + 1), choices.get(i).id());
        }
        return rows;
    }

    /** Another venue's name, written while this one is chosen: goes on there. */
    private boolean otherVenue(Chat chat, IncomingMessage m, String said) {
        String name = said.replaceFirst("^(la|at) ", "");
        if (name.length() < 3 || SPORTS.containsKey(name)) {
            return false;
        }
        Optional<Venue> other = calendar.venueBySlug(name.replace(' ', '-'));
        if (other.isEmpty() && name.length() > 3) {
            List<Venue> found = calendar.searchVenues(name);
            other = found.size() == 1 ? Optional.of(found.getFirst()) : Optional.empty();
        }
        if (other.isEmpty() || other.get().id().equals(chat.venueId)) {
            return false;
        }
        chat.restart(false);
        chat.venueId = other.get().id();
        chat.step = Step.SPORT;
        ask(chat, m);
        return true;
    }

    /** Repeats what waits for the player's yes. Returns whether something does. */
    private boolean askAgain(Chat chat, IncomingMessage m, Integer toldRon) {
        if (chat.pending != null && MOVE_HERE.equals(chat.pending.tool())) {
            // As the booking is now: the venue may have moved it.
            Map<String, Object> to = chat.pending.input();
            chat.pending = null;
            proposeMove(
                    chat,
                    UUID.fromString(String.valueOf(to.get("booking"))),
                    Instant.parse(String.valueOf(to.get("start"))));
        } else if (chat.pending != null) {
            sender.buttons(
                    chat.phone,
                    chat.pending.question(),
                    List.of(
                            new Choice("ga:" + chat.pending.key(), t(chat, "Yes", "Da")),
                            new Choice("gn", t(chat, "No", "Nu"))));
        } else if (chat.pendingCancel != null) {
            proposeCancel(chat, chat.pendingCancel);
        } else if (chat.step == Step.CONFIRM && toldRon != null) {
            ask(chat, m);
        } else {
            return false;
        }
        return true;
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
            case MOVE_HERE -> {
                chat.pending = null;
                move(chat, pending);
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
            cancel(chat, cancelling, chat.pendingCancelStart);
            return true;
        }
        if (cancelling != null && (NO.contains(said) || STOP.contains(said))) {
            keep(chat);
            return true;
        }
        if (MOVE.contains(said)) {
            askWhich(chat, true, 0);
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
        if (THANKS.matcher(said).matches()) {
            // At an open question it must not sound as if it was done (COURTAL-414).
            String welcome = t(chat, "You're welcome. ", "Cu plăcere. ");
            if (cancelling != null) {
                text(chat, welcome + t(chat, "Your booking stays.", "Rezervarea rămâne."));
                return true;
            }
            if (chat.unanswered) {
                text(chat, welcome + t(chat, "Nothing has changed.", "Nu am schimbat nimic."));
                return true;
            }
            if (chat.moving != null) {
                goOn(chat, m, welcome + t(chat, "It isn't moved yet. ", "Încă nu am mutat nimic. "));
                return true;
            }
            if (chat.bookingStarted()) {
                goOn(chat, m, welcome + t(chat, "Nothing is booked yet.", "Încă nu am rezervat nimic."));
                return true;
            }
            text(
                    chat,
                    t(
                            chat,
                            "You're welcome. Write menu when you need something else.",
                            "Cu plăcere. Scrie „meniu” când mai ai nevoie de ceva."));
            return true;
        }
        if (STOP.contains(said)) {
            Optional<Booking> made = justSpokenOf(chat);
            if (chat.bookingStarted()) {
                leave(chat);
            } else if (made.isPresent() && NOT_WANTED.contains(said)) {
                proposeCancel(chat, made.get().id());
            } else if (made.isPresent()) {
                keep(chat);
            } else {
                nothingElse(chat);
            }
            return true;
        }
        if (chat.step == Step.CONFIRM && (YES.contains(said) || CONFIRM_IT.contains(said))) {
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
        if (chat.step == Step.NAME && WAIT.contains(said)) {
            text(chat, t(chat, "OK. Write the name when you're ready.", "Bine. Scrie numele când ești gata."));
            return true;
        }
        if (chat.step == Step.NAME && isNameNotAQuestion(m.text())) {
            return false;
        }
        Optional<Booking> about = talkedOf(chat);
        Venue here = about.flatMap(calendar::venueOf)
                .or(() -> chat.venueId == null ? Optional.empty() : calendar.venue(chat.venueId))
                .orElse(null);
        if (PRICE.matcher(said).find()) {
            String prices = here == null ? null : prices(chat, here, about.orElse(null), said);
            LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
            if (about.isPresent()
                    && chat.moving == null
                    && about.get().priceRon() > 0
                    && TypedAnswer.dayIn(said, today) == null) {
                Booking b = about.get();
                String when = Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt());
                String price = Texts.lei(chat, b.priceRon());
                prices = t(
                                chat,
                                "Your booking, " + when + ": " + price
                                        + (b.paid() ? ". It's paid." : ". You pay at the venue."),
                                "Rezervarea ta, " + when + ": " + price
                                        + (b.paid() ? ". E plătită." : ". Plătești la bază."))
                        + (prices == null ? "" : "\n" + prices);
            }
            text(
                    chat,
                    prices != null
                            ? prices
                            : t(
                                    chat,
                                    "The price is next to each free time, and you see it again before you book.",
                                    "Prețul apare lângă fiecare oră liberă și îl vezi încă o dată înainte să rezervi."));
            goOn(chat, m, "");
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
            goOn(chat, m, "");
            return true;
        }
        if (chat.step == Step.CONFIRM && CHANGE_MORE.contains(said)) {
            changes(chat);
            return true;
        }
        if (here != null
                && TypedAnswer.length(said) == null
                && (WHERE.matcher(said).find()
                        || HOURS.matcher(said).find()
                        || THERE.matcher(said).find()
                        || PAYING.matcher(said).find()
                        || MEMBERS.matcher(said).find())) {
            text(chat, about(chat, here, about.orElse(null), said));
            goOn(chat, m, "");
            return true;
        }
        if (BACK.contains(said)) {
            // From the first question, back to choosing the venue, when there is more than one.
            if (chat.bookingStarted()
                    || chat.step == Step.SPORT && calendar.names().size() > 1) {
                back(chat, m);
            } else {
                buttons(chat, m);
            }
            return true;
        }
        String what = CHANGE.get(said);
        if (what != null && chat.step == Step.DONE) {
            boolean ofABooking = said.startsWith("schimba ") || said.startsWith("change ");
            Optional<Booking> made = ofABooking ? talkedOf(chat) : justSpokenOf(chat);
            if (made.isPresent()) {
                changeMade(chat, made.get(), what);
                return true;
            }
        }
        if (what != null && chat.step == Step.DONE && !what.equals("venue")) {
            // "Alege altă oră", from the message about a booking the venue cancelled.
            newBooking(chat, m);
            return true;
        }
        return what != null && change(chat, m, what);
    }

    /**
     * What an hour costs on the day in the question, else the chosen one or the one of the booking it is {@code about}, or on the first open one after it, a line for the courts that cost the same;
     * {@code null} when the venue set no prices.
     */
    private String prices(Chat chat, Venue venue, Booking about, String said) {
        String sport = about == null ? chat.sportId : about.sportId();
        LocalDate chosen = about == null
                ? chat.day
                : chat.moving != null && chat.moving.day() != null
                        ? chat.moving.day()
                        : Texts.localDay(about.startsAt());
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        LocalDate asked = TypedAnswer.dayIn(said, today);
        boolean askedForDay = asked != null && !asked.isBefore(today);
        LocalDate from = askedForDay ? asked : chosen != null ? chosen : today;
        String shut = "";
        if (askedForDay && !anyCourtOpen(calendar.info(venue.id(), asked), asked)) {
            String day = Texts.day(chat, asked);
            shut = t(chat, "It's closed on " + day + ". ", Texts.capital(day) + " e închis. ");
            from = asked.plusDays(1);
        }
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
                if (!line.isEmpty() && (sport == null || c.sportIds().contains(sport))) {
                    courts.computeIfAbsent(line, k -> new ArrayList<>()).add(c.name());
                }
            }
            if (!courts.isEmpty()) {
                StringBuilder s = new StringBuilder(shut)
                        .append(t(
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
    private String about(Chat chat, Venue venue, Booking of, String said) {
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        VenueCalendar.Info info = calendar.info(venue.id(), today);
        List<String> lines = new ArrayList<>();
        if (WHERE.matcher(said).find() && info.address() != null) {
            lines.add(venue.name() + ": " + info.address() + ".");
        }
        if (HOURS.matcher(said).find()) {
            lines.addAll(openingHours(chat, info, today));
            lines.addAll(closedLater(chat, venue, info, today));
        }
        if (THERE.matcher(said).find() && info.about() != null) {
            lines.add(info.about());
        }
        if (PAYING.matcher(said).find()) {
            // The one they talk of, or the only one they have there.
            List<Booking> theirs = of != null
                    ? List.of(of)
                    : calendar.upcoming("+" + chat.phone).stream()
                            .filter(b -> b.venueId().equals(venue.id()))
                            .toList();
            if (theirs.size() == 1 && theirs.getFirst().paid()) {
                Booking b = theirs.getFirst();
                String when = Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt());
                lines.add(t(chat, "Your booking, " + when + ", is paid.", "Rezervarea ta, " + when + ", e plătită."));
            } else {
                lines.add(t(chat, "You pay at the venue, not here.", "Plătești la bază, nu aici."));
            }
        }
        if (MEMBERS.matcher(said).find()) {
            lines.add(t(chat, "The venue sets up memberships.", "Abonamentele se fac la bază."));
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

    /** The days after this week that can be booked but for being closed: "Închis: sâmbătă 2 ianuarie." */
    private List<String> closedLater(Chat chat, Venue venue, VenueCalendar.Info thisWeek, LocalDate today) {
        LocalDate last = today.plusDays(venue.rules().maxDaysAhead());
        List<String> closed = new ArrayList<>();
        for (LocalDate week = today.plusWeeks(1); !week.isAfter(last); week = week.plusWeeks(1)) {
            VenueCalendar.Info info = calendar.info(venue.id(), week);
            for (LocalDate day = week; day.isBefore(week.plusWeeks(1)) && !day.isAfter(last); day = day.plusDays(1)) {
                LocalDate usual = today.plusDays(java.time.temporal.ChronoUnit.DAYS.between(today, day) % 7);
                if (!anyCourtOpen(info, day) && anyCourtOpen(thisWeek, usual)) {
                    closed.add(Texts.day(chat, day));
                }
            }
        }
        // More than a few are a season's end, which the days to choose from show better.
        return closed.isEmpty()
                ? List.of()
                : List.of(t(chat, "Closed: ", "Închis: ")
                        + String.join(", ", closed.subList(0, Math.min(closed.size(), MOST_CLOSED))) + ".");
    }

    private static final int MOST_CLOSED = 5;

    private static boolean anyCourtOpen(VenueCalendar.Info info, LocalDate day) {
        return info.courts().stream()
                .flatMap(c -> c.days().stream())
                .anyMatch(d -> d.day().equals(day) && !d.hours().isEmpty());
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
            case SPORT -> "venue";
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
        String sport = SPORTS.get(FILLER.matcher(said).replaceAll(" ").trim());
        if (sport != null
                && Set.of(Step.SPORT, Step.DAY, Step.LENGTH, Step.TIME, Step.CONFIRM)
                        .contains(chat.step)) {
            if (!venue.sportIds().contains(sport)) {
                String name = texts.sport(chat, sport).toLowerCase(Locale.ROOT);
                text(
                        chat,
                        t(
                                chat,
                                venue.name() + " has no " + name + " court.",
                                venue.name() + " nu are teren de " + name + "."));
            } else if (!sport.equals(chat.sportId)) {
                chat.restart(true);
                chat.sportId = sport;
                chat.step = Step.DAY;
            }
            ask(chat, m);
            return true;
        }
        switch (chat.step) {
            case SPORT -> {
                Optional<String> named = venue.sportIds().stream()
                        .filter(s -> s.equals(word)
                                || Texts.fold(texts.sport(chat, s)).equals(word))
                        .findFirst();
                if (named.isEmpty()) {
                    return false;
                }
                chat.sportId = named.get();
                chat.page = 0;
                chat.step = Step.DAY;
            }
            case DAY -> {
                LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
                if (LATER.contains(said)) {
                    chat.page = (chat.page + 1) * (WhatsAppSender.MAX_ROWS - 1)
                                    <= venue.rules().maxDaysAhead()
                            ? chat.page + 1
                            : 0;
                    ask(chat, m);
                    return true;
                }
                LocalDate day = TypedAnswer.day(said, today);
                if (day == null && TypedAnswer.isHour(said)) {
                    chat.wantedTime = said;
                    text(
                            chat,
                            t(
                                    chat,
                                    "I'll keep that time in mind. Now choose the day.",
                                    "Am reținut ora. Alege și ziua."));
                    ask(chat, m);
                    return true;
                }
                if (day == null) {
                    TypedAnswer.DayAndTime both = TypedAnswer.dayAndTime(said, today);
                    if (both != null) {
                        day = both.day();
                        chat.wantedTime = both.time();
                    }
                }
                if (day == null) {
                    return false;
                }
                if (day.isBefore(today)) {
                    text(
                            chat,
                            t(chat, "That day has passed. Pick another day.", "Ziua aceea a trecut. Alege altă zi."));
                    ask(chat, m);
                    return true;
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
                java.time.DayOfWeek weekday = TypedAnswer.weekdayBeforeADate(said);
                if (weekday != null && weekday != day.getDayOfWeek() || TypedAnswer.saysNextWeek(said)) {
                    String understood = Texts.day(chat, day);
                    text(chat, t(chat, "I took it as " + understood + ".", "Am înțeles " + understood + "."));
                }
                chat.day = day;
                chat.step = chat.lengthMinutes == null ? Step.LENGTH : Step.TIME;
            }
            case LENGTH -> {
                Integer length = TypedAnswer.length(said);
                if (length == null) {
                    // A lone number may be a length: "2".
                    TypedAnswer.Start at = said.matches("\\d{1,2}") ? null : TypedAnswer.start(said);
                    if (at == null) {
                        return anotherDay(chat, m, said);
                    }
                    chat.wantedTime = said;
                    if (at.lengthMinutes() != null
                            && venue.rules().lengthsMinutes().contains(at.lengthMinutes())) {
                        chat.lengthMinutes = at.lengthMinutes();
                        chat.step = Step.TIME;
                    } else {
                        text(chat, t(chat, "OK, at that time.", "Bine, la ora aceea."));
                    }
                    ask(chat, m);
                    return true;
                }
                if (!venue.rules().lengthsMinutes().contains(length)) {
                    text(chat, lengthsThere(chat, venue));
                    ask(chat, m);
                    return true;
                }
                chat.lengthMinutes = length;
                chat.step = Step.TIME;
            }
            case TIME -> {
                if (LATER.contains(said)) {
                    chat.page += timesFrom(chat.page);
                    ask(chat, m);
                    return true;
                }
                if (EARLIER.contains(said)) {
                    chat.page = Math.max(0, chat.page - TIMES_PER_PAGE);
                    ask(chat, m);
                    return true;
                }
                TypedAnswer.Start at = TypedAnswer.start(said);
                if (at == null) {
                    return anotherDay(chat, m, said);
                }
                at = at.where(time -> calendar.canStart(
                        venue.id(),
                        chat.sportId,
                        chat.lengthMinutes,
                        chat.day.atTime(time).atZone(Texts.ZONE).toInstant()));
                if (at.lengthMinutes() != null) {
                    // "18:00-20:00" also says how long, when that can be booked.
                    if (venue.rules().lengthsMinutes().contains(at.lengthMinutes())) {
                        chat.lengthMinutes = at.lengthMinutes();
                    } else {
                        text(chat, lengthsThere(chat, venue));
                    }
                }
                Instant wanted = chat.day.atTime(at.early()).atZone(Texts.ZONE).toInstant();
                if (at.late() != null) {
                    // "6" at a venue that opens at 8 is six in the evening; "9" can be both.
                    Instant late = chat.day.atTime(at.late()).atZone(Texts.ZONE).toInstant();
                    boolean canLate = calendar.canStart(venue.id(), chat.sportId, chat.lengthMinutes, late);
                    boolean canEarly = calendar.canStart(venue.id(), chat.sportId, chat.lengthMinutes, wanted);
                    if (canLate && canEarly) {
                        List<Slot> free = freeAt(venue, chat, List.of(wanted, late));
                        if (free.size() == 2) {
                            morningOrEvening(
                                    chat,
                                    null,
                                    null,
                                    free.stream()
                                            .map(s -> new Choice(
                                                    chat.about(
                                                            "t:" + s.startsAt().getEpochSecond()),
                                                    Texts.time(s.startsAt())))
                                            .toList());
                            return true;
                        }
                        canEarly = free.isEmpty() || free.getFirst().startsAt().equals(wanted);
                    }
                    wanted = canLate && !canEarly ? late : wanted;
                }
                Optional<Slot> slot =
                        freeAt(venue, chat, List.of(wanted)).stream().findFirst();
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
            case CONFIRM -> {
                return typedAtSummary(chat, m, venue, said);
            }
            default -> {
                return false;
            }
        }
        ask(chat, m);
        return true;
    }

    /** Another day, written at a later question, as if its own had just been asked. The length stays. */
    private boolean anotherDay(Chat chat, IncomingMessage m, String said) {
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        if (TypedAnswer.day(said, today) == null && TypedAnswer.dayAndTime(said, today) == null) {
            return false;
        }
        chat.page = 0;
        chat.step = Step.DAY;
        return typedAnswer(chat, m, said);
    }

    /** At the summary: another length, hour or day, as if its question had just been asked. The rest stays. */
    private boolean typedAtSummary(Chat chat, IncomingMessage m, Venue venue, String said) {
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        Integer length = TypedAnswer.length(said);
        String hour = plain(Texts.time(chat.startsAt));
        Step to;
        if (length != null && venue.rules().lengthsMinutes().contains(length)) {
            to = Step.LENGTH;
            chat.wantedTime = hour;
        } else if (TypedAnswer.start(said) != null) {
            to = Step.TIME;
        } else if (TypedAnswer.day(said, today) != null || TypedAnswer.dayAndTime(said, today) != null) {
            to = Step.DAY;
            chat.wantedTime = hour;
        } else {
            return false;
        }
        chat.bookingKey = null;
        chat.startsAt = null;
        chat.page = 0;
        chat.step = to;
        return typedAnswer(chat, m, said);
    }

    /** "Rareș Pop" or "pe numele Rareș" at the summary: books under that name instead. */
    private boolean otherName(Chat chat, IncomingMessage m, String said) {
        if (chat.step != Step.CONFIRM) {
            return false;
        }
        String written = oneLine(m.text());
        String name = written.replaceFirst("(?i)^(pe numele( de)?|numele( e| este)?|under the name|the name is) ", "");
        List<String> words = List.of(said.split(" "));
        boolean asName = !name.equals(written)
                || name.matches("\\p{Lu}[\\p{L}'-]+( \\p{Lu}[\\p{L}'-]+){1,2}")
                        && words.stream().noneMatch(w -> ASKING.contains(w) || asksAbout(w));
        if (!asName || !isName(name)) {
            return false;
        }
        chat.name = shortened(name);
        chat.bookingKey = null;
        ask(chat, m);
        return true;
    }

    /** The free times that start at one of these, for the booking in progress. */
    private List<Slot> freeAt(Venue venue, Chat chat, List<Instant> starts) {
        return calendar.availability(venue.id(), chat.day, chat.sportId, chat.lengthMinutes).stream()
                .filter(s -> starts.contains(s.startsAt()))
                .toList();
    }

    /** "Acolo poți rezerva 60, 90 sau 120 de minute." */
    private static String lengthsThere(Chat chat, Venue venue) {
        List<String> all =
                venue.rules().lengthsMinutes().stream().map(String::valueOf).toList();
        String some = all.size() == 1
                ? all.getFirst()
                : String.join(", ", all.subList(0, all.size() - 1)) + t(chat, " or ", " sau ") + all.getLast();
        return t(chat, "You can book " + some + " minutes there.", "Acolo poți rezerva " + some + " de minute.");
    }

    /** A name for the booking: letters, not a link, a number or one of the bot's own words. */
    private static boolean isName(String name) {
        String said = Texts.fold(name).replaceAll("[^a-z ]", "").trim();
        return name.length() >= 2
                && !name.contains("?")
                && name.codePoints().filter(Character::isLetter).count() >= 2
                && name.codePoints().noneMatch(Character::isDigit)
                && !name.matches("(?is).*([@/\\\\]|www\\.|\\.(ro|com|net|org|eu)\\b).*")
                && !YES.contains(said)
                && !NO.contains(said)
                && !BOOK.contains(said)
                && !LATER.contains(said)
                && !TypedAnswer.isDayWord(said);
    }

    /** "Vlad Dus" or "Min Park" when a name was asked for, not "Aveți duș?": nothing but a name with such a word. */
    private static boolean isNameNotAQuestion(String text) {
        List<String> words = List.of(plain(text).split(" "));
        return !text.contains("?")
                && (words.size() == 2 || words.size() == 3)
                && words.stream().anyMatch(ALSO_NAMES::contains)
                && !ALSO_NAMES.containsAll(words)
                && words.stream().noneMatch(w -> ASKING.contains(w) || TypedAnswer.isDayWord(w) || asksAbout(w));
    }

    private static boolean asksAbout(String word) {
        return !ALSO_NAMES.contains(word)
                && List.of(PRICE, PHONE, WHERE, HOURS, THERE, WANTS_TO_BOOK).stream()
                        .anyMatch(p -> p.matcher(word).find());
    }

    private void setName(Chat chat, IncomingMessage m) {
        String name = BEFORE_A_NAME.matcher(oneLine(m.text())).replaceFirst("");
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

    /** A name as it is kept: on one line, at most 60 characters. */
    static String shortened(String name) {
        String line = oneLine(name);
        return line.length() > 60 ? line.substring(0, 60).trim() : line;
    }

    /** A name at the end of a sentence: "Ana P." has its full stop. */
    private static String sentence(String name) {
        return name.endsWith(".") ? name : name + ".";
    }

    private static String oneLine(String text) {
        return text.replaceAll("\\s+", " ").trim();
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
        boolean off = chats.remindersOff(chat.phone);
        links.unlinkPhone(chat.phone);
        text(
                chat,
                t(
                        chat,
                        "Done. This number is no longer linked to a Courtal account. Your bookings stay."
                                + (off ? " I'll remind you of them here again." : ""),
                        "Gata. Numărul acesta nu mai e conectat la un cont Courtal. Rezervările tale rămân."
                                + (off ? " De acum îți reamintesc de ele din nou aici." : "")));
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
        proposeCancel(chat, bookingId, "");
    }

    /** {@code before} is said in front of the question. */
    private void proposeCancel(Chat chat, UUID bookingId, String before) {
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
        chat.pendingCancelStart = b.startsAt();
        String where = venue.map(Venue::name).orElse("");
        String body = before
                + cancelQuestion(chat)
                + Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt())
                + (where.isEmpty() ? "" : t(chat, ", at ", ", la ") + where) + "?";
        chat.remember(false, body);
        sender.buttons(
                chat.phone,
                body,
                List.of(
                        new Choice(
                                "cy:" + b.id() + "/" + b.startsAt().getEpochSecond(), t(chat, "Cancel it", "Anulează")),
                        new Choice("keep", t(chat, "Keep it", "Păstrează"))));
    }

    /** Before a day in {@link Chat#wantedTime} that was written while the venue was asked. */
    private static final String DAY_KEPT = "day:";

    /** Finds the venue by its link's word, then by name. {@code raw} is the same name as the player wrote it. */
    private void findVenue(Chat chat, IncomingMessage m, String text, String raw) {
        if (text.length() < 2) {
            welcome(chat);
            return;
        }
        Optional<Venue> bySlug = calendar.venueBySlug(text.replace(' ', '-'));
        if (bySlug.isPresent()) {
            restartAtVenue(chat);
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
        restartAtVenue(chat);
        if (found.size() == 1 && !guessed) {
            chat.venueId = found.getFirst().id();
            chat.step = Step.SPORT;
            ask(chat, m);
        } else {
            List<Choice> rows =
                    found.stream().map(v -> new Choice("v:" + v.id(), v.name())).toList();
            offerVenues(chat, "", rows);
        }
    }

    private static String whichVenue(Chat chat) {
        return t(
                chat,
                "Which venue would you like to book at? Write its name.",
                "La ce bază vrei să rezervi? Scrie numele ei.");
    }

    private void offerVenues(Chat chat, String before, List<Choice> rows) {
        sender.list(chat.phone, before + t(chat, "Which venue?", "Care bază?"), t(chat, "Venues", "Baze"), rows);
        chat.listed = new Chat.Listed(null, null, rows.size() == 1 ? rows(rows) : numbered(rows));
    }

    /** The venues of the last question once more: what was written is not one of them. */
    private void offerVenuesAgain(Chat chat, String before) {
        List<Choice> rows = chat.offered.stream()
                .flatMap(id -> calendar.venue(UUID.fromString(id.substring(2))).stream())
                .map(v -> new Choice("v:" + v.id(), v.name()))
                .toList();
        if (rows.isEmpty()) {
            text(chat, before + whichVenue(chat));
        } else {
            offerVenues(chat, before, rows);
        }
    }

    /**
     * A day or an hour instead of the venue's name: kept until the day is asked, and the venue is asked again
     * (COURTAL-431).
     */
    private boolean keptForVenue(Chat chat, String said) {
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        boolean day = TypedAnswer.day(said, today) != null || TypedAnswer.dayAndTime(said, today) != null;
        if (!day && !TypedAnswer.isHour(said) || !calendar.searchVenues(said).isEmpty()) {
            return false;
        }
        String kept = chat.wantedTime == null ? "" : chat.wantedTime;
        if (day) {
            boolean hourKept = !kept.isEmpty() && !kept.startsWith(DAY_KEPT);
            boolean whole = TypedAnswer.dayAndTime(said, today) != null;
            chat.wantedTime = DAY_KEPT + said + (hourKept && !whole ? " " + kept : "");
        } else if (kept.startsWith(DAY_KEPT) && TypedAnswer.day(kept.substring(DAY_KEPT.length()), today) != null) {
            chat.wantedTime = kept + " " + said;
        } else {
            chat.wantedTime = said;
        }
        offerVenuesAgain(chat, t(chat, "Got it. ", "Am reținut. "));
        return true;
    }

    /** Starts at another venue. What was said while the venue was asked stays. */
    private static void restartAtVenue(Chat chat) {
        String kept = chat.step == Step.VENUE ? chat.wantedTime : null;
        chat.restart(false);
        chat.wantedTime = kept;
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
        restartAtVenue(chat);
        if (!chat.offered.isEmpty()) {
            boolean aName = !raw.endsWith("?")
                    && text.split(" ").length <= 3
                    && !MEMBERS.matcher(text).find()
                    && !NO.contains(text);
            offerVenuesAgain(chat, aName ? unknown + " " : t(chat, "I didn't get that. ", "Nu am înțeles. "));
            return;
        }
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
                    agreed(chat);
                }
                case "gn" -> text(chat, nothingChanged(chat));
                case "menu" -> {
                    int colon = value.indexOf(':');
                    int from = colon < 0 ? 1 : Integer.parseInt(value.substring(colon + 1));
                    switch (colon < 0 ? value : value.substring(0, colon)) {
                        case "mine" -> showMine(chat, 0);
                        case "mine-more" -> showMine(chat, from);
                        case "cancel" -> askWhich(chat, false, 0);
                        case "cancel-more" -> askWhich(chat, false, from);
                        case "move" -> askWhich(chat, true, 0);
                        case "move-more" -> askWhich(chat, true, from);
                        default -> newBooking(chat, m);
                    }
                }
                // Which booking moves is in the ids, so an old list still means the same one.
                case "mv" -> {
                    String[] v = value.split("/");
                    askDayToMoveTo(chat, UUID.fromString(v[0]), v.length > 1 ? Integer.parseInt(v[1]) : 0);
                }
                case "md" -> {
                    String[] v = value.split("/");
                    askTimeToMoveTo(
                            chat,
                            UUID.fromString(v[0]),
                            LocalDate.parse(v[1]),
                            v.length > 2 ? Integer.parseInt(v[2]) : 0,
                            "");
                }
                case "mt" -> {
                    String[] v = value.split("/");
                    proposeMove(chat, UUID.fromString(v[0]), Instant.ofEpochSecond(Long.parseLong(v[1])));
                }
                case "keep" -> keep(chat);
                case "roff" -> setReminders(chat, false);
                case "wl" -> linked(chat, links.link(value, chat.phone));
                case "wu" -> unlink(chat);
                case "wn" -> text(chat, nothingChanged(chat));
                case "more" -> {
                    Optional<Booking> made = madeFrom(chat, about);
                    if (made.isPresent()) {
                        changeMade(chat, made.get(), null);
                        return;
                    }
                    if (about.startsAt() == null) {
                        old(chat, m);
                        return;
                    }
                    restore(chat, about);
                    changes(chat);
                }
                case "e" -> {
                    Optional<Booking> made = madeFrom(chat, about);
                    if (made.isPresent()) {
                        changeMade(chat, made.get(), value);
                        return;
                    }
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
                    restartAtVenue(chat);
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
                    Optional<Booking> made = kind.equals("chg") ? madeFrom(chat, about) : Optional.empty();
                    if (made.isPresent()) {
                        changeMade(chat, made.get(), "time");
                        return;
                    }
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
                    String[] v = value.split("/");
                    // A button from before the time was in it asks once more.
                    cancel(
                            chat,
                            UUID.fromString(v[0]),
                            v.length > 1 ? Instant.ofEpochSecond(Long.parseLong(v[1])) : null);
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
            text(chat, whichVenue(chat));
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
        if (chat.step == Step.DAY && chat.wantedTime != null && chat.wantedTime.startsWith(DAY_KEPT)) {
            String wanted = chat.wantedTime.substring(DAY_KEPT.length());
            chat.wantedTime = null;
            if (typedAnswer(chat, m, wanted)) {
                return;
            }
        }
        if (chat.step == Step.TIME && chat.wantedTime != null) {
            // Written with the day already: "mâine la 7 seara".
            String wanted = chat.wantedTime;
            chat.wantedTime = null;
            if (typedAnswer(chat, m, wanted)) {
                return;
            }
        }
        Venue venue = found.get();
        // Said before they choose anything, not after the last yes (COURTAL-410).
        if (calendar.upcoming("+" + chat.phone).stream()
                        .filter(b -> b.venueId().equals(venue.id()))
                        .count()
                >= MOST_BOOKINGS) {
            tooMany(chat, venue);
            return;
        }
        String hello = chat.hello;
        switch (chat.step) {
            case SPORT -> {
                List<String> sports = venue.sportIds();
                if (sports.size() == 1) {
                    chat.sportId = sports.getFirst();
                    chat.page = 0;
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
                String full = fullPrice(chat, quote);
                String already = Texts.already(chat, calendar.sameTime("+" + chat.phone, chat.startsAt, end));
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
                        + (full.isEmpty() ? "" : full + "\n")
                        + (already.isEmpty() ? "" : already + "\n")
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
            if (venue.sportIds().size() > 1) {
                rows.add(new Choice(chat.about("e:sport"), t(chat, "Another sport", "Alt sport")));
            }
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

    /** The venue is closed that day, or only the courts of the chosen sport are. */
    private String closed(Chat chat, Venue venue, LocalDate day) {
        boolean others =
                venue.sportIds().stream().anyMatch(s -> !s.equals(chat.sportId) && calendar.open(venue.id(), s, day));
        if (others) {
            String sport = texts.sport(chat, chat.sportId).toLowerCase(Locale.ROOT);
            return t(
                    chat,
                    "No " + sport + " court is open at " + venue.name() + " on " + Texts.day(chat, day)
                            + ". Pick another day or write another sport.",
                    Texts.capital(Texts.day(chat, day)) + " nu e deschis niciun teren de " + sport + " la "
                            + venue.name() + ". Alege altă zi sau scrie alt sport.");
        }
        return t(
                chat,
                venue.name() + " is closed on " + Texts.day(chat, day) + ". Pick another day.",
                Texts.capital(Texts.day(chat, day)) + " e închis la " + venue.name() + ". Alege altă zi.");
    }

    /** Why a member sees the full price; nothing for everyone else. */
    private String fullPrice(Chat chat, VenueCalendar.Quote quote) {
        if (quote.membershipStarts() != null) {
            String first = Texts.date(chat, quote.membershipStarts());
            return t(
                    chat,
                    "Your membership starts on " + first + ", so you see the full price.",
                    "Abonamentul tău începe pe " + first + ", așa că vezi prețul întreg.");
        }
        if (quote.membershipEnds() == null) {
            return "";
        }
        String last = Texts.date(chat, quote.membershipEnds());
        return quote.membershipEnds().isBefore(LocalDate.now(clock.withZone(Texts.ZONE)))
                ? t(
                        chat,
                        "Your membership ended on " + last + ", so you see the full price.",
                        "Abonamentul tău s-a terminat pe " + last + ", așa că vezi prețul întreg.")
                : t(
                        chat,
                        "Your membership ends on " + last + ", so you see the full price.",
                        "Abonamentul tău e valabil până pe " + last + ", așa că vezi prețul întreg.");
    }

    /**
     * How many times a list has that begins with this one. A list that did not follow from the first one, but began
     * near an hour that was asked for, gives a row to the way back.
     */
    private static int timesFrom(int first) {
        return first % TIMES_PER_PAGE == 0 ? TIMES_PER_PAGE : TIMES_PER_PAGE - 1;
    }

    private void askTime(Chat chat, Venue venue) {
        List<Slot> slots = calendar.availability(venue.id(), chat.day, chat.sportId, chat.lengthMinutes);
        Instant near = chat.near;
        chat.near = null;
        List<Integer> shorter = !slots.isEmpty()
                ? List.of()
                : venue.rules().lengthsMinutes().stream()
                        .filter(l -> !calendar.availability(venue.id(), chat.day, chat.sportId, l)
                                .isEmpty())
                        .limit(WhatsAppSender.MAX_BUTTONS - 1L)
                        .toList();
        if (!shorter.isEmpty()) {
            // The day is not full: only this length does not fit.
            int wanted = chat.lengthMinutes;
            chat.lengthMinutes = null;
            chat.page = 0;
            chat.step = Step.LENGTH;
            List<Choice> choices = new ArrayList<>(shorter.stream()
                    .map(l -> new Choice(chat.about("l:" + l), l + " min"))
                    .toList());
            choices.add(new Choice(chat.about("e:day"), t(chat, "Another day", "Altă zi")));
            sender.buttons(
                    chat.phone,
                    t(
                            chat,
                            "No " + wanted + " minutes in a row are free on " + Texts.day(chat, chat.day)
                                    + ". Pick a shorter time or another day.",
                            Texts.capital(Texts.day(chat, chat.day)) + " nu sunt " + wanted
                                    + " de minute libere la rând. Alege o durată mai scurtă sau altă zi."),
                    choices);
            return;
        }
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
            // Two or three earlier ones too, then those after it.
            long before =
                    slots.stream().filter(s -> s.startsAt().isBefore(near)).count();
            chat.page = Math.max(0, (int) before - 2);
            if (chat.page > 0 && chat.page % TIMES_PER_PAGE == 0) {
                chat.page--;
            }
        }
        // After the last ones, from the start again.
        int from = chat.page < slots.size() ? chat.page : 0;
        chat.page = from;
        String full = "";
        List<Slot> page = slots.subList(from, Math.min(slots.size(), from + timesFrom(from)));
        List<Choice> rows = new ArrayList<>();
        if (timesFrom(from) < TIMES_PER_PAGE) {
            rows.add(new Choice(
                    chat.about("mi:" + Math.max(0, from - TIMES_PER_PAGE)), t(chat, "Earlier", "Mai devreme")));
        }
        for (Slot s : page) {
            VenueCalendar.Quote quote = calendar.quote(venue.id(), s, chat.lengthMinutes, "+" + chat.phone);
            int price = quote.priceRon();
            full = full.isEmpty() ? fullPrice(chat, quote) : full;
            rows.add(new Choice(
                    chat.about("t:" + s.startsAt().getEpochSecond()),
                    Texts.hours(s.startsAt(), s.endsAt()),
                    price > 0 ? Texts.lei(chat, price) : null));
        }
        if (from + timesFrom(from) < slots.size()) {
            int next = from + timesFrom(from);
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
                        + (full.isEmpty() ? "" : " " + full),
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
                        "Booked: " + when + ", at " + venue.name() + ", under the name " + sentence(b.customerName())
                                + "\n"
                                + terms(chat, venue, b.priceRon(), b.member(), null, b.startsAt()) + venue.name()
                                + " sees your name and phone number.",
                        "Gata, ai rezervat: " + when + ", la " + venue.name() + ", pe numele "
                                + sentence(b.customerName())
                                + "\n" + terms(chat, venue, b.priceRon(), b.member(), null, b.startsAt())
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
            chat.spokenOf = b.id();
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
            tooMany(chat, venue);
            return;
        }
        gone(chat, m, "slot-taken".equals(o.refusal()));
    }

    private void tooMany(Chat chat, Venue venue) {
        chat.restart(true);
        menu(
                chat,
                t(
                        chat,
                        "You already have 10 upcoming bookings at " + venue.name()
                                + ", the most there can be. You can cancel one from My bookings. ",
                        "Ai deja 10 rezervări viitoare la " + venue.name()
                                + ", cât se poate cel mult. Poți anula una din „Rezervările mele”. "));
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

    /** The bookings from this one on, as many as fit in one message. */
    private void showMine(Chat chat, int from) {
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
        int next = from > 0 && from < mine.size() ? from : 0;
        for (; next < mine.size(); next++) {
            Booking b = mine.get(next);
            String line = "\n" + Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt()) + ", "
                    + venueName(venues, b)
                    + (b.priceRon() > 0 ? ", " + Texts.lei(chat, b.priceRon()) : "")
                    + ("pending".equals(b.status())
                            ? t(chat, " (waiting for the venue)", " (așteaptă confirmarea bazei)")
                            : "");
            if (s.length() + line.length() > MOST_IN_BUTTONS) {
                break;
            }
            s.append(line);
        }
        boolean more = next < mine.size();
        if (!chat.bookingStarted()) {
            // Where a typed "mai multe" goes on from.
            chat.page = more ? next : 0;
        }
        sender.buttons(
                chat.phone,
                s.toString(),
                List.of(
                        more
                                ? new Choice("menu:mine-more:" + next, t(chat, "More", "Mai multe"))
                                : new Choice("menu:new", t(chat, "New booking", "Rezervare nouă")),
                        new Choice("menu:move", t(chat, "Move one", "Mută una")),
                        new Choice("menu:cancel", t(chat, "Cancel one", "Anulează una"))));
    }

    /** Meta takes 1,024 characters above buttons. */
    private static final int MOST_IN_BUTTONS = 1000;

    private static String whichToMove(Chat chat) {
        return t(chat, "Which booking do you want to move?", "Ce rezervare vrei să muți?");
    }

    private static String whichToCancel(Chat chat) {
        return t(chat, "Which booking do you want to cancel?", "Ce rezervare vrei să anulezi?");
    }

    /** Which booking to cancel or to move: nine at a time when they do not fit in one list. */
    private void askWhich(Chat chat, boolean moving, int page) {
        chat.pendingCancel = null;
        chat.pending = null;
        List<Booking> mine = calendar.upcoming("+" + chat.phone);
        if (mine.isEmpty()) {
            showMine(chat, 0);
            return;
        }
        if (mine.size() == 1) {
            if (moving) {
                askDayToMoveTo(chat, mine.getFirst().id(), 0);
            } else {
                proposeCancel(chat, mine.getFirst().id());
            }
            return;
        }
        Map<UUID, String> venues = new HashMap<>();
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        boolean fit = mine.size() <= WhatsAppSender.MAX_ROWS;
        int most = WhatsAppSender.MAX_ROWS - 1;
        // After the last ones, from the start again.
        int from = fit || page * most >= mine.size() ? 0 : page * most;
        List<Choice> rows = new ArrayList<>(mine.stream()
                .skip(from)
                .limit(fit ? WhatsAppSender.MAX_ROWS : most)
                .map(b -> new Choice(
                        (moving ? "mv:" : "c:") + b.id(),
                        bookingRow(chat, b, today),
                        b.courtName() + ", " + venueName(venues, b)))
                .toList());
        if (!fit && from + most < mine.size()) {
            int next = from / most + 1;
            rows.add(new Choice(
                    (moving ? "menu:move-more" : "menu:cancel-more") + (next == 1 ? "" : ":" + next),
                    t(chat, "Later bookings", "Următoarele")));
        }
        if (!chat.bookingStarted()) {
            chat.page = from / most;
        }
        String question = moving ? whichToMove(chat) : whichToCancel(chat);
        chat.remember(false, question);
        sender.list(chat.phone, question, t(chat, "Bookings", "Rezervări"), rows);
        chat.listed = new Chat.Listed(null, null, numbered(rows));
    }

    /** The player's booking, if it can still move; otherwise says why not. */
    private Optional<Booking> toMove(Chat chat, UUID bookingId) {
        Optional<Booking> mine = calendar.upcoming("+" + chat.phone).stream()
                .filter(b -> b.id().equals(bookingId))
                .findFirst();
        if (mine.isEmpty()) {
            notUpcoming(chat);
            return Optional.empty();
        }
        Booking b = mine.get();
        String refusal = calendar.movePrice(b, b.startsAt(), minutes(b)).refusal();
        if (refusal != null) {
            text(chat, notMoved(chat, b, refusal));
            return Optional.empty();
        }
        return mine;
    }

    private static int minutes(Booking b) {
        return (int) java.time.Duration.between(b.startsAt(), b.endsAt()).toMinutes();
    }

    private String notMoved(Chat chat, Booking b, String refusal) {
        String call = calendar.venueOf(b).map(v -> " " + Texts.call(chat, v)).orElse("");
        return switch (refusal) {
            case "booked-for-a-game" ->
                t(
                        chat,
                        "This court is booked for a game. Change the game's time in Courtal.",
                        "Terenul acesta e rezervat pentru un meci. Schimbă ora meciului în Courtal.");
            case "too-late-to-cancel" ->
                t(chat, "It's too late to move this booking here.", "E prea târziu să muți rezervarea asta aici.")
                        + call;
            case "booking-past" -> t(chat, "That booking has already started.", "Rezervarea a început deja.");
            default -> t(chat, "That booking can't be moved here.", "Rezervarea asta nu poate fi mutată aici.") + call;
        };
    }

    private void askDayToMoveTo(Chat chat, UUID bookingId, int from) {
        askDayToMoveTo(chat, bookingId, from, "");
    }

    private void askDayToMoveTo(Chat chat, UUID bookingId, int from, String before) {
        toMove(chat, bookingId).ifPresent(b -> askDayToMoveTo(chat, b, from, before));
    }

    private void askDayToMoveTo(Chat chat, Booking b, int from, String before) {
        Venue venue = calendar.venueOf(b).orElseThrow(() -> new VenueCalendar.Unavailable("No venue"));
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        int count = venue.rules().maxDaysAhead() + 1;
        int first = from > 0 && from < count ? from : 0;
        List<Choice> rows = new ArrayList<>();
        int i = first;
        // A row stays free for the way to the later days.
        for (; i < count && rows.size() < WhatsAppSender.MAX_ROWS - 1; i++) {
            LocalDate d = today.plusDays(i);
            boolean offered = d.equals(today)
                    ? !calendar.timesToMoveTo(b, d).isEmpty()
                    : calendar.open(venue.id(), b.sportId(), d);
            if (offered) {
                rows.add(new Choice("md:" + b.id() + "/" + d, Texts.dayShort(chat, d, today)));
            }
        }
        if (i < count) {
            rows.add(new Choice("mv:" + b.id() + "/" + i, t(chat, "Later days", "Zilele următoare")));
        }
        if (rows.isEmpty()) {
            text(chat, notMoved(chat, b, ""));
            return;
        }
        String when = Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt());
        String question =
                before + t(chat, "Which day do you want to move this to: ", "Pe ce zi muți rezervarea: ") + when + "?";
        chat.remember(false, question);
        sender.list(chat.phone, question, t(chat, "Days", "Zile"), rows);
        chat.listed = new Chat.Listed(b.id(), null, rows(rows));
    }

    private void askTimeToMoveTo(Chat chat, UUID bookingId, LocalDate day, int from, String before) {
        Optional<Booking> mine = toMove(chat, bookingId);
        if (mine.isEmpty()) {
            return;
        }
        Booking b = mine.get();
        List<Slot> free = calendar.timesToMoveTo(b, day);
        if (free.isEmpty()) {
            askDayToMoveTo(
                    chat,
                    b,
                    0,
                    t(
                            chat,
                            "There are no free times on " + Texts.day(chat, day) + ". ",
                            "Nu mai sunt ore libere " + Texts.day(chat, day) + ". "));
            return;
        }
        int first = from > 0 && from < free.size() ? from : 0;
        List<Choice> rows = new ArrayList<>(free.stream()
                .skip(first)
                .limit(TIMES_PER_PAGE)
                .map(s -> new Choice(
                        "mt:" + b.id() + "/" + s.startsAt().getEpochSecond(), Texts.hours(s.startsAt(), s.endsAt())))
                .toList());
        if (first + TIMES_PER_PAGE < free.size()) {
            rows.add(new Choice(
                    "md:" + b.id() + "/" + day + "/" + (first + TIMES_PER_PAGE), t(chat, "Later", "Mai târziu")));
        }
        rows.add(new Choice("mv:" + b.id(), t(chat, "Another day", "Altă zi")));
        String question = before
                + t(
                        chat,
                        "What time do you want to move it to on " + Texts.day(chat, day) + "?",
                        "La ce oră o muți " + Texts.day(chat, day) + "?");
        chat.remember(false, question);
        sender.list(chat.phone, question, t(chat, "Times", "Ore"), rows);
        chat.listed = new Chat.Listed(b.id(), day, rows(rows));
    }

    /** Asks before anything moves, with the new price. */
    private void proposeMove(Chat chat, UUID bookingId, Instant startsAt) {
        proposeMove(chat, bookingId, startsAt, "");
    }

    /** {@code before} is said in front of the question. */
    private void proposeMove(Chat chat, UUID bookingId, Instant startsAt, String before) {
        Optional<Booking> mine = toMove(chat, bookingId);
        if (mine.isEmpty()) {
            return;
        }
        Booking b = mine.get();
        VenueCalendar.MovePrice price = calendar.movePrice(b, startsAt, minutes(b));
        if (price.priceRon() == null) {
            text(chat, taken(chat));
            askTimeToMoveTo(chat, bookingId, Texts.localDay(startsAt), 0, "");
            return;
        }
        Optional<Venue> venue = calendar.venueOf(b);
        String question = before
                + Texts.moveQuestion(
                        chat,
                        venue.map(Venue::name).orElse(""),
                        b,
                        startsAt,
                        startsAt.plusSeconds(minutes(b) * 60L),
                        price.priceRon())
                + venue.map(v -> Texts.lastChange(chat, v, startsAt, clock.instant()))
                        .orElse("");
        chat.pending = new Chat.Pending(
                UUID.randomUUID(),
                MOVE_HERE,
                Map.of(
                        "booking", b.id().toString(),
                        "start", startsAt.toString(),
                        "price", price.priceRon().toString()),
                question);
        chat.remember(false, question);
        sender.buttons(
                chat.phone,
                question,
                List.of(
                        new Choice("ga:" + chat.pending.key(), t(chat, "Move it", "Mută")),
                        new Choice("gn", t(chat, "No", "Nu"))));
    }

    private static String taken(Chat chat) {
        return t(chat, "Someone just took that time. Pick another one.", "Cineva tocmai a luat ora asta. Alege alta.");
    }

    /** Does what {@link #proposeMove} asked. The old time is given up only when the new one is the player's. */
    private void move(Chat chat, Chat.Pending asked) {
        UUID id = UUID.fromString(String.valueOf(asked.input().get("booking")));
        Instant startsAt = Instant.parse(String.valueOf(asked.input().get("start")));
        Optional<Booking> mine = toMove(chat, id);
        if (mine.isEmpty()) {
            return;
        }
        Booking old = mine.get();
        Outcome o = calendar.move(
                old,
                startsAt,
                minutes(old),
                "+" + chat.phone,
                Integer.valueOf(String.valueOf(asked.input().get("price"))),
                asked.key());
        if (o.booking() != null) {
            chat.spokenOf = o.booking().id();
            text(chat, Texts.moved(chat, calendar.venueOf(old).map(Venue::name).orElse(""), old, o.booking()));
            return;
        }
        switch (o.refusal()) {
            // Asked again, with the price it has now.
            case "price-changed" ->
                proposeMove(
                        chat,
                        id,
                        startsAt,
                        t(
                                chat,
                                "The price has changed meanwhile, so nothing was moved. ",
                                "Prețul s-a schimbat între timp, așa că nu am mutat nimic. "));
            case "slot-taken" -> {
                text(chat, taken(chat));
                askTimeToMoveTo(chat, id, Texts.localDay(startsAt), 0, "");
            }
            default -> text(chat, notMoved(chat, old, o.refusal()));
        }
    }

    /** Cancels it when it is still at the time the player was asked about; otherwise asks again (COURTAL-404). */
    private void cancel(Chat chat, UUID bookingId, Instant asked) {
        Optional<Booking> mine = calendar.upcoming("+" + chat.phone).stream()
                .filter(b -> b.id().equals(bookingId))
                .findFirst();
        if (mine.isEmpty()) {
            notUpcoming(chat);
            return;
        }
        if (!mine.get().startsAt().equals(asked)) {
            proposeCancel(
                    chat,
                    bookingId,
                    asked == null
                            ? ""
                            : t(
                                    chat,
                                    "This booking was moved meanwhile, so nothing was cancelled. ",
                                    "Rezervarea a fost mutată între timp, așa că nu am anulat nimic. "));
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
                                    "Am anulat: " + Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt()) + ".")
                            + venue.map(v -> moneyBack(chat, v, mine.get())).orElse(""));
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

    /** Whom to ask for the money of a cancelled booking that the venue had marked as paid (COURTAL-431). */
    private static String moneyBack(Chat chat, Venue venue, Booking b) {
        if (!b.paid() || b.priceRon() <= 0) {
            return "";
        }
        String paid = Texts.lei(chat, b.priceRon());
        return t(
                        chat,
                        " You had paid " + paid + ". About the money, talk to the venue. ",
                        " Era plătită, " + paid + ". Pentru bani, vorbește cu baza. ")
                + Texts.call(chat, venue);
    }

    /** Cancelled already, over, or not theirs: never said which. */
    private void notUpcoming(Chat chat) {
        text(
                chat,
                t(
                        chat,
                        "That booking isn't among your upcoming ones any more.",
                        "Rezervarea aceea nu mai e printre cele viitoare."));
        showMine(chat, 0);
    }

    private void menu(Chat chat) {
        menu(chat, "");
    }

    /** The menu, after a word about what just happened. */
    private void menu(Chat chat, String before) {
        chat.pendingCancel = null;
        chat.pending = null;
        chat.step = Step.DONE;
        String question = before + t(chat, "What would you like to do?", "Ce vrei să faci?");
        chat.remember(false, question);
        sender.buttons(
                chat.phone,
                question,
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
