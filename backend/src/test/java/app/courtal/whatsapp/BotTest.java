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
                    new FakeBudget()),
            NO_VOICE,
            new FakeBudget());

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
        assertThat(sports.body()).startsWith("Baza demo Courtal.");
        assertThat(sports.choices()).containsExactly("s:tennis", "s:padel", "s:football");
        Sent days = pick(from, "s:tennis");
        assertThat(days.choices()).hasSize(10).first().isEqualTo("d:2026-12-16");
        Sent lengths = pick(from, "d:2026-12-18");
        assertThat(lengths.choices()).containsExactly("l:60", "l:90", "l:120");
        Sent times = pick(from, "l:60");
        assertThat(times.titles()).first().isEqualTo("08:00-09:00");
        assertThat(times.choices()).hasSize(10).last().isEqualTo("m:1");
        pick(from, "m:1");
        Sent later = pick(from, "m:2");
        assertThat(later.titles()).contains("19:00-20:00");
        return pick(from, at("2026-12-18T19:00"));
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
        assertThat(confirm.titles()).containsExactly("Rezervă", "Altă oră");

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

        Sent which = say(ANDREI, "Anulează");
        assertThat(which.choices()).containsExactly("c:" + booking);
        assertThat(which.titles()).containsExactly("Vin 18 dec 19:00");

        // It asks first, and says which one.
        Sent sure = pick(ANDREI, "c:" + booking);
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

        // "Another time" goes back to the times its message was about.
        assertThat(tapOld(ANDREI, confirm.tap("chg")).body()).isEqualTo("Ore libere vineri 18 decembrie.");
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
            assertThat(tapOld(ANDREI, bare).body()).as(bare).isEqualTo("În ce zi?");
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

    @Test
    void anUnknownVenueIsAskedForByName() {
        Sent first = say(ANDREI, "Salut");
        assertThat(first.body()).isEqualTo("La ce bază vrei să rezervi? Scrie numele ei.");
        assertThat(say(ANDREI, "Arena nimic").body()).startsWith("Nu am găsit nicio bază cu numele „arena nimic”.");
        assertThat(say(ANDREI, "baza demo").choices()).containsExactly("s:tennis", "s:padel", "s:football");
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
}
