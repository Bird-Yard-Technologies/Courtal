package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.ai.FakeBudget;
import app.courtal.whatsapp.WhatsAppSender.Choice;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/**
 * The booking conversation against the demo calendar (COURTAL-224, decision D30), in Romanian and English: a whole
 * booking, a time taken meanwhile, a double tap, my bookings and cancelling. WhatsAppChats and sport names are kept in memory.
 */
class BotTest {

    /** Wednesday 16 December 2026, 10:00 in Cluj. */
    /** Voice messages switched off, as without the OpenAI key. */
    static final VoiceNotes NO_VOICE = new VoiceNotes() {
        @Override
        public boolean on() {
            return false;
        }

        @Override
        public Heard hear(String audioId) {
            return Heard.NOTHING;
        }
    };

    static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-16T08:00:00Z"), ZoneOffset.UTC);

    static final String ANDREI_NUMBER = "40700000001";
    private static final String ANDREI = ANDREI_NUMBER;
    private static final String TOM = "447700900123";

    /** What the bot sent: the text, and the ids of the buttons or list rows under it. */
    record Sent(String to, String body, List<String> choices, List<String> titles, List<String> taps) {

        /** {@code taps} are the whole ids; {@code choices} leave out what each one is about (COURTAL-309). */
        static Sent of(String to, String body, List<Choice> choices) {
            return new Sent(
                    to,
                    body,
                    choices.stream()
                            .map(c -> c.id().replaceAll("@.*", ""))
                            .map(id -> id.startsWith("ok:") ? "ok" : id)
                            .map(id -> id.startsWith("cy:") ? id.replaceAll("/.*", "") : id)
                            .toList(),
                    choices.stream().map(Choice::title).toList(),
                    choices.stream().map(Choice::id).toList());
        }

        /** The whole id of one of this message's buttons. */
        String tap(String choice) {
            return taps.get(choices.indexOf(choice));
        }
    }

    static final class RecordingSender extends WhatsAppSender {

        final List<Sent> sent = new ArrayList<>();

        RecordingSender() {
            super(
                    new WhatsAppSettings("t", "s", "v", "1", "http://localhost:1", false, "", "", "", ""),
                    JsonMapper.builder().build());
        }

        @Override
        boolean text(String to, String body) {
            sent.add(Sent.of(to, body, List.of()));
            return true;
        }

        @Override
        boolean buttons(String to, String body, List<Choice> choices) {
            assertThat(choices).allMatch(c -> c.id().length() <= 256);
            sent.add(Sent.of(to, body, choices));
            return true;
        }

        @Override
        boolean list(String to, String body, String button, List<Choice> rows) {
            assertThat(rows).allMatch(c -> c.id().length() <= 200);
            sent.add(Sent.of(to, body, rows));
            return true;
        }

        Sent last() {
            return sent.getLast();
        }

        /** The whole id of the newest button like {@code choice}, or {@code choice} itself if none was sent. */
        String newest(String choice) {
            return sent.reversed().stream()
                    .filter(s -> s.choices().contains(choice))
                    .findFirst()
                    .map(s -> s.tap(choice))
                    .orElse(choice);
        }
    }

    static final class MemoryChats extends WhatsAppChats {

        final Map<String, Chat> chats = new HashMap<>();

        MemoryChats() {
            super(null, null, CLOCK);
        }

        @Override
        void with(String phone, String defaultLanguage, Consumer<Chat> work) {
            Chat stored = chats.get(phone);
            Chat chat = stored == null ? new Chat(phone, defaultLanguage, true) : copy(stored);
            work.accept(chat);
            chats.put(phone, chat);
        }

        @Override
        String languageOf(String phone) {
            Chat c = chats.get(phone);
            return c == null ? null : c.language;
        }

        final Map<String, Boolean> reminders = new HashMap<>();

        @Override
        void setReminders(String phone, boolean on) {
            reminders.put(phone, on);
        }

        private static Chat copy(Chat s) {
            Chat c = new Chat(s.phone, s.language, false);
            c.history.addAll(s.history);
            c.name = s.name;
            c.step = s.step;
            c.venueId = s.venueId;
            c.sportId = s.sportId;
            c.day = s.day;
            c.lengthMinutes = s.lengthMinutes;
            c.startsAt = s.startsAt;
            c.page = s.page;
            c.bookingKey = s.bookingKey;
            c.pendingCancel = s.pendingCancel;
            c.pendingCancelStart = s.pendingCancelStart;
            c.interrupted = s.interrupted;
            c.toldRon = s.toldRon;
            c.toldCourt = s.toldCourt;
            c.offTopic = s.offTopic;
            c.pausedUntil = s.pausedUntil;
            c.pending = s.pending;
            c.listed = s.listed;
            c.wantedTime = s.wantedTime;
            c.spokenOf = s.spokenOf;
            return c;
        }
    }

    static final class SportNames extends Texts {

        SportNames() {
            super(null);
        }

        @Override
        String sport(Chat chat, String sportId) {
            return switch (sportId) {
                case "tennis" -> chat.romanian() ? "Tenis" : "Tennis";
                case "football" -> chat.romanian() ? "Fotbal" : "Football";
                default -> "Padel";
            };
        }
    }

    private final DemoCalendar calendar = new DemoCalendar(CLOCK);
    private final RecordingSender sender = new RecordingSender();
    private final MemoryChats chats = new MemoryChats();
    private final Bot bot = new Bot(
            chats,
            calendar,
            sender,
            new SportNames(),
            CLOCK,
            new Assistant(
                    AssistantConfig.OFF,
                    calendar,
                    new SportNames(),
                    CLOCK,
                    JsonMapper.builder().build(),
                    new FakeBudget(),
                    null),
            NO_VOICE,
            new FakeBudget(),
            null);

    private Sent say(String from, String text) {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), from, "Andrei", text, null));
        return sender.last();
    }

    private Sent pick(String from, String choice) {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), from, "Andrei", "", sender.newest(choice)));
        return sender.last();
    }

    private static String at(String localDateTime) {
        return "t:"
                + java.time.LocalDateTime.parse(localDateTime)
                        .atZone(Texts.ZONE)
                        .toEpochSecond();
    }

    /** Takes a player from the venue's link to the confirmation of tennis on Friday at 19:00 for 60 minutes. */
    private Sent upToConfirmation(String from, String link) {
        Sent sports = say(from, link);
        assertThat(sports.body()).contains("Baza demo Courtal.");
        assertThat(sports.choices()).containsExactly("s:tennis", "s:padel", "s:football");
        Sent days = pick(from, "s:tennis");
        // Not Sunday 20 December, when it is closed.
        assertThat(days.choices())
                .hasSize(9)
                .doesNotContain("d:2026-12-20")
                .first()
                .isEqualTo("d:2026-12-16");
        Sent lengths = pick(from, "d:2026-12-18");
        assertThat(lengths.choices()).containsExactly("l:60", "l:90", "l:120");
        Sent times = pick(from, "l:60");
        assertThat(times.titles()).first().isEqualTo("08:00-09:00");
        assertThat(times.choices()).hasSize(10).endsWith("m:1", "e:day");
        pick(from, "m:1");
        Sent later = pick(from, "m:2");
        assertThat(later.titles()).contains("19:00-20:00");
        return pick(from, at("2026-12-18T19:00"));
    }

    /** COURTAL-421. */
    @Test
    void whatThePlayerAlreadyHasAtThatTimeIsToldBeforeBooking() {
        calendar.already = List.of(
                new app.courtal.management.SameTime.Plan(
                        "Tenis simplu",
                        "Tennis singles",
                        "Baza Sportivă Napoca",
                        java.time.Instant.parse("2026-12-18T16:30:00Z"),
                        java.time.Instant.parse("2026-12-18T18:00:00Z")),
                new app.courtal.management.SameTime.Plan(
                        null,
                        null,
                        "Enjoy",
                        java.time.Instant.parse("2026-12-18T17:00:00Z"),
                        java.time.Instant.parse("2026-12-18T18:00:00Z")));
        upToConfirmation(ANDREI, "Rezervare demo");
        Sent confirm = pick(ANDREI, "n:profile");
        assertThat(confirm.body())
                .contains("\nAi deja atunci: Tenis simplu, 18:30-20:00; un teren la Enjoy, 19:00-20:00.\n");
        assertThat(confirm.titles()).first().isEqualTo("Rezervă");
    }

    @Test
    void aPlayerBooksFromTheVenuesLinkInRomanian() {
        Sent name = upToConfirmation(ANDREI, "Rezervare demo");
        assertThat(name.body()).startsWith("Pe ce nume fac rezervarea?");
        assertThat(name.choices()).containsExactly("n:profile");

        Sent confirm = pick(ANDREI, "n:profile");
        assertThat(confirm.body()).isEqualTo("""
                        Tenis la Baza demo Courtal, Teren 1
                        Vineri 18 decembrie, 19:00-20:00
                        Pe numele Andrei
                        100 de lei. Plătești la bază.
                        Poți anula aici până vineri 18 decembrie la 15:00.
                        Baza demo Courtal va vedea numele și numărul tău de telefon.""");
        assertThat(confirm.titles()).containsExactly("Rezervă", "Altă oră", "Schimbă altceva");

        Sent booked = pick(ANDREI, "ok");
        assertThat(booked.body()).isEqualTo("""
                        Gata, ai rezervat: Teren 1, vineri 18 decembrie, 19:00-20:00, la Baza demo Courtal, pe numele Andrei.
                        100 de lei. Plătești la bază.
                        Poți anula aici până vineri 18 decembrie la 15:00.
                        Baza demo Courtal vede numele și numărul tău de telefon.""");
        assertThat(booked.titles()).containsExactly("Anulează");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
        assertThat(calendar.upcoming("+" + ANDREI).getFirst().customerName()).isEqualTo("Andrei");

        // A second tap on "Rezervă" books nothing more.
        pick(ANDREI, "ok");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
        assertThat(sender.last().titles()).contains("Rezervare nouă");
    }

    @Test
    void aTimeTakenMeanwhileOffersTheOthersInEnglish() {
        Sent name = upToConfirmation(TOM, "Book demo");
        assertThat(name.body()).startsWith("What name should the booking be under?");
        say(TOM, "Tom");
        assertThat(sender.last().body()).isEqualTo("""
                        Tennis at Baza demo Courtal, Teren 1
                        Friday 18 December, 19:00-20:00
                        Under the name Tom
                        100 lei. You pay at the venue.
                        You can cancel here until Friday 18 December at 15:00.
                        Baza demo Courtal will see your name and phone number.""");

        // Both tennis courts at 19:00 are taken before Tom taps Book.
        Instant seven = Instant.parse("2026-12-18T17:00:00Z");
        for (int i = 0; i < 2; i++) {
            calendar.book(
                    DemoCalendar.VENUE_ID,
                    new VenueCalendar.NewBooking("tennis", seven, 60, "Other", "+40700000009"),
                    UUID.randomUUID());
        }

        int before = sender.sent.size();
        pick(TOM, "ok");
        assertThat(sender.sent.get(before).body()).isEqualTo("Someone just took that time. Pick another one.");
        assertThat(sender.last().titles()).doesNotContain("19:00-20:00");
        assertThat(calendar.upcoming("+" + TOM)).isEmpty();
    }

    @Test
    void myBookingsAndCancellingWorkAtAnyPoint() {
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        pick(ANDREI, "ok");
        UUID booking = calendar.upcoming("+" + ANDREI).getFirst().id();

        Sent mine = say(ANDREI, "Rezervările mele");
        assertThat(mine.body())
                .isEqualTo(
                        "Rezervările tale:\nTeren 1, vineri 18 decembrie, 19:00-20:00, Baza demo Courtal, 100 de lei");

        // The only one: it asks first, and says which.
        Sent sure = say(ANDREI, "Anulează");
        assertThat(sure.choices()).containsExactly("cy:" + booking, "keep");
        assertThat(sure.body())
                .isEqualTo("Anulez rezervarea: Teren 1, vineri 18 decembrie, 19:00-20:00, la Baza demo Courtal?");
        assertThat(sure.titles()).containsExactly("Anulează", "Păstrează");
        assertThat(pick(ANDREI, "keep").body()).isEqualTo("Bine, rezervarea rămâne.");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);

        Sent cancelled = pick(ANDREI, "cy:" + booking);
        assertThat(cancelled.body()).isEqualTo("Am anulat: Teren 1, vineri 18 decembrie, 19:00-20:00.");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();

        // Someone else's booking id cannot be cancelled from this chat.
        upToConfirmation(TOM, "Book demo");
        say(TOM, "Tom");
        pick(TOM, "ok");
        UUID toms = calendar.upcoming("+" + TOM).getFirst().id();
        pick(ANDREI, "c:" + toms);
        assertThat(sender.last().body()).doesNotContain("Anulez");
        pick(ANDREI, "cy:" + toms);
        assertThat(calendar.upcoming("+" + TOM)).hasSize(1);

        Sent english = say(ANDREI, "English");
        assertThat(english.titles()).containsExactly("New booking", "My bookings", "Română");
        assertThat(say(ANDREI, "my bookings").body()).isEqualTo("You have no upcoming bookings.");
    }

    /** Taps exactly this id, from a message further up in the chat. */
    private Sent tapOld(String from, String wholeId) {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), from, "Andrei", "", wholeId));
        return sender.last();
    }

    @Test
    void anOldBookButtonNeverBooksSomethingElse() {
        upToConfirmation(ANDREI, "Rezervare demo");
        Sent tennis = pick(ANDREI, "n:profile");
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:padel");
        pick(ANDREI, "d:2026-12-19");
        pick(ANDREI, "l:90");
        Sent padel = pick(ANDREI, at("2026-12-19T08:00"));
        assertThat(padel.body()).startsWith("Padel la");

        int before = sender.sent.size();
        tapOld(ANDREI, tennis.tap("ok"));
        assertThat(sender.sent.get(before).body())
                .isEqualTo("Mesajul acela e vechi, așa că nu am rezervat nimic în plus.");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
        // The confirmation the chat is at is shown again, and still books what it says.
        assertThat(sender.last().body()).isEqualTo(padel.body());
        tapOld(ANDREI, padel.tap("ok"));
        assertThat(calendar.upcoming("+" + ANDREI))
                .singleElement()
                .satisfies(b -> assertThat(b.startsAt()).isEqualTo(Instant.parse("2026-12-19T06:00:00Z")));
    }

    @Test
    void everyOldButtonIsAnsweredAfterABooking() {
        upToConfirmation(ANDREI, "Rezervare demo");
        Sent confirm = pick(ANDREI, "n:profile");
        List<Sent> all = List.copyOf(sender.sent);
        tapOld(ANDREI, confirm.tap("ok"));
        for (Sent message : all) {
            for (String tap : message.taps()) {
                int before = sender.sent.size();
                Sent answer = tapOld(ANDREI, tap);
                assertThat(sender.sent).as(tap).hasSizeGreaterThan(before);
                assertThat(answer.body())
                        .as(tap)
                        .doesNotContain("Ceva n-a mers")
                        .doesNotContain("Nu mai sunt ore");
            }
        }
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);

        // "Another time" moves what was booked from its message (COURTAL-414).
        assertThat(tapOld(ANDREI, confirm.tap("chg")).body()).isEqualTo("La ce oră o muți vineri 18 decembrie?");
        assertThat(tapOld(ANDREI, confirm.tap("more")).body()).startsWith("Ai făcut deja rezervarea: Teren 1, vineri");
        assertThat(sender.last().titles()).containsExactly("Mută", "Anulează", "Rezervare nouă");
    }

    @Test
    void anOldTimeKeepsTheDayAndLengthOfItsOwnList() {
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:tennis");
        Sent days = sender.last();
        pick(ANDREI, "d:2026-12-18");
        Sent friday = pick(ANDREI, "l:60");
        tapOld(ANDREI, days.tap("d:2026-12-19"));
        pick(ANDREI, "l:120");

        tapOld(ANDREI, friday.tap(at("2026-12-18T08:00")));
        assertThat(pick(ANDREI, "n:profile").body())
                .startsWith("Tenis la Baza demo Courtal, Teren 1\nVineri 18 decembrie, 08:00-09:00\n");
    }

    @Test
    void bookingFromTheMenuStillWorksAndACancelledBookingIsSaidToBeGone() {
        upToConfirmation(ANDREI, "Rezervare demo");
        Sent confirm = pick(ANDREI, "n:profile");
        say(ANDREI, "meniu");
        assertThat(tapOld(ANDREI, confirm.tap("ok")).body()).startsWith("Gata, ai rezervat: Teren 1, vineri 18");

        String cancel = sender.last().taps().getFirst();
        assertThat(tapOld(ANDREI, tapOld(ANDREI, cancel).tap("cy:" + cancel.substring(2)))
                        .body())
                .startsWith("Am anulat:");
        int before = sender.sent.size();
        tapOld(ANDREI, cancel);
        assertThat(sender.sent.get(before).body()).isEqualTo("Rezervarea aceea nu mai e printre cele viitoare.");
    }

    @Test
    void aButtonFromBeforeThisVersionAsksTheCurrentQuestionAgain() {
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:tennis");
        for (String bare :
                List.of("ok", "chg", "l:60", "t:1766077200", "m:1", "n:profile", "d:2026-12-18", "s:padel")) {
            int before = sender.sent.size();
            assertThat(tapOld(ANDREI, bare).body()).as(bare).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");
            assertThat(sender.sent.get(before).body()).as(bare).startsWith("Mesajul acela e vechi");
        }
    }

    @Test
    void aPriceThatChangedMeanwhileIsShownBeforeBooking() {
        upToConfirmation(ANDREI, "Rezervare demo");
        Sent confirm = pick(ANDREI, "n:profile");
        calendar.perHour = 120;

        int before = sender.sent.size();
        Sent again = tapOld(ANDREI, confirm.tap("ok"));
        assertThat(sender.sent.get(before).body()).startsWith("Prețul s-a schimbat între timp");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
        assertThat(again.body()).contains("120 de lei. Plătești la bază.");
        assertThat(tapOld(ANDREI, again.tap("ok")).body()).contains("120 de lei");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    @Test
    void tooLateToCancelGivesTheLimitAndTheVenuesNumber() {
        // It is 10:00; 12:00 today is less than four hours away.
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:tennis");
        pick(ANDREI, "d:2026-12-16");
        assertThat(pick(ANDREI, "l:60").titles()).first().isEqualTo("11:00-12:00");
        pick(ANDREI, at("2026-12-16T12:00"));
        assertThat(pick(ANDREI, "n:profile").body())
                .contains("E prea aproape de începere ca să o mai poți anula aici.");
        pick(ANDREI, "ok");
        UUID booking = calendar.upcoming("+" + ANDREI).getFirst().id();

        assertThat(pick(ANDREI, "c:" + booking).body())
                .isEqualTo("E prea târziu să anulezi aici: se putea până miercuri 16 decembrie la 08:00. "
                        + "Sună la Baza demo Courtal: 0264 000 000.");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    @Test
    void aTimeTakenBeforeTheConfirmationIsSaidRightAway() {
        upToConfirmation(ANDREI, "Rezervare demo");
        for (int i = 0; i < 2; i++) {
            calendar.book(
                    DemoCalendar.VENUE_ID,
                    new VenueCalendar.NewBooking(
                            "tennis", Instant.parse("2026-12-18T17:00:00Z"), 60, "Other", "+40700000009"),
                    UUID.randomUUID());
        }
        int before = sender.sent.size();
        assertThat(pick(ANDREI, "n:profile").body()).isEqualTo("Ore libere vineri 18 decembrie.");
        assertThat(sender.sent.get(before).body()).isEqualTo("Ora asta nu mai poate fi rezervată. Alege alta.");
    }

    @Test
    void leiReadNaturallyInRomanian() {
        Chat ro = new Chat("40700000001", "ro", false);
        assertThat(List.of(1, 15, 20, 100, 101, 115, 120, 150).stream()
                        .map(n -> Texts.lei(ro, n))
                        .toList())
                .containsExactly(
                        "1 leu", "15 lei", "20 de lei", "100 de lei", "101 lei", "115 lei", "120 de lei", "150 de lei");
        assertThat(Texts.lei(new Chat("447700900123", "en", false), 150)).isEqualTo("150 lei");
    }

    /** A button that would only say that it is too late is left out. */
    @Test
    void aBookingTooCloseToCancelHasNoCancelButton() {
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:tennis");
        pick(ANDREI, "d:2026-12-16");
        pick(ANDREI, "l:60");
        pick(ANDREI, at("2026-12-16T12:00"));
        pick(ANDREI, "n:profile");
        Sent booked = pick(ANDREI, "ok");
        assertThat(booked.body()).startsWith("Gata, ai rezervat").contains("E prea aproape de începere");
        assertThat(booked.choices()).isEmpty();
    }

    /** The venue takes bookings 14 days ahead; one list has room for ten rows. */
    @Test
    void theLaterDaysCanBePickedAndTyped() {
        say(ANDREI, "Rezervare demo");
        Sent days = pick(ANDREI, "s:tennis");
        assertThat(days.choices()).hasSize(9).contains("d:2026-12-24").endsWith("dm:1");
        Sent later = pick(ANDREI, "dm:1");
        assertThat(later.choices()).hasSize(6).startsWith("d:2026-12-25").endsWith("d:2026-12-30");
        assertThat(pick(ANDREI, "d:2026-12-30").body()).isEqualTo("Cât timp?");

        for (String typed : List.of("30 decembrie", "miercuri, 30 dec", "30.12", "pe 30 decembrie")) {
            say(ANDREI, "alta zi");
            assertThat(say(ANDREI, typed).body()).as(typed).isEqualTo("Cât timp?");
            assertThat(chats.chats.get(ANDREI).day).as(typed).isEqualTo(LocalDate.of(2026, 12, 30));
        }

        say(ANDREI, "alta zi");
        int before = sender.sent.size();
        assertThat(say(ANDREI, "10 ianuarie").body()).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");
        assertThat(sender.sent.get(before).body())
                .isEqualTo("Acolo poți rezerva până miercuri 30 decembrie. Alege altă zi.");
        // No such day.
        say(ANDREI, "31 februarie");
        assertThat(sender.sent.get(sender.sent.size() - 2).body()).startsWith("Nu am înțeles.");
    }

    @Test
    void questionsAboutTheVenueAreAnsweredWithWhatCourtalKnows() {
        say(ANDREI, "Rezervare demo");
        assertThat(answerTo("unde e?"))
                .isEqualTo("Baza demo Courtal: Strada Exemplu 1, Cluj-Napoca.\n"
                        + "Pentru altceva: sună la Baza demo Courtal: 0264 000 000.");
        assertThat(answerTo("Aveți parcare?")).startsWith("Parcare gratuită.\nPentru altceva: ");
        // Closed on Sunday 20 December.
        assertThat(answerTo("care e programul?"))
                .startsWith("Miercuri 16 decembrie: 08:00-22:00\n")
                .contains("Duminică 20 decembrie: închis\n");
        // The booking in progress goes on.
        assertThat(sender.last().body()).isEqualTo("Baza demo Courtal. Ce vrei să joci?");
    }

    /** The bot's first message after this one. */
    private String answerTo(String question) {
        int before = sender.sent.size();
        say(ANDREI, question);
        return sender.sent.get(before).body();
    }

    /** A profile name may be anything; the venue sees the booking's name. */
    @Test
    void aProfileNameThatIsNoNameIsNotOffered() {
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:tennis");
        pick(ANDREI, "d:2026-12-18");
        pick(ANDREI, "l:60");
        String time = sender.newest(at("2026-12-18T08:00"));
        String spam = "www.castiga.ro 0722123456";
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), ANDREI, spam, "", time));
        assertThat(sender.last().body()).startsWith("Pe ce nume fac rezervarea?");
        assertThat(sender.last().choices()).isEmpty();

        // The button of a message from before.
        pick(ANDREI, at("2026-12-18T08:00"));
        String profile = sender.newest("n:profile");
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), ANDREI, spam, "", profile));
        assertThat(sender.last().body()).isEqualTo("Scrie un nume pentru rezervare.");
        assertThat(chats.chats.get(ANDREI).name).isNull();
    }

    @Test
    void everyBookingCanBeReachedToCancelIt() {
        for (int i = 0; i < 12; i++) {
            Instant start = Instant.parse("2026-12-18T07:00:00Z").plusSeconds(3600L * i);
            assertThat(calendar.book(
                                    DemoCalendar.VENUE_ID,
                                    new VenueCalendar.NewBooking("tennis", start, 60, "Andrei", "+" + ANDREI),
                                    UUID.randomUUID())
                            .refusal())
                    .isNull();
        }
        Sent first = say(ANDREI, "Anulează");
        assertThat(first.choices()).hasSize(10).endsWith("menu:cancel-more");
        Sent rest = pick(ANDREI, "menu:cancel-more");
        assertThat(rest.titles()).containsExactly("Vin 18 dec 18:00", "Vin 18 dec 19:00", "Vin 18 dec 20:00");
    }

    @Test
    void anUnknownVenueIsAskedForByName() {
        Sent first = say(ANDREI, "Salut");
        assertThat(first.body())
                .isEqualTo("Salut. Aici poți rezerva un teren, îți poți vedea rezervările sau poți anula una. La ce "
                        + "bază vrei să rezervi? Scrie numele ei.");
        // Quoted as the player wrote it.
        assertThat(say(ANDREI, "Arena Țintă").body())
                .isEqualTo("Nu am găsit nicio bază cu numele „Arena Țintă”. Scrie numele așa cum apare pe firma sau "
                        + "pagina ei.");
        assertThat(say(ANDREI, "vreau un teren maine").body())
                .isEqualTo("Scrie doar numele bazei la care vrei să rezervi.");
        assertThat(say(ANDREI, "baza demo").choices()).containsExactly("s:tennis", "s:padel", "s:football");
    }

    @Test
    void aFirstMessageThatNamesNoVenueIsGreeted() {
        for (String first : List.of("Bună ziua", "Bună!", "vreau si eu ceva", "Buna seara", "?")) {
            chats.chats.clear();
            assertThat(say(ANDREI, first).body()).as(first).startsWith("Salut. Aici poți rezerva un teren");
        }
        for (String first : List.of("Hi", "Good morning", "hello")) {
            chats.chats.clear();
            assertThat(say(TOM, first).body()).as(first).startsWith("Hello. Here you can book a court");
        }
        chats.chats.clear();
        assertThat(say(ANDREI, "mulțumesc").body()).startsWith("Cu plăcere.");
        assertThat(say(ANDREI, "stop").body()).startsWith("Bine. Scrie „meniu”");
        assertThat(say(ANDREI, "cât costă?").body()).startsWith("La ce bază");
        assertThat(sender.sent.get(sender.sent.size() - 2).body()).startsWith("Prețul apare lângă fiecare oră");
        chats.chats.clear();
        assertThat(say(TOM, "Thanks").body()).startsWith("You're welcome.");
        assertThat(say(TOM, "stop").body()).startsWith("OK. Write menu");
    }

    @Test
    void theVenuesLinkGreetsAndSaysWhere() {
        assertThat(say(ANDREI, "Rezervare demo").body()).isEqualTo("Salut. Baza demo Courtal. Ce vrei să joci?");
        assertThat(say(ANDREI, "tenis").body()).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");
    }

    @Test
    void cancelLeavesTheBookingInProgressAtAnyQuestion() {
        upToConfirmation(ANDREI, "Rezervare demo");
        Sent left = say(ANDREI, "anulare");
        assertThat(left.body()).isEqualTo("Bine, am renunțat. Nu am rezervat nimic. Ce vrei să faci?");
        assertThat(left.titles()).containsExactly("Rezervare nouă", "Rezervările mele", "English");
        assertThat(chats.chats.get(ANDREI).name).isNull();
        // The next word is not a name any more.
        assertThat(say(ANDREI, "da").body()).isEqualTo("Nu am înțeles. Ce vrei să faci?");
        assertThat(chats.chats.get(ANDREI).name).isNull();

        // With a booking already made, it says where to cancel that one; the booking itself stays.
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        pick(ANDREI, "ok");
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:padel");
        assertThat(say(ANDREI, "stop").body()).contains("Ca să anulezi o rezervare făcută deja");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);

        upToConfirmation(TOM, "Book demo");
        assertThat(say(TOM, "cancel").body()).isEqualTo("OK, nothing was booked. What would you like to do?");
    }

    @Test
    void onlyANameIsTakenAsAName() {
        upToConfirmation(ANDREI, "Rezervare demo");
        for (String no : List.of("da", "0722 123 456", "https://example.com", "www.site.ro", "a@b.ro", "7", "ok")) {
            assertThat(say(ANDREI, no).body()).as(no).startsWith("Scrie doar numele, de exemplu");
        }
        assertThat(say(ANDREI, "Ana-Maria Ș. Popescu").body()).contains("Pe numele Ana-Maria Ș. Popescu\n");
        upToConfirmation(TOM, "Book demo");
        assertThat(say(TOM, "+44 7700 900123").body()).startsWith("Write only the name, for example");
    }

    @Test
    void theDayTheLengthAndTheNameCanBeChanged() {
        upToConfirmation(ANDREI, "Rezervare demo");
        Sent confirm = pick(ANDREI, "n:profile");
        assertThat(confirm.titles()).containsExactly("Rezervă", "Altă oră", "Schimbă altceva");
        Sent changes = pick(ANDREI, "more");
        assertThat(changes.titles())
                .containsExactly(
                        "Altă oră", "Altă zi", "Altă durată", "Alt sport", "Alt nume", "Altă bază", "Nu mai rezerv");

        // The name, remembered for next time too.
        assertThat(tapOld(ANDREI, changes.tap("e:name")).body()).startsWith("Pe ce nume fac rezervarea?");
        assertThat(say(ANDREI, "Maria").body()).contains("Vineri 18 decembrie, 19:00-20:00\nPe numele Maria\n");
        assertThat(chats.chats.get(ANDREI).name).isEqualTo("Maria");

        // The day: the length stays, so the times come next.
        assertThat(tapOld(ANDREI, changes.tap("e:day")).body()).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");
        Sent saturday = pick(ANDREI, "d:2026-12-19");
        assertThat(saturday.body()).isEqualTo("Ore libere sâmbătă 19 decembrie.");
        assertThat(saturday.titles()).first().isEqualTo("08:00-09:00");

        // The length: the day stays.
        assertThat(tapOld(ANDREI, changes.tap("e:length")).body()).isEqualTo("Cât timp?");
        assertThat(pick(ANDREI, "l:90").body()).isEqualTo("Ore libere vineri 18 decembrie.");

        assertThat(tapOld(ANDREI, changes.tap("e:sport")).body()).isEqualTo("Baza demo Courtal. Ce vrei să joci?");
        assertThat(tapOld(ANDREI, changes.tap("e:venue")).body()).startsWith("La ce bază");
        assertThat(tapOld(ANDREI, changes.tap("e:stop")).body()).startsWith("Bine, am renunțat.");
        // The old confirmation books nothing now.
        tapOld(ANDREI, confirm.tap("ok"));
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
    }

    @Test
    void goingBackAndChangingWorkInWordsToo() {
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        assertThat(say(ANDREI, "înapoi").body()).isEqualTo("Ore libere vineri 18 decembrie.");
        assertThat(say(ANDREI, "înapoi").body()).isEqualTo("Cât timp?");
        assertThat(say(ANDREI, "înapoi").body()).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");
        assertThat(say(ANDREI, "înapoi").body()).isEqualTo("Baza demo Courtal. Ce vrei să joci?");

        upToConfirmation(TOM, "Book demo");
        say(TOM, "Tom");
        assertThat(say(TOM, "another day").body()).isEqualTo("Tennis at Baza demo Courtal. Which day?");
        assertThat(say(TOM, "tomorrow").body()).isEqualTo("Free times on Thursday 17 December.");
        assertThat(say(TOM, "change the length").body()).isEqualTo("How long?");
    }

    @Test
    void simpleAnswersCanBeTyped() {
        say(ANDREI, "Rezervare demo");
        say(ANDREI, "Tenis");
        assertThat(say(ANDREI, "vineri").body()).isEqualTo("Cât timp?");
        assertThat(say(ANDREI, "60 de minute").body()).isEqualTo("Ore libere vineri 18 decembrie.");
        // Not a start time: says so and shows the list again.
        assertThat(say(ANDREI, "la 23:10").body()).isEqualTo("Ore libere vineri 18 decembrie.");
        assertThat(sender.sent.get(sender.sent.size() - 2).body())
                .isEqualTo("Acolo nu poți începe la 23:10. Acestea sunt orele libere.");
        assertThat(say(ANDREI, "la 19").body()).startsWith("Pe ce nume fac rezervarea?");
        assertThat(say(ANDREI, "Andrei").body()).contains("Vineri 18 decembrie, 19:00-20:00");
        assertThat(say(ANDREI, "da").body()).startsWith("Gata, ai rezervat: Teren 1, vineri 18 decembrie");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    /** COURTAL-372. */
    @Test
    void theBotsOwnLabelsAreUnderstoodWhenTyped() {
        say(ANDREI, "Rezervare demo");
        say(ANDREI, "Tenis");
        assertThat(say(ANDREI, "Zilele următoare").choices()).startsWith("d:2026-12-25");
        assertThat(say(ANDREI, "Dum 20 dec").body()).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");
        assertThat(sender.sent.get(sender.sent.size() - 2).body())
                .isEqualTo("Duminică 20 decembrie e închis la Baza demo Courtal. Alege altă zi.");
        assertThat(say(ANDREI, "Mie 30 dec").body()).isEqualTo("Cât timp?");
        say(ANDREI, "60 min");
        assertThat(say(ANDREI, "Mai târziu").titles()).startsWith("12:00-13:00");
        assertThat(say(ANDREI, "11:00-12:00").body()).startsWith("Pe ce nume fac rezervarea?");
        // A day is no name.
        assertThat(say(ANDREI, "mâine").body()).startsWith("Scrie doar numele");
        say(ANDREI, "Andrei");
        assertThat(say(ANDREI, "Schimbă altceva").body()).isEqualTo("Ce vrei să schimbi?");
        say(ANDREI, "Altă oră");
        assertThat(say(ANDREI, "18:00-20:00").body()).contains("Miercuri 30 decembrie, 18:00-20:00");
        say(ANDREI, "da");
        booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        assertThat(say(ANDREI, "Anulează una").body()).isEqualTo("Ce rezervare vrei să anulezi?");
    }

    /** COURTAL-372. */
    @Test
    void theListStartsNearAHourThatIsTaken() {
        for (String who : List.of(ANDREI, TOM)) {
            upToConfirmation(who, "Rezervare demo");
            pick(who, "n:profile");
            pick(who, "ok");
        }
        String third = "40700000003";
        say(third, "Rezervare demo");
        say(third, "Tenis");
        say(third, "vineri");
        say(third, "60");
        Sent near = say(third, "19:00");
        assertThat(sender.sent.get(sender.sent.size() - 2).body())
                .isEqualTo("Ora 19:00 e ocupată. Acestea sunt libere.");
        assertThat(near.titles()).startsWith("Mai devreme", "17:30-18:30", "18:00-19:00", "20:00-21:00");

        Sent midday = say(third, "12:15");
        assertThat(midday.titles())
                .hasSize(10)
                .startsWith("Mai devreme", "11:30-12:30", "12:00-13:00", "12:30-13:30")
                .endsWith("14:30-15:30", "Mai târziu", "Altă zi");
        assertThat(say(third, "mai târziu").titles()).startsWith("Mai devreme", "15:00-16:00");
        assertThat(say(third, "mai devreme").titles()).startsWith("Mai devreme", "11:00-12:00");
        assertThat(say(third, "mai devreme").titles()).startsWith("08:00-09:00");
    }

    /** COURTAL-372. */
    @Test
    void pricesAndThePhoneNumberAreAnswered() {
        say(ANDREI, "Rezervare demo");
        assertThat(answerTo("cât costă?"))
                .isEqualTo("O oră la Baza demo Courtal, miercuri 16 decembrie:\n"
                        + "Teren 1, Teren 2, Teren 3: 08:00-18:00 100 de lei, "
                        + "18:00-22:00 140 de lei (120 de lei cu abonament)");
        assertThat(answerTo("telefon")).isEqualTo("Sună la Baza demo Courtal: 0264 000 000.");
    }

    /** COURTAL-369. */
    @Test
    void aTypedYesBooksOnlyRightAfterTheSummaryAndAtItsPrice() {
        upToConfirmation(ANDREI, "Rezervare demo");
        Sent summary = pick(ANDREI, "n:profile");
        say(ANDREI, "rezervările mele");
        assertThat(say(ANDREI, "ok").body()).as("shown again").isEqualTo(summary.body());
        say(ANDREI, "salut");
        say(ANDREI, "rezervările mele");
        assertThat(say(ANDREI, "da").body()).isEqualTo(summary.body());
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();

        calendar.perHour = 120;
        assertThat(say(ANDREI, "da").body()).contains("120 de lei");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
        assertThat(say(ANDREI, "da").body())
                .startsWith("Gata, ai rezervat: Teren 1,")
                .contains("120 de lei");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    @Test
    void anotherCourtThanTheOneInTheSummaryIsSaid() {
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        upToConfirmation(TOM, "Book demo");
        say(TOM, "Tom");
        say(TOM, "yes");
        assertThat(say(ANDREI, "da").body())
                .startsWith("Teren 1 s-a ocupat între timp, așa că ai primit alt teren.\nGata, ai rezervat: Teren 2,");
    }

    @Test
    void theLanguageCanChangeInTheMiddleOfABooking() {
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        assertThat(say(ANDREI, "english").body())
                .startsWith("Tennis at Baza demo Courtal, Teren 1\nFriday 18 December");
        assertThat(say(ANDREI, "yes").body()).startsWith("Booked: Teren 1, Friday 18 December");
    }

    @Test
    void yesOrNoAnswersOnlyTheQuestionAboutCancelling() {
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        pick(ANDREI, "ok");
        UUID booking = calendar.upcoming("+" + ANDREI).getFirst().id();
        pick(ANDREI, "c:" + booking);
        assertThat(say(ANDREI, "nu").body()).isEqualTo("Bine, rezervarea rămâne.");

        // The question is left behind: a "da" later is not its answer.
        pick(ANDREI, "c:" + booking);
        say(ANDREI, "meniu");
        say(ANDREI, "da");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
        pick(ANDREI, "c:" + booking);
        pick(ANDREI, "menu:new");
        say(ANDREI, "da");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);

        pick(ANDREI, "c:" + booking);
        assertThat(say(ANDREI, "da").body()).startsWith("Am anulat:");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
    }

    @Test
    void whatItDoesNotUnderstandIsSaidWithTheOptions() {
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:tennis");
        int before = sender.sent.size();
        assertThat(say(ANDREI, "bla bla").body()).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");
        assertThat(sender.sent.get(before).body())
                .isEqualTo("Nu am înțeles. Alege una dintre variantele de mai jos sau scrie „anulare” ca să renunți.");
        assertThat(say(ANDREI, "salut").body()).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");

        // An unknown venue does not lose the booking in progress.
        before = sender.sent.size();
        assertThat(say(ANDREI, "rezervare Arena").body()).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");
        assertThat(sender.sent.get(before).body())
                .isEqualTo("Nu am găsit nicio bază cu numele „Arena”. Suntem în continuare la Baza demo Courtal.");

        say(TOM, "Book demo");
        before = sender.sent.size();
        say(TOM, "bla bla");
        assertThat(sender.sent.get(before).body())
                .isEqualTo("I didn't get that. Choose one of the options below, or write cancel to stop.");
    }

    private String oneBefore() {
        return sender.sent.get(sender.sent.size() - 2).body();
    }

    /** COURTAL-387. */
    @Test
    void theButtonsOfAQuestionWorkWhenTyped() {
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        pick(ANDREI, "ok");
        UUID other = booked(ANDREI, Instant.parse("2026-12-19T17:00:00Z"));
        say(ANDREI, "Anulează");
        // The row of the list, then the button under the question.
        assertThat(say(ANDREI, "Vin 18 dec 19:00").body()).startsWith("Anulez rezervarea: Teren 1");
        assertThat(say(ANDREI, "Anulează").body()).startsWith("Am anulat: Teren 1");
        assertThat(calendar.upcoming("+" + ANDREI))
                .singleElement()
                .satisfies(b -> assertThat(b.id()).isEqualTo(other));
        // Under the message about a booking the venue cancelled.
        assertThat(say(ANDREI, "Alege altă oră").body()).endsWith("Ce vrei să joci?");
    }

    /** COURTAL-387. */
    @Test
    void cancelIsNoYesOnceSomethingElseWasAsked() {
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        pick(ANDREI, "ok");
        say(ANDREI, "Anulează");
        say(ANDREI, "program");
        assertThat(say(ANDREI, "Anulează").body()).startsWith("Anulez rezervarea: Teren 1");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    /** COURTAL-387. */
    @Test
    void usualHoursLengthsAndDatesAreUnderstood() {
        say(ANDREI, "Rezervare demo");
        say(ANDREI, "Tenis");
        assertThat(say(ANDREI, "18.12.2025").body()).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");
        assertThat(oneBefore()).isEqualTo("Ziua aceea a trecut. Alege altă zi.");
        assertThat(say(ANDREI, "vineri 18.12.2026").body()).isEqualTo("Cât timp?");
        assertThat(say(ANDREI, "3 ore").body()).isEqualTo("Cât timp?");
        assertThat(oneBefore()).isEqualTo("Acolo poți rezerva 60, 90 sau 120 de minute.");
        assertThat(say(ANDREI, "o oră și jumătate").body()).isEqualTo("Ore libere vineri 18 decembrie.");
        // The venue opens at 8, so six is six in the evening.
        assertThat(say(ANDREI, "la 6").body()).startsWith("Pe ce nume fac rezervarea?");
        assertThat(say(ANDREI, "Andrei").body()).contains("Vineri 18 decembrie, 18:00-19:30");
        say(ANDREI, "altă oră");
        Sent which = say(ANDREI, "8");
        assertThat(which.body()).isEqualTo("Dimineața sau seara?");
        assertThat(which.titles()).containsExactly("08:00", "20:00");
        assertThat(pick(ANDREI, at("2026-12-18T20:00")).body()).contains("20:00-21:30");
        say(ANDREI, "altă oră");
        assertThat(say(ANDREI, "9 dimineața").body()).contains("09:00-10:30");
        say(ANDREI, "altă oră");
        assertThat(say(ANDREI, "18-21").body()).contains("18:00-19:30");
        assertThat(oneBefore()).isEqualTo("Acolo poți rezerva 60, 90 sau 120 de minute.");
    }

    /** COURTAL-387. */
    @Test
    void aDayWhereOnlyTheLengthDoesNotFitOffersAShorterOne() {
        // Football has one court: taken from 8 to 21, so 60 minutes fit at the end of the day.
        for (int hour = 8; hour < 20; hour += 2) {
            book(hour, 120);
        }
        book(20, 60);
        say(ANDREI, "Rezervare demo");
        say(ANDREI, "fotbal");
        say(ANDREI, "vineri");
        Sent full = say(ANDREI, "120");
        assertThat(full.body())
                .isEqualTo("Vineri 18 decembrie nu sunt 120 de minute libere la rând. Alege o durată mai scurtă sau "
                        + "altă zi.");
        assertThat(full.titles()).containsExactly("60 min", "Altă zi");
        assertThat(pick(ANDREI, "l:60").titles()).startsWith("21:00-22:00");
    }

    /** COURTAL-388. */
    @Test
    void theHoursSayWhichLaterDaysAreClosed() {
        // Not among the next seven days once the tests' closed Sunday is further away.
        calendar.closed = LocalDate.of(2026, 12, 26);
        say(ANDREI, "Rezervare demo");
        assertThat(answerTo("program"))
                .startsWith("În fiecare zi: 08:00-22:00.\nÎnchis: sâmbătă 26 decembrie.\nPentru altceva: ");
    }

    /** COURTAL-388. */
    @Test
    void aWeekdayThatDoesNotMatchTheDateIsSaid() {
        say(ANDREI, "Rezervare demo");
        say(ANDREI, "tenis");
        assertThat(say(ANDREI, "miercuri 18 decembrie").body()).isEqualTo("Cât timp?");
        assertThat(oneBefore()).isEqualTo("Am înțeles vineri 18 decembrie.");
        say(ANDREI, "altă zi");
        int before = sender.sent.size();
        say(ANDREI, "vineri 18 decembrie");
        assertThat(sender.sent).hasSize(before + 1);
    }

    /** COURTAL-388. */
    @Test
    void lastNamesThatAreAlsoOtherWordsAreNames() {
        for (String name : List.of("Vlad Dus", "Ana Duș", "Min Park", "Andrew Price", "Ion Deschis")) {
            chats.chats.clear();
            upToConfirmation(ANDREI, "Rezervare demo");
            assertThat(say(ANDREI, name).body()).as(name).contains("\nPe numele " + name + "\n");
        }
        for (String question : List.of("Aveți duș?", "E deschis", "deschis mâine", "duș", "preț teren", "program")) {
            chats.chats.clear();
            upToConfirmation(ANDREI, "Rezervare demo");
            say(ANDREI, question);
            assertThat(sender.last().body()).as(question).startsWith("Pe ce nume fac rezervarea?");
        }
    }

    /** COURTAL-388. */
    @Test
    void aSportTheVenueDoesNotHaveIsSaid() {
        calendar.withSecond = true;
        say(ANDREI, "Rezervare vecina");
        assertThat(say(ANDREI, "vreau fotbal").body()).isEqualTo("Padel la Baza Vecină. În ce zi?");
        assertThat(oneBefore()).isEqualTo("Baza Vecină nu are teren de fotbal.");

        // One it has changes the sport, also after the day.
        say(ANDREI, "Rezervare demo");
        say(ANDREI, "tenis");
        say(ANDREI, "vineri");
        assertThat(say(ANDREI, "padel").body()).isEqualTo("Padel la Baza demo Courtal. În ce zi?");
    }

    /** COURTAL-388. */
    @Test
    void bookInTheMiddleOfABookingKeepsTheDayAndTheLength() {
        say(ANDREI, "Rezervare demo");
        say(ANDREI, "tenis");
        say(ANDREI, "vineri");
        say(ANDREI, "60");
        assertThat(say(ANDREI, "rezervă").body()).isEqualTo("Ore libere vineri 18 decembrie.");
        assertThat(say(ANDREI, "rezervare nouă").body()).endsWith("Ce vrei să joci?");
    }

    private UUID booked(String from, Instant start) {
        return calendar.book(
                        DemoCalendar.VENUE_ID,
                        new VenueCalendar.NewBooking("tennis", start, 60, "Andrei", "+" + from),
                        UUID.randomUUID())
                .booking()
                .id();
    }

    /** COURTAL-426: "17:00" is no 17th of the month. */
    @Test
    void anHourWrittenWhereADayIsAskedForIsAnHour() {
        UUID id = booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        say(ANDREI, "muta rezervarea");
        assertThat(say(ANDREI, "17:00").body()).contains("pe vineri 18 decembrie, 17:00-18:00, ");
        say(ANDREI, "nu");
        say(ANDREI, "muta rezervarea");
        assertThat(say(ANDREI, "ora 10").body()).contains("pe vineri 18 decembrie, 10:00-11:00, ");
        say(ANDREI, "da");
        assertThat(calendar.upcoming("+" + ANDREI))
                .singleElement()
                .satisfies(b -> assertThat(b.startsAt()).isEqualTo(Instant.parse("2026-12-18T08:00:00Z")));
        assertThat(id).isNotNull();

        say(TOM, "Book demo");
        pick(TOM, "s:tennis");
        assertThat(say(TOM, "17:00").choices()).as("the days again").contains("d:2026-12-18");
        pick(TOM, "d:2026-12-18");
        assertThat(pick(TOM, "l:60").body()).as("the hour was kept").doesNotContain("What time");
        assertThat(say(TOM, "Tom").body()).contains("Friday 18 December, 17:00-18:00");
    }

    @Test
    void aQuestionIsNoName() {
        upToConfirmation(ANDREI, "Rezervare demo");
        assertThat(say(ANDREI, "ce suprafata e?").body()).doesNotContain("Pe numele ce");
        assertThat(say(ANDREI, "Andrei").body()).contains("Pe numele Andrei\n");
    }

    @Test
    void theLanguageCanChangeWhileMovingOrCancelling() {
        UUID id = booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        say(ANDREI, "muta rezervarea");
        assertThat(say(ANDREI, "english").body()).startsWith("Which day").contains("Friday 18 December");
        assertThat(say(ANDREI, "saturday").choices())
                .anySatisfy(choice -> assertThat(choice).startsWith("mt:" + id));
        assertThat(say(ANDREI, "10:00").body()).contains("Saturday 19 December, 10:00-11:00");
        assertThat(say(ANDREI, "romana").body())
                .startsWith("Mut rezervarea ta")
                .contains("pe sâmbătă 19 decembrie, 10:00-11:00");
        say(ANDREI, "nu");
        pick(ANDREI, "c:" + id);
        assertThat(say(ANDREI, "english").body()).contains("Cancel this booking: ");
        say(ANDREI, "yes");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
    }

    /** COURTAL-410. */
    @Test
    void whoHasTheMostBookingsHearsItBeforeChoosing() {
        for (int i = 0; i < 9; i++) {
            booked(ANDREI, Instant.parse("2026-12-18T07:00:00Z").plusSeconds(i * 3600L));
        }
        assertThat(say(ANDREI, "Rezervare demo").choices()).contains("s:tennis");
        booked(ANDREI, Instant.parse("2026-12-19T07:00:00Z"));
        assertThat(say(ANDREI, "Rezervare demo").body()).startsWith("Ai deja 10 rezervări viitoare la ");
    }

    /** COURTAL-389. */
    @Test
    void aBookingMovesWithoutTheModel() {
        UUID id = booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        Sent days = say(ANDREI, "mută rezervarea");
        assertThat(days.body()).isEqualTo("Pe ce zi muți rezervarea: Teren 1, vineri 18 decembrie, 19:00-20:00?");
        assertThat(days.choices())
                .hasSize(10)
                .contains("md:" + id + "/2026-12-19")
                .doesNotContain("md:" + id + "/2026-12-20");
        assertThat(pick(ANDREI, days.choices().getLast()).choices()).contains("md:" + id + "/2026-12-30");
        Sent times = pick(ANDREI, "md:" + id + "/2026-12-19");
        assertThat(times.body()).isEqualTo("La ce oră o muți sâmbătă 19 decembrie?");
        assertThat(times.titles()).hasSize(10).startsWith("08:00-09:00").endsWith("Mai târziu", "Altă zi");
        String nine = "mt:" + id + "/" + Instant.parse("2026-12-19T07:00:00Z").getEpochSecond();
        Sent question = pick(ANDREI, nine);
        assertThat(question.body())
                .isEqualTo("Mut rezervarea ta de la Baza demo Courtal de vineri 18 decembrie, 19:00-20:00 pe "
                        + "sâmbătă 19 decembrie, 09:00-10:00, 100 de lei?");
        assertThat(question.titles()).containsExactly("Mută", "Nu");
        assertThat(calendar.upcoming("+" + ANDREI).getFirst().id())
                .as("not yet")
                .isEqualTo(id);

        assertThat(say(ANDREI, "Mută").body())
                .isEqualTo("Am mutat rezervarea: acum Teren 1, sâmbătă 19 decembrie, 09:00-10:00, la Baza demo "
                        + "Courtal. Înainte era vineri 18 decembrie, 19:00-20:00. Prețul e 100 de lei.");
        assertThat(calendar.upcoming("+" + ANDREI))
                .singleElement()
                .satisfies(b -> assertThat(b.startsAt()).isEqualTo(Instant.parse("2026-12-19T07:00:00Z")));
        // The old question's button does nothing more.
        assertThat(pick(ANDREI, question.choices().getFirst()).body()).startsWith("Întrebarea asta e veche.");
    }

    /** COURTAL-397: what a tap would do, typed. */
    @Test
    void theRowsOfAMoveCanBeTyped() {
        UUID id = booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        say(ANDREI, "mută");
        assertThat(say(ANDREI, "Zilele următoare").choices()).contains("md:" + id + "/2026-12-30");
        assertThat(say(ANDREI, "Lun 28 dec").body()).isEqualTo("La ce oră o muți luni 28 decembrie?");
        assertThat(say(ANDREI, "Mai târziu").titles()).startsWith("12:00-13:00");
        assertThat(say(ANDREI, "Altă zi").body()).startsWith("Pe ce zi muți rezervarea: Teren 1, vineri 18 decembrie");
        assertThat(say(ANDREI, "mâine").body()).isEqualTo("La ce oră o muți joi 17 decembrie?");
        assertThat(say(ANDREI, "sâmbătă").body()).isEqualTo("La ce oră o muți sâmbătă 19 decembrie?");
        assertThat(say(ANDREI, "10:00-11:00").body()).contains("pe sâmbătă 19 decembrie, 10:00-11:00, ");
        assertThat(say(ANDREI, "da").body()).startsWith("Am mutat rezervarea: ");
        assertThat(calendar.upcoming("+" + ANDREI))
                .as("one booking, moved, and no second one")
                .singleElement()
                .satisfies(b -> assertThat(b.startsAt()).isEqualTo(Instant.parse("2026-12-19T08:00:00Z")));
    }

    @Test
    void aMoveIsNotLostToAnAnswerItCannotUse() {
        booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        say(ANDREI, "mută");
        assertThat(say(ANDREI, "Another day").body()).startsWith("Pe ce zi muți rezervarea: ");
        assertThat(say(ANDREI, "albastru").body()).startsWith("Nu am înțeles. Pe ce zi muți rezervarea: ");
        assertThat(say(ANDREI, "duminică").body())
                .startsWith("Nu poate fi mutată pe duminică 20 decembrie. Pe ce zi muți rezervarea: ");
        assertThat(say(ANDREI, "sâmbătă la 9").body()).isEqualTo("Dimineața sau seara?");
        assertThat(say(ANDREI, "seara").body()).contains("pe sâmbătă 19 decembrie, 21:00-22:00, ");
        say(ANDREI, "nu");
        assertThat(calendar.upcoming("+" + ANDREI))
                .singleElement()
                .satisfies(b -> assertThat(b.startsAt()).isEqualTo(Instant.parse("2026-12-18T17:00:00Z")));

        booked(ANDREI, Instant.parse("2026-12-19T08:00:00Z"));
        say(ANDREI, "mută");
        say(ANDREI, "Vin 18 dec 19:00");
        assertThat(say(ANDREI, "sâmbătă la 23").body())
                .isEqualTo("Ora 23:00 nu e liberă. La ce oră o muți sâmbătă 19 decembrie?");
        assertThat(say(ANDREI, "nu").choices()).isEmpty();
        assertThat(say(ANDREI, "mâine").body()).as("the move is over").doesNotStartWith("La ce oră o muți");
    }

    @Test
    void morningOrEveningCanBeWrittenAsAWord() {
        for (var answer : java.util.Map.of("seara", "21:00-22:00", "Dimineața", "09:00-10:00")
                .entrySet()) {
            say(ANDREI, "rezervare demo");
            pick(ANDREI, "s:tennis");
            pick(ANDREI, "d:2026-12-18");
            pick(ANDREI, "l:60");
            assertThat(say(ANDREI, "la 9").body()).isEqualTo("Dimineața sau seara?");
            Sent next = say(ANDREI, answer.getKey());
            if (!next.body().contains(answer.getValue())) {
                next = say(ANDREI, "Andrei Pop");
            }
            assertThat(next.body()).contains(answer.getValue());
        }
    }

    @Test
    void anHourWrittenWithTheDayIsKeptUntilTheLengthIsKnown() {
        for (String said : List.of("maine la 7 seara", "tomorrow at 7pm", "19:00 mâine")) {
            say(ANDREI, "rezervare demo");
            pick(ANDREI, "s:tennis");
            assertThat(say(ANDREI, said).choices()).as(said).contains("l:60");
            Sent next = pick(ANDREI, "l:60");
            if (!next.body().contains("19:00-20:00")) {
                next = say(ANDREI, "Andrei Pop");
            }
            assertThat(next.body()).as(said).contains("joi 17 decembrie").contains("19:00-20:00");
        }
    }

    /** COURTAL-389. */
    @Test
    void aMoveThatCannotBeDoneSaysWhy() {
        // Today at 12:00: less than the four hours the venue asks for.
        booked(ANDREI, Instant.parse("2026-12-16T10:00:00Z"));
        assertThat(say(ANDREI, "mută").body())
                .isEqualTo("E prea târziu să muți rezervarea asta aici. Sună la Baza demo Courtal: 0264 000 000.");
        assertThat(say(TOM, "reschedule").body()).isEqualTo("You have no upcoming bookings.");

        // With two, the list is asked; its rows can be typed and mean moving, not cancelling.
        booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        assertThat(say(ANDREI, "mută").body()).isEqualTo("Ce rezervare vrei să muți?");
        assertThat(say(ANDREI, "Vin 18 dec 19:00").body()).startsWith("Pe ce zi muți rezervarea: ");

        // Taken between the question and the yes: nothing moves, and the other times are shown.
        UUID id = calendar.upcoming("+" + ANDREI).getLast().id();
        pick(ANDREI, "md:" + id + "/2026-12-19");
        pick(ANDREI, "mt:" + id + "/" + Instant.parse("2026-12-19T07:00:00Z").getEpochSecond());
        booked(TOM, Instant.parse("2026-12-19T07:00:00Z"));
        booked(TOM, Instant.parse("2026-12-19T07:00:00Z"));
        assertThat(say(ANDREI, "da").titles()).startsWith("08:00-09:00", "10:00-11:00");
        assertThat(oneBefore()).isEqualTo("Cineva tocmai a luat ora asta. Alege alta.");
        assertThat(calendar.upcoming("+" + ANDREI).getLast().startsAt())
                .isEqualTo(Instant.parse("2026-12-18T17:00:00Z"));
    }

    /** COURTAL-389. */
    @Test
    void manyBookingsAreShownInFull() {
        for (int day = 17; day < 30; day++) {
            if (day != 20) {
                booked(ANDREI, Instant.parse("2026-12-" + day + "T07:00:00Z"));
                booked(ANDREI, Instant.parse("2026-12-" + day + "T17:00:00Z"));
            }
        }
        // The pretend calendar gives twenty.
        Sent first = say(ANDREI, "rezervările mele");
        assertThat(first.body().length()).isLessThanOrEqualTo(1024);
        assertThat(first.body()).endsWith(" lei");
        assertThat(first.titles()).containsExactly("Mai multe", "Mută una", "Anulează una");
        StringBuilder all = new StringBuilder(first.body());
        while (sender.last().titles().contains("Mai multe")) {
            all.append(say(ANDREI, "mai multe").body());
        }
        assertThat(sender.last().titles()).startsWith("Rezervare nouă");
        assertThat(all.toString().split("Teren 1", -1)).as("every booking once").hasSize(21);

        assertThat(say(ANDREI, "anulează una").choices()).hasSize(10);
        assertThat(say(ANDREI, "următoarele").choices()).hasSize(10).endsWith("menu:cancel-more:2");
        assertThat(pick(ANDREI, "menu:cancel-more:2").choices()).hasSize(2);
    }

    /** COURTAL-389. */
    @Test
    void onlyTheCourtsOfOneSportAreClosed() {
        calendar.noTennis = LocalDate.of(2026, 12, 18);
        say(ANDREI, "Rezervare demo");
        say(ANDREI, "tenis");
        say(ANDREI, "vineri");
        assertThat(oneBefore())
                .isEqualTo("Vineri 18 decembrie nu e deschis niciun teren de tenis la Baza demo Courtal. Alege altă "
                        + "zi sau scrie alt sport.");
        say(ANDREI, "duminică");
        assertThat(oneBefore()).isEqualTo("Duminică 20 decembrie e închis la Baza demo Courtal. Alege altă zi.");
    }

    /** COURTAL-389. */
    @Test
    void aMemberHearsWhyThePriceIsFull() {
        calendar.membershipStarts = LocalDate.of(2027, 1, 1);
        assertThat(upToConfirmation(ANDREI, "Rezervare demo").body()).startsWith("Pe ce nume");
        assertThat(pick(ANDREI, "n:profile").body())
                .contains("\nAbonamentul tău începe pe 1 ianuarie, așa că vezi prețul întreg.\n");
        calendar.membershipStarts = null;
        calendar.membershipEnds = LocalDate.of(2026, 12, 1);
        assertThat(say(ANDREI, "altă oră").body())
                .endsWith(" Abonamentul tău s-a terminat pe 1 decembrie, așa că vezi prețul întreg.");
        calendar.membershipEnds = LocalDate.of(2026, 12, 17);
        assertThat(say(ANDREI, "altă oră").body())
                .endsWith(" Abonamentul tău e valabil până pe 17 decembrie, așa că vezi prețul întreg.");
    }

    /** COURTAL-388. */
    @Test
    void theFirstMessageSaysWhichLanguage() {
        for (String first : List.of("Hello", "Hi", "Good evening")) {
            chats.chats.clear();
            assertThat(say(ANDREI, first).body()).as(first).startsWith("Hello. Here you can book a court");
        }
        chats.chats.clear();
        assertThat(say(TOM, "Bună ziua").body()).startsWith("Salut. Aici poți rezerva un teren");
        // Only the first one: "book" later on changes nothing.
        say(TOM, "Rezervare demo");
        assertThat(say(TOM, "hello").body()).startsWith("Salut.");
    }

    private void book(int hour, int minutes) {
        Instant start =
                LocalDate.of(2026, 12, 18).atTime(hour, 0).atZone(Texts.ZONE).toInstant();
        assertThat(calendar.book(
                                DemoCalendar.VENUE_ID,
                                new VenueCalendar.NewBooking("football", start, minutes, "Alt", "+40700000009"),
                                UUID.randomUUID())
                        .refusal())
                .isNull();
    }

    /** COURTAL-387. */
    @Test
    void anotherVenuesNameChangesToIt() {
        calendar.withSecond = true;
        say(ANDREI, "Rezervare demo");
        assertThat(say(ANDREI, "Baza Vecină").body()).isEqualTo("Padel la Baza Vecină. În ce zi?");
        assertThat(say(ANDREI, "la baza demo").body()).isEqualTo("Baza demo Courtal. Ce vrei să joci?");
        assertThat(say(ANDREI, "înapoi").body()).startsWith("La ce bază vrei să rezervi?");
        say(ANDREI, "vecina");
        say(ANDREI, "anulare");
        assertThat(pick(ANDREI, "menu:new").body())
                .isEqualTo("Pentru altă bază, scrie-i numele. Padel la Baza Vecină. În ce zi?");
    }

    /** COURTAL-387. */
    @Test
    void aVoiceMessageWithoutTheModelIsAnsweredWithWhatWorks() {
        say(ANDREI, "Rezervare demo");
        int before = sender.sent.size();
        bot.handle(new IncomingMessage("wamid.voice", ANDREI, "Andrei", "", null, "a1"));
        assertThat(sender.sent.get(before).body())
                .isEqualTo("Nu pot asculta mesaje vocale aici. Scrie-mi sau folosește butoanele.");
        assertThat(sender.last().body()).endsWith("Ce vrei să joci?");
    }

    /** COURTAL-398. */
    @Test
    void anOkAfterTheBookingNeedsNothingMore() {
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        assertThat(say(ANDREI, "da").body()).startsWith("Gata, ai rezervat");
        for (String said : List.of("ok", "bine", "Perfect", "super!")) {
            assertThat(say(ANDREI, said).body()).isEqualTo("Bine. Scrie „meniu” când mai ai nevoie de ceva.");
        }
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    /** COURTAL-398. */
    @Test
    void theSummaryTakesAnotherHourDayLengthOrName() {
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        assertThat(say(ANDREI, "20:00").body()).contains("Vineri 18 decembrie, 20:00-21:00");
        assertThat(say(ANDREI, "Rareș Pop").body()).contains("20:00-21:00").contains("Pe numele Rareș Pop\n");
        assertThat(say(ANDREI, "pe numele Ioana").body()).contains("Pe numele Ioana\n");
        assertThat(say(ANDREI, "90 de minute").body()).contains("Vineri 18 decembrie, 20:00-21:30");
        assertThat(say(ANDREI, "sâmbătă").body()).contains("Sâmbătă 19 decembrie, 20:00-21:30");
        int before = sender.sent.size();
        assertThat(say(ANDREI, "Ce Bine").body()).as("no name").contains("Pe numele Ioana\n");
        assertThat(sender.sent.get(before).body()).startsWith("Nu am înțeles.");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
        assertThat(say(ANDREI, "da").body())
                .startsWith("Gata, ai rezervat: ")
                .contains("sâmbătă 19 decembrie, 20:00-21:30")
                .contains("pe numele Ioana.");
    }

    /** COURTAL-398. */
    @Test
    void aDayThatPassedAndADayOfNextWeekAreUnderstood() {
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:tennis");
        int before = sender.sent.size();
        say(ANDREI, "15.12");
        assertThat(sender.sent.get(before).body()).isEqualTo("Ziua aceea a trecut. Alege altă zi.");
        before = sender.sent.size();
        say(ANDREI, "lunea viitoare");
        assertThat(sender.sent.get(before).body()).isEqualTo("Am înțeles luni 21 decembrie.");
        assertThat(sender.last().body()).isEqualTo("Cât timp?");
    }

    /** COURTAL-398. */
    @Test
    void thePriceIsForTheDayInTheQuestion() {
        say(ANDREI, "Rezervare demo");
        assertThat(answerTo("cât costă pe 24 decembrie?"))
                .startsWith("O oră la Baza demo Courtal, joi 24 decembrie:\n");
        assertThat(answerTo("cât costă duminică?"))
                .startsWith("Duminică 20 decembrie e închis. O oră la Baza demo Courtal, luni 21 decembrie:\n");
        assertThat(answerTo("cum ajung acolo?")).startsWith("Baza demo Courtal: Strada Exemplu 1, Cluj-Napoca.");
    }

    /** COURTAL-398. */
    @Test
    void aNameIsKeptOnOneLine() {
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:tennis");
        say(ANDREI, "18 decembrie");
        say(ANDREI, "60");
        say(ANDREI, "19:00");
        assertThat(say(ANDREI, "Rareș\nPop").body()).contains("Pe numele Rareș Pop\n");
    }

    /** COURTAL-398. */
    @Test
    void aMoveSaysWhenItIsTheLastChangeAndWhenThePriceChanged() {
        booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        say(ANDREI, "mută");
        say(ANDREI, "azi");
        assertThat(say(ANDREI, "11:00").body())
                .endsWith("100 de lei? E atât de aproape de începere, că apoi nu o mai poți muta sau anula aici.");
        say(ANDREI, "nu");

        say(ANDREI, "mută");
        say(ANDREI, "sâmbătă");
        assertThat(say(ANDREI, "11:00").body()).endsWith("100 de lei?");
        calendar.perHour = 120;
        assertThat(say(ANDREI, "da").body())
                .startsWith("Prețul s-a schimbat între timp, așa că nu am mutat nimic. Mut rezervarea ta")
                .endsWith("120 de lei în loc de 100 de lei?");
        assertThat(say(ANDREI, "da").body()).startsWith("Am mutat rezervarea");
    }

    /** The venue moves the booking, and its message reaches the player. */
    private void venueMoves(UUID id, String to) {
        calendar.venueMoves(id, Instant.parse(to));
    }

    private void venueWrote() {
        chats.chats.get(ANDREI).interrupted = true;
    }

    /** COURTAL-404: a yes is for the booking as it was in the question. */
    @Test
    void aYesDoesNotCancelABookingThatMovedMeanwhile() {
        UUID id = booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        for (String yes : java.util.List.of("da", "anulează", "da, anulează", "tap")) {
            say(ANDREI, "anulează o rezervare");
            Sent asked = pick(ANDREI, "c:" + id);
            assertThat(asked.body()).startsWith("Anulez rezervarea: Teren 1, ");
            boolean friday = asked.body().contains("vineri 18");
            // In the same moment, so the venue's message is not there yet.
            venueMoves(id, friday ? "2026-12-19T07:00:00Z" : "2026-12-18T17:00:00Z");
            Sent again = yes.equals("tap") ? pick(ANDREI, "cy:" + id) : say(ANDREI, yes);
            assertThat(again.body())
                    .as(yes)
                    .startsWith("Rezervarea a fost mutată între timp, așa că nu am anulat nimic. Anulez rezervarea: ")
                    .contains(friday ? "sâmbătă 19" : "vineri 18");
            assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
            say(ANDREI, "nu");
        }
        say(ANDREI, "anulează o rezervare");
        pick(ANDREI, "c:" + id);
        assertThat(say(ANDREI, "da, anulează").body()).startsWith("Am anulat: ");
    }

    @Test
    void afterTheVenuesMessageTheOldQuestionIsAskedAgain() {
        UUID id = booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        say(ANDREI, "mută");
        say(ANDREI, "sâmbătă");
        assertThat(say(ANDREI, "11:00").body()).contains("de vineri 18 decembrie, 19:00-20:00 pe sâmbătă 19");
        venueMoves(id, "2026-12-18T16:00:00Z");
        venueWrote();
        assertThat(say(ANDREI, "da").body())
                .as("from its new hour")
                .contains("de vineri 18 decembrie, 18:00-19:00 pe sâmbătă 19 decembrie, 11:00-12:00");
        venueWrote();
        assertThat(say(ANDREI, "Mută").body()).startsWith("Pe ce zi muți rezervarea: Teren 1, vineri 18 decembrie, 18");
        assertThat(calendar.upcoming("+" + ANDREI).getFirst().startsAt())
                .isEqualTo(Instant.parse("2026-12-18T16:00:00Z"));

        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        venueWrote();
        assertThat(say(ANDREI, "Rezervă").body()).startsWith("Tenis la Baza demo Courtal");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
        assertThat(say(ANDREI, "da, rezervă").body()).startsWith("Gata, ai rezervat");
    }

    @Test
    void atTheMovesQuestionAnotherDayOrHourGoesOnWithTheMove() {
        booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        say(ANDREI, "mută");
        say(ANDREI, "sâmbătă");
        say(ANDREI, "11:00");
        assertThat(say(ANDREI, "la 14:00").body()).contains("pe sâmbătă 19 decembrie, 14:00-15:00");
        assertThat(say(ANDREI, "altă oră").body()).isEqualTo("La ce oră o muți sâmbătă 19 decembrie?");
        assertThat(say(ANDREI, "da").body()).as("no question to say yes to").doesNotStartWith("Am mutat");
        say(ANDREI, "11:00");
        assertThat(say(ANDREI, "altă zi").body()).startsWith("Pe ce zi muți rezervarea: ");
        assertThat(say(ANDREI, "luni").body()).isEqualTo("La ce oră o muți luni 21 decembrie?");
        say(ANDREI, "2pm");
        assertThat(say(ANDREI, "da, mută").body())
                .startsWith("Am mutat rezervarea: acum Teren 1, luni 21 decembrie, 14");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    @Test
    void lengthsPolitenessAndTheSportAreUnderstood() {
        say(ANDREI, "rezervare demo");
        pick(ANDREI, "s:tennis");
        assertThat(say(ANDREI, "vineri, vă rog").body()).isEqualTo("Cât timp?");
        assertThat(say(ANDREI, "2 hours please").body()).startsWith("Ore libere vineri 18");
        assertThat(say(ANDREI, "17:00 te rog").body()).startsWith("Pe ce nume fac rezervarea?");
        assertThat(pick(ANDREI, "n:profile").body()).startsWith("Tenis la ").contains("17:00-19:00");
        assertThat(say(ANDREI, "1.5 hours").body()).startsWith("Tenis la ").contains("17:00-18:30");
        say(ANDREI, "padel");
        assertThat(chats.chats.get(ANDREI).step).isEqualTo(Chat.Step.DAY);
        assertThat(chats.chats.get(ANDREI).sportId).isEqualTo("padel");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
    }

    @Test
    void noLeavesTheListOfBookingsToCancel() {
        booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        booked(ANDREI, Instant.parse("2026-12-19T17:00:00Z"));
        for (String list : List.of("anulează o rezervare", "mută o rezervare")) {
            say(ANDREI, list);
            assertThat(say(ANDREI, "nu").body()).as(list).isEqualTo("Bine, nu am schimbat nimic.");
        }
    }

    /** Books tennis on Friday 18 December at 19:00, as Andrei. */
    private VenueCalendar.Booking madeBooking() {
        upToConfirmation(ANDREI, "Rezervare demo");
        pick(ANDREI, "n:profile");
        pick(ANDREI, "ok");
        return calendar.upcoming("+" + ANDREI).getFirst();
    }

    /** COURTAL-414. */
    @Test
    void anotherTimeRightAfterBookingMovesTheBooking() {
        madeBooking();
        assertThat(say(ANDREI, "schimbă ora").body()).isEqualTo("La ce oră o muți vineri 18 decembrie?");
        assertThat(say(ANDREI, "miercuri").body()).isEqualTo("La ce oră o muți miercuri 16 decembrie?");
        say(ANDREI, "20:00");
        assertThat(say(ANDREI, "da").body()).startsWith("Am mutat rezervarea: acum Teren 1, miercuri 16 decembrie, 20");
        assertThat(say(ANDREI, "altă zi").body()).startsWith("Pe ce zi muți rezervarea: Teren 1, miercuri 16 dec");
        say(ANDREI, "nu");
        assertThat(say(ANDREI, "altă durată").body()).startsWith("Ai făcut deja rezervarea: Teren 1, miercuri 16");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);

        // A new booking is one again.
        pick(ANDREI, "menu:new");
        pick(ANDREI, "s:tennis");
        pick(ANDREI, "d:2026-12-18");
        pick(ANDREI, "l:60");
        assertThat(say(ANDREI, "altă zi").body()).isEqualTo("Tenis la Baza demo Courtal. În ce zi?");
    }

    /** COURTAL-414. */
    @Test
    void notWantingItRightAfterBookingAsksWhetherToCancel() {
        for (String said : List.of("nu mai vreau", "renunț", "don't book")) {
            madeBooking();
            assertThat(say(ANDREI, said).body()).as(said).startsWith("Anulez rezervarea: Teren 1, vineri 18 decembrie");
            assertThat(say(ANDREI, "nu").body()).isEqualTo("Bine, rezervarea rămâne.");
            assertThat(say(ANDREI, "stop").body()).isEqualTo("Bine, rezervarea rămâne.");
            say(ANDREI, said);
            say(ANDREI, "da");
            assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
            assertThat(say(ANDREI, said).body()).startsWith("Bine. Scrie „meniu”");
        }
    }

    /** COURTAL-414. */
    @Test
    void thanksAtAnOpenQuestionSaysThatNothingIsDoneYet() {
        upToConfirmation(ANDREI, "Rezervare demo");
        Sent summary = pick(ANDREI, "n:profile");
        for (String thanks : List.of("mulțumesc", "Mulțumesc frumos!", "👍", "thanks a lot")) {
            assertThat(say(ANDREI, thanks).body()).as(thanks).isEqualTo(summary.body());
            assertThat(oneBefore()).isEqualTo("Cu plăcere. Încă nu am rezervat nimic.");
        }
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
        pick(ANDREI, "ok");
        for (String thanks : List.of("mulțumesc frumos", "Mulțumim!", "mersi frumos", "👍🏻", "thank you very much")) {
            assertThat(say(ANDREI, thanks).body())
                    .as(thanks)
                    .isEqualTo("Cu plăcere. Scrie „meniu” când mai ai nevoie de ceva.");
        }

        say(ANDREI, "mută");
        say(ANDREI, "sâmbătă");
        say(ANDREI, "11:00");
        assertThat(say(ANDREI, "mulțumesc").body()).startsWith("Cu plăcere. Încă nu am mutat nimic. Mut rezervarea ta");
        assertThat(say(ANDREI, "da").body()).startsWith("Am mutat rezervarea: ");
        say(ANDREI, "anulează");
        assertThat(say(ANDREI, "mersi").body()).isEqualTo("Cu plăcere. Rezervarea rămâne.");
    }

    /** COURTAL-414. */
    @Test
    void aQuestionWhileMovingComesBackToTheMove() {
        madeBooking();
        say(ANDREI, "mută");
        assertThat(say(ANDREI, "cât costă vineri?").body()).startsWith("Pe ce zi muți rezervarea: ");
        assertThat(oneBefore()).startsWith("O oră la Baza demo Courtal, vineri 18 decembrie:");
        say(ANDREI, "sâmbătă");
        assertThat(say(ANDREI, "aveți parcare?").body()).isEqualTo("La ce oră o muți sâmbătă 19 decembrie?");
        say(ANDREI, "18:00");
        assertThat(say(ANDREI, "unde e?").body()).contains("pe sâmbătă 19 decembrie, 18:00-19:00");
        assertThat(oneBefore()).startsWith("Baza demo Courtal: Strada Exemplu 1");
        assertThat(say(ANDREI, "da").body()).startsWith("Am mutat rezervarea: ");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    /** COURTAL-414. */
    @Test
    void aQuestionAfterBookingIsAboutThatBooking() {
        calendar.withSecond = true;
        madeBooking();
        // Another venue is looked at and left.
        chats.chats.get(ANDREI).venueId = DemoCalendar.SECOND.id();
        say(ANDREI, "unde vine asta?");
        assertThat(oneBefore()).startsWith("Baza demo Courtal: Strada Exemplu 1");
        say(ANDREI, "cât costă?");
        assertThat(oneBefore())
                .startsWith("Rezervarea ta, Teren 1, vineri 18 decembrie, 19:00-20:00: 100 de lei. Plătești la bază.\n"
                        + "O oră la Baza demo Courtal, ");
        say(ANDREI, "pot plăti cu cardul?");
        assertThat(oneBefore()).startsWith("Plătești la bază, nu aici.").contains("Baza demo Courtal: 0264 000 000");
        say(ANDREI, "aveți abonamente?");
        assertThat(oneBefore()).startsWith("Abonamentele se fac la bază.");
    }

    /** COURTAL-414: not the day or the hour of the new booking. */
    @Test
    void aTypedBookingIsChosenFromTheListAlsoWhileMakingAnother() {
        UUID first = madeBooking().id();
        booked(ANDREI, Instant.parse("2026-12-19T14:00:00Z"));
        upToConfirmation(ANDREI, "Rezervare demo");
        say(ANDREI, "anulează una");
        assertThat(say(ANDREI, "Vin 18 dec 19:00").body())
                .startsWith("Anulez rezervarea: Teren 1, vineri 18 decembrie");
        assertThat(say(ANDREI, "nu").body()).isEqualTo("Bine, rezervarea rămâne.");
        say(ANDREI, "mută");
        assertThat(say(ANDREI, "la 16").body()).startsWith("Pe ce zi muți rezervarea: Teren 1, sâmbătă 19 decembrie");
        say(ANDREI, "nu");
        say(ANDREI, "mută");
        assertThat(say(ANDREI, "luni").body()).isEqualTo("Ce rezervare vrei să muți?");
        assertThat(oneBefore()).isEqualTo("Nu am înțeles care.");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(2).anyMatch(b -> b.id().equals(first));
    }

    /** COURTAL-414. */
    @Test
    void anotherDayOrHourIsUnderstoodAtTheLengthAndAtTheTimes() {
        say(ANDREI, "Rezervare demo");
        pick(ANDREI, "s:tennis");
        pick(ANDREI, "d:2026-12-18");
        assertThat(say(ANDREI, "joi").body()).isEqualTo("Cât timp?");
        assertThat(say(ANDREI, "la 19:00").body()).isEqualTo("Cât timp?");
        assertThat(oneBefore()).isEqualTo("Bine, la ora aceea.");
        assertThat(say(ANDREI, "60").body()).startsWith("Pe ce nume fac rezervarea?");
        assertThat(say(ANDREI, "pe numele Oana").body()).contains("Joi 17 decembrie, 19:00-20:00\nPe numele Oana\n");

        say(ANDREI, "altă oră");
        assertThat(say(ANDREI, "vineri").body()).isEqualTo("Ore libere vineri 18 decembrie.");
        assertThat(say(ANDREI, "mâine la 5 seara").body()).contains("Joi 17 decembrie, 17:00-18:00");
        // Nothing starts at 07:30, so it is the evening.
        assertThat(say(ANDREI, "7:30").body()).contains("Joi 17 decembrie, 19:30-20:30");
        assertThat(say(ANDREI, "8:30").body()).contains("Joi 17 decembrie, 08:30-09:30");
    }

    /** COURTAL-414. */
    @Test
    void theNameIsWithoutTheWordsAroundIt() {
        upToConfirmation(ANDREI, "Rezervare demo");
        assertThat(say(ANDREI, "stai puțin").body()).isEqualTo("Bine. Scrie numele când ești gata.");
        for (var name : java.util.Map.of(
                        "pentru Vali Dobre", "Vali Dobre",
                        "sunt Oana", "Oana",
                        "mă numesc Ana P.", "Ana P.",
                        "my name is Kate", "Kate",
                        "Fortuna Pop", "Fortuna Pop")
                .entrySet()) {
            assertThat(say(ANDREI, name.getKey()).body()).contains("\nPe numele " + name.getValue() + "\n");
            say(ANDREI, "alt nume");
        }
        say(ANDREI, "Ana P.");
        assertThat(say(ANDREI, "da").body()).contains(", pe numele Ana P.\n");
    }

    /** COURTAL-414. */
    @Test
    void theOnlyBookingIsCancelledWithoutChoosingIt() {
        for (String said : List.of("anulează rezervarea", "cancel my booking", "anulează")) {
            booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
            assertThat(say(ANDREI, said).body()).as(said).startsWith("Anulez rezervarea: Teren 1");
            assertThat(say(ANDREI, "da").body()).startsWith("Am anulat: ");
        }
    }

    @Test
    void theDemoCalendarKeepsItsRules() {
        LocalDate friday = LocalDate.of(2026, 12, 18);
        assertThat(calendar.availability(DemoCalendar.VENUE_ID, friday, "tennis", 60))
                .hasSize(27);
        assertThat(calendar.availability(DemoCalendar.VENUE_ID, friday, "tennis", 45))
                .isEmpty();
        // Today: nothing before 11:00 (60 minutes' notice from 10:00).
        assertThat(calendar.availability(DemoCalendar.VENUE_ID, LocalDate.of(2026, 12, 16), "tennis", 60)
                        .getFirst()
                        .startsAt())
                .isEqualTo(Instant.parse("2026-12-16T09:00:00Z"));
        // More than 14 days ahead: nothing.
        assertThat(calendar.availability(DemoCalendar.VENUE_ID, friday.plusDays(14), "tennis", 60))
                .isEmpty();

        UUID key = UUID.randomUUID();
        VenueCalendar.NewBooking b = new VenueCalendar.NewBooking(
                "football", Instant.parse("2026-12-18T17:00:00Z"), 90, "A", "+40700000001");
        UUID first = calendar.book(DemoCalendar.VENUE_ID, b, key).booking().id();
        assertThat(calendar.book(DemoCalendar.VENUE_ID, b, key).booking().id()).isEqualTo(first);
        assertThat(calendar.book(DemoCalendar.VENUE_ID, b, UUID.randomUUID()).refusal())
                .isEqualTo("slot-taken");
        // The overlap ends at 20:30: 20:30 is free again, 20:00 is not.
        List<Instant> starts = calendar.availability(DemoCalendar.VENUE_ID, friday, "football", 60).stream()
                .map(VenueCalendar.Slot::startsAt)
                .toList();
        assertThat(starts).doesNotContain(Instant.parse("2026-12-18T18:00:00Z"));
        assertThat(starts).contains(Instant.parse("2026-12-18T18:30:00Z"));
    }

    /** COURTAL-431: "2" is the second row, not the second booking after today's date. */
    @Test
    void aNumberAtTheListOfBookingsIsItsRow() {
        booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        // The venue's own bookings can be further ahead than a player's.
        calendar.venueMoves(
                booked(ANDREI, Instant.parse("2026-12-21T17:00:00Z")), Instant.parse("2027-01-01T17:00:00Z"));
        calendar.venueMoves(
                booked(ANDREI, Instant.parse("2026-12-22T17:00:00Z")), Instant.parse("2027-01-02T17:00:00Z"));
        assertThat(say(ANDREI, "anulare rezervare").body()).isEqualTo("Ce rezervare vrei să anulezi?");
        assertThat(say(ANDREI, "1").body()).contains("vineri 18 decembrie");
        say(ANDREI, "nu");
        say(ANDREI, "anulează rezervarea");
        assertThat(say(ANDREI, "2").body()).contains("vineri 1 ianuarie");
        say(ANDREI, "nu");
        say(ANDREI, "mută");
        // No such row, and no booking then: the question again, and the move goes on.
        assertThat(say(ANDREI, "7").body()).isEqualTo("Ce rezervare vrei să muți?");
        assertThat(say(ANDREI, "3").body()).contains("sâmbătă 2 ianuarie");
    }

    /** COURTAL-431. */
    @Test
    void aPaidBookingIsNotPaidAtTheVenueAgain() {
        booked(ANDREI, Instant.parse("2026-12-18T17:00:00Z"));
        calendar.venueIsPaid(calendar.upcoming("+" + ANDREI).getFirst().id());
        say(ANDREI, "Rezervare demo");
        assertThat(say(ANDREI, "am plătit deja").body()).isNotNull();
        assertThat(sender.sent.stream().map(Sent::body))
                .anyMatch(body -> body.contains("e plătită."))
                .noneMatch(body -> body.contains("Plătești la bază"));
        say(ANDREI, "anulează rezervarea");
        assertThat(say(ANDREI, "da").body())
                .startsWith("Am anulat: ")
                .contains("Era plătită, 1")
                .contains("Pentru bani, vorbește cu baza. Sună la Baza demo Courtal");
    }

    /** COURTAL-431: a day, an hour, a question or a yes where the venue is asked. */
    @Test
    void whatIsWrittenBeforeTheVenueIsKept() {
        say(ANDREI, "Salut");
        Sent venues = say(ANDREI, "baza demmo");
        assertThat(venues.body()).isEqualTo("Care bază?");
        assertThat(say(ANDREI, "unde e?")).satisfies(again -> {
            assertThat(again.body()).isEqualTo("Nu am înțeles. Care bază?");
            assertThat(again.choices()).isEqualTo(venues.choices());
        });
        assertThat(say(ANDREI, "English").body()).isEqualTo("Which venue?");
        assertThat(say(ANDREI, "Română").body()).isEqualTo("Care bază?");
        assertThat(say(ANDREI, "vineri").body()).isEqualTo("Am reținut. Care bază?");
        assertThat(say(ANDREI, "la 19:00").body()).isEqualTo("Am reținut. Care bază?");
        assertThat(say(ANDREI, "da").choices()).containsExactly("s:tennis", "s:padel", "s:football");
        assertThat(pick(ANDREI, "s:tennis").body()).isEqualTo("Cât timp?");
        assertThat(pick(ANDREI, "l:60").body()).startsWith("Pe ce nume fac rezervarea?");
        pick(ANDREI, "n:profile");
        assertThat(sender.last().body()).contains("Vineri 18 decembrie, 19:00-20:00");
        // "Bine" is a yes here.
        say(ANDREI, "bine");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }
}
