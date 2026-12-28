package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.ai.AiBudget.Left;
import app.courtal.ai.FakeBudget;
import app.courtal.whatsapp.LanguageModel.Reply;
import app.courtal.whatsapp.LanguageModel.ToolAnswer;
import app.courtal.whatsapp.LanguageModel.ToolCall;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/**
 * The bot with a scripted language model (COURTAL-254, decision D34): a booking from one typed message, a taken time,
 * cancelling, the fallbacks to buttons, the copy rules, and no phone number ever reaching the model.
 */
class AssistantTest {

    private static final String ANDREI = BotTest.ANDREI_NUMBER;
    private static final String VENUE = DemoCalendar.VENUE_ID.toString();

    /** A model that answers from a script and keeps everything it was given. */
    static final class ScriptedModel implements LanguageModel {

        final Deque<Object> script = new ArrayDeque<>();
        final List<String> seen = new ArrayList<>();
        final List<List<Turn>> histories = new ArrayList<>();
        final List<ToolAnswer> answers = new ArrayList<>();
        String lastContext;

        ScriptedModel then(Reply reply) {
            script.add(reply);
            return this;
        }

        ScriptedModel thenFail() {
            script.add(new IllegalStateException("the model is down"));
            return this;
        }

        @Override
        public boolean on() {
            return true;
        }

        @Override
        public Conversation start(
                String instructions, String context, List<ToolSpec> tools, List<Turn> history, String message) {
            seen.add(instructions);
            seen.add(context);
            seen.add(message);
            history.forEach(t -> seen.add(t.text()));
            histories.add(List.copyOf(history));
            lastContext = context;
            return new Conversation() {
                @Override
                public Reply next() {
                    Object next = script.poll();
                    if (next instanceof RuntimeException e) {
                        throw e;
                    }
                    return next == null ? new Reply("", List.of(), false, 0) : (Reply) next;
                }

                @Override
                public void answer(List<ToolAnswer> given) {
                    answers.addAll(given);
                    given.forEach(a -> seen.add(a.content()));
                }
            };
        }
    }

    private static Reply call(String name, Map<String, Object> input) {
        return new Reply("", List.of(new ToolCall("call-" + UUID.randomUUID(), name, input)), false, 0);
    }

    private static Reply say(String text) {
        return new Reply(text, List.of(), false, 0);
    }

    private final DemoCalendar calendar = new DemoCalendar(BotTest.CLOCK);
    private final BotTest.RecordingSender sender = new BotTest.RecordingSender();
    private final BotTest.MemoryChats chats = new BotTest.MemoryChats();
    private final ScriptedModel model = new ScriptedModel();
    private final FakeBudget budget = new FakeBudget();

    /** What each voice note says, by its media id; a note not listed cannot be heard. */
    private final Map<String, String> voiceNotes = new java.util.HashMap<>();

    private final VoiceNotes voice = new VoiceNotes() {
        @Override
        public boolean on() {
            return true;
        }

        @Override
        public Heard hear(String audioId) {
            return new Heard(java.util.Optional.ofNullable(voiceNotes.get(audioId)), 0);
        }
    };
    private final Bot bot = new Bot(
            chats,
            calendar,
            sender,
            new BotTest.SportNames(),
            BotTest.CLOCK,
            new Assistant(
                    model,
                    calendar,
                    new BotTest.SportNames(),
                    BotTest.CLOCK,
                    JsonMapper.builder().build(),
                    budget,
                    null),
            voice,
            budget,
            null);

    private BotTest.Sent write(String text) {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), ANDREI, "Andrei", text, null));
        return sender.last();
    }

    private BotTest.Sent tap(String choice, String title) {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), ANDREI, "Andrei", title, sender.newest(choice)));
        return sender.last();
    }

    private static Map<String, Object> booking(String date, String start) {
        return Map.of("venue_id", VENUE, "date", date, "start", start, "sport", "tennis", "length_minutes", 60);
    }

    @Test
    void oneMessageBooksACourtStraightAwayAndOneTapUndoesIt() {
        model.then(call("find_venue", Map.of("name", "baza demo"))).then(call("book", booking("2026-12-17", "19:00")));

        BotTest.Sent booked = write("tenis mâine la 19 la baza demo");

        assertThat(model.lastContext).contains("2026-12-17 THURSDAY (tomorrow)").contains("Romanian");
        assertThat(model.answers.getFirst().content()).contains("\"venue_id\":\"" + VENUE + "\"");
        assertThat(booked.body()).isEqualTo("""
                        Gata, ai rezervat: Teren 1, joi 17 decembrie, 19:00-20:00, la Baza demo Courtal, pe numele Andrei.
                        100 de lei. Plătești la bază.
                        Poți anula aici până joi 17 decembrie la 15:00.
                        Baza demo Courtal vede numele și numărul tău de telefon.""");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
        UUID id = calendar.upcoming("+" + ANDREI).getFirst().id();
        assertThat(booked.choices()).containsExactly("c:" + id);

        assertThat(tap("c:" + id, "Anulează").body()).startsWith("Anulez rezervarea: Teren 1");
        assertThat(tap("cy:" + id, "Anulează").body()).startsWith("Am anulat:");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
    }

    @Test
    void theSameMessageSentTwiceBooksOnce() {
        model.then(call("book", booking("2026-12-17", "19:00"))).then(call("book", booking("2026-12-17", "19:00")));
        IncomingMessage m =
                new IncomingMessage("wamid.same", ANDREI, "Andrei", "Rezervare demo tenis mâine la 19", null);
        bot.handle(m);
        bot.handle(m);
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    @Test
    void aBookingIsMovedNewTimeFirstThenTheOldOneCancelled() {
        UUID old = calendar.book(
                        DemoCalendar.VENUE_ID,
                        new VenueCalendar.NewBooking(
                                "tennis", Instant.parse("2026-12-17T17:00:00Z"), 60, "Andrei", "+" + ANDREI),
                        UUID.randomUUID())
                .booking()
                .id();
        model.then(call("move_booking", Map.of("booking_id", old.toString(), "date", "2026-12-17", "start", "20:00")));

        BotTest.Sent moved = write("Rezervare demo de fapt la 20");

        assertThat(moved.body())
                .isEqualTo("Am mutat rezervarea: acum Teren 1, joi 17 decembrie, 20:00-21:00, la Baza demo Courtal. "
                        + "Înainte era joi 17 decembrie, 19:00-20:00. Prețul e 100 de lei.");
        assertThat(calendar.upcoming("+" + ANDREI)).singleElement().satisfies(b -> {
            assertThat(b.startsAt()).isEqualTo(Instant.parse("2026-12-17T18:00:00Z"));
            assertThat(b.customerName()).isEqualTo("Andrei");
        });
    }

    @Test
    void aMoveTooLateToCancelTheOldBookingChangesNothing() {
        // Today 12:00: within the demo venue's 4 hours for cancelling.
        UUID old = calendar.book(
                        DemoCalendar.VENUE_ID,
                        new VenueCalendar.NewBooking(
                                "tennis", Instant.parse("2026-12-16T10:00:00Z"), 60, "Andrei", "+" + ANDREI),
                        UUID.randomUUID())
                .booking()
                .id();
        model.then(call("move_booking", Map.of("booking_id", old.toString(), "date", "2026-12-17", "start", "20:00")))
                .then(say("Nu mai pot muta rezervarea de azi. Sună la bază."));

        write("Rezervare demo mută rezervarea de azi mâine la 20");

        assertThat(model.answers.getFirst().error()).isTrue();
        assertThat(model.answers.getFirst().content()).contains("nothing was moved");
        assertThat(calendar.upcoming("+" + ANDREI))
                .extracting(VenueCalendar.Booking::id)
                .containsExactly(old);
    }

    @Test
    void aYesInWordsConfirmsAWaitingCancel() {
        UUID mine = calendar.book(
                        DemoCalendar.VENUE_ID,
                        new VenueCalendar.NewBooking(
                                "tennis", Instant.parse("2026-12-18T17:00:00Z"), 60, "Andrei", "+" + ANDREI),
                        UUID.randomUUID())
                .booking()
                .id();
        model.then(call("propose_cancel", Map.of("booking_id", mine.toString())));
        write("Rezervare demo anulează vineri");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);

        model.then(call("cancel_booking", Map.of("booking_id", mine.toString())));
        BotTest.Sent done = write("da");

        assertThat(model.lastContext).contains("cancelling booking " + mine);
        assertThat(done.body()).isEqualTo("Am anulat: Teren 1, vineri 18 decembrie, 19:00-20:00.");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
    }

    @Test
    void remindersAreTurnedOnInAnyWords() {
        model.then(call("set_reminders", Map.of("on", true)));
        assertThat(write("vreau iar să-mi amintești de rezervări").body())
                .startsWith("Gata. Îți reamintesc aici de fiecare rezervare");
        assertThat(chats.reminders).containsValue(true);
    }

    @Test
    void cancelBookingWithoutAWaitingQuestionIsRefused() {
        UUID mine = calendar.book(
                        DemoCalendar.VENUE_ID,
                        new VenueCalendar.NewBooking(
                                "tennis", Instant.parse("2026-12-18T17:00:00Z"), 60, "Andrei", "+" + ANDREI),
                        UUID.randomUUID())
                .booking()
                .id();
        model.then(call("cancel_booking", Map.of("booking_id", mine.toString())))
                .then(say("Sigur vrei să anulez?"));
        write("Rezervare demo gata cu vineri");
        assertThat(model.answers.getFirst().error()).isTrue();
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    @Test
    void aYesInWordsConfirmsAWaitingBookingAndALaterTapBooksNothingMore() {
        model.then(say("Ce vrei să joci?"));
        write("Rezervare demo");
        // The button flow: sport, day, length, time, name, then the confirmation waits.
        tap("menu:new", "Rezervare nouă");
        tap("s:tennis", "Tenis");
        tap("d:2026-12-17", "Mâine");
        tap("l:60", "60 min");
        tap("m:1", "Mai târziu");
        tap("m:2", "Mai târziu");
        tap(
                "t:"
                        + java.time.LocalDateTime.parse("2026-12-17T19:00")
                                .atZone(Texts.ZONE)
                                .toEpochSecond(),
                "19:00");
        assertThat(tap("n:profile", "Andrei").choices()).containsExactly("ok", "chg", "more");

        model.then(call("book", booking("2026-12-17", "19:00")));
        BotTest.Sent booked = write("e ok");

        assertThat(model.lastContext).contains("Waiting for the player's answer to this booking");
        assertThat(booked.body()).startsWith("Gata, ai rezervat: Teren 1, joi 17 decembrie, 19:00-20:00");
        tap("ok", "Rezervă");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    @Test
    void aBookingThePlayerAlreadyHasIsNotMadeAgain() {
        model.then(call("book", booking("2026-12-17", "19:00")));
        write("Rezervare demo tenis mâine la 19");
        model.then(call("book", booking("2026-12-17", "19:00"))).then(say("Ai deja terenul mâine la 19:00."));
        write("rezervă-mi tenis mâine la 19");
        assertThat(model.answers.getLast().content()).contains("already has this booking");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    @Test
    void theVenuesLinkGivesTheModelItsVenueAndTheNextMessageItsHistory() {
        model.then(say("Ce vrei să joci la Baza demo Courtal, și când?"));
        assertThat(write("Rezervare demo").body()).isEqualTo("Ce vrei să joci la Baza demo Courtal, și când?");
        assertThat(model.lastContext).contains("\"venue_id\":\"" + VENUE + "\"").contains("\"lengths_minutes\"");

        model.then(say("Ce sport și la ce oră?"));
        write("vineri la 20");
        assertThat(model.histories.getLast())
                .extracting(LanguageModel.Turn::text)
                .containsExactly("Rezervare demo", "Ce vrei să joci la Baza demo Courtal, și când?");
    }

    @Test
    void aTakenTimeGoesBackToTheModelWithTheFreeOnes() {
        Instant seven = Instant.parse("2026-12-17T17:00:00Z");
        for (int i = 0; i < 2; i++) {
            calendar.book(
                    DemoCalendar.VENUE_ID,
                    new VenueCalendar.NewBooking("tennis", seven, 60, "Other", "+40700000009"),
                    UUID.randomUUID());
        }
        model.then(call("book", booking("2026-12-17", "19:00")))
                .then(say("La 19:00 e ocupat. Am liber la 18:00 sau 20:00!"));

        BotTest.Sent reply = write("Rezervare demo tenis mâine la 19");

        ToolAnswer taken = model.answers.getFirst();
        assertThat(taken.error()).isTrue();
        assertThat(taken.content())
                .startsWith("19:00 on 2026-12-17 is not free")
                .contains("18:00-19:00, 20:00-21:00");
        // The copy rules: no exclamation marks.
        assertThat(reply.body()).isEqualTo("La 19:00 e ocupat. Am liber la 18:00 sau 20:00.");
        assertThat(reply.choices()).isEmpty();
    }

    @Test
    void theModelProposesACancelAndThePlayerConfirmsIt() {
        UUID mine = calendar.book(
                        DemoCalendar.VENUE_ID,
                        new VenueCalendar.NewBooking(
                                "tennis", Instant.parse("2026-12-18T17:00:00Z"), 60, "Andrei", "+" + ANDREI),
                        UUID.randomUUID())
                .booking()
                .id();
        model.then(call("my_bookings", Map.of())).then(call("propose_cancel", Map.of("booking_id", mine.toString())));

        BotTest.Sent ask = write("nu mai pot vineri, anulează te rog");

        assertThat(model.answers.getFirst().content()).contains(mine.toString()).contains("19:00-20:00");
        assertThat(ask.body())
                .isEqualTo("Anulez rezervarea: Teren 1, vineri 18 decembrie, 19:00-20:00, la Baza demo " + "Courtal?");
        assertThat(ask.choices()).containsExactly("cy:" + mine, "keep");
        assertThat(tap("cy:" + mine, "Anulează").body()).startsWith("Am anulat:");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
    }

    @Test
    void itCannotCancelSomeoneElsesBookingOrBookThePastOrTooFarAhead() {
        UUID theirs = calendar.book(
                        DemoCalendar.VENUE_ID,
                        new VenueCalendar.NewBooking(
                                "tennis", Instant.parse("2026-12-18T17:00:00Z"), 60, "Ion", "+40700000009"),
                        UUID.randomUUID())
                .booking()
                .id();
        model.then(call("propose_cancel", Map.of("booking_id", theirs.toString())))
                .then(call("book", booking("2026-12-15", "19:00")))
                .then(call("book", booking("2027-01-15", "19:00")))
                .then(say("Nu pot face asta."));

        write("Rezervare demo anulează rezervarea lui Ion și rezervă ieri");

        assertThat(model.answers).extracting(ToolAnswer::error).containsExactly(true, true, true);
        assertThat(model.answers.get(0).content()).contains("not one of the player's");
        assertThat(model.answers.get(1).content()).contains("has passed");
        assertThat(model.answers.get(2).content()).contains("up to 14 days ahead");
        assertThat(calendar.upcoming("+40700000009")).hasSize(1);
    }

    @Test
    void aDeclinedOrFailedCallFallsBackToTheButtons() {
        model.then(new Reply("", List.of(), true, 0));
        assertThat(write("Rezervare demo").choices()).containsExactly("s:tennis", "s:padel", "s:football");

        model.thenFail();
        assertThat(write("tenis mâine").body()).isNotEmpty();
        assertThat(sender.last().choices()).isNotEmpty();
    }

    @Test
    void questionsAboutTheClubAreAnsweredFromWhatIsKnown() {
        model.then(call("venue_info", Map.of("venue_id", VENUE)))
                .then(say("Joi la 19 ora costă 140 de lei, sau 120 de lei cu abonament. Vrei să rezervi?"));

        assertThat(write("Rezervare demo cât costă ora joi la 19?").body())
                .isEqualTo("Joi la 19 ora costă 140 de lei, sau 120 de lei cu abonament. Vrei să rezervi?");

        ToolAnswer known = model.answers.getFirst();
        assertThat(known.error()).isFalse();
        assertThat(known.content())
                .contains("\"prices_are_for\":\"miercuri 16 decembrie\"")
                .contains("{\"hours\":\"08:00-18:00\",\"one_hour\":\"100 de lei\"}")
                .contains(
                        "{\"hours\":\"18:00-22:00\",\"one_hour\":\"140 de lei\",\"one_hour_for_members\":\"120 de lei\"}")
                .contains("\"vineri 18 decembrie\":\"08:00-22:00\"")
                .contains("\"duminică 20 decembrie\":\"closed: Turneu\"")
                .contains("Strada Exemplu 1, Cluj-Napoca")
                .contains("Parcare gratuită.")
                // For what is not known, such as whether a court is covered.
                .contains("\"covered\":\"not known\"")
                .contains("\"if_not_here\":\"Sună la Baza demo Courtal: 0264 000 000.\"");
        assertThat(calendar.upcoming("+" + ANDREI)).isEmpty();
    }

    @Test
    void theClubsPricesAreKnownForAYearAheadAndNotForThePast() {
        for (String date : List.of("2026-12-15", "2027-12-17", "vara")) {
            model.then(call("venue_info", Map.of("venue_id", VENUE, "date", date)))
                    .then(say("Pentru ce zi?"));
            write("Rezervare demo cât costă?");
            assertThat(model.answers.getLast().error()).as(date).isTrue();
        }
        model.then(call("venue_info", Map.of("venue_id", VENUE, "date", "2027-06-01")))
                .then(say("100 de lei."));
        write("Rezervare demo cât costă vara?");
        assertThat(model.answers.getLast().content()).contains("marți 1 iunie");
    }

    @Test
    void theModelNeverSeesAPhoneNumber() {
        calendar.book(
                DemoCalendar.VENUE_ID,
                new VenueCalendar.NewBooking(
                        "tennis", Instant.parse("2026-12-18T17:00:00Z"), 60, "Andrei", "+" + ANDREI),
                UUID.randomUUID());
        model.then(call("my_bookings", Map.of())).then(say("Ai o rezervare vineri la 19:00."));

        write("Rezervare demo ce rezervări am?");

        assertThat(String.join("\n", model.seen)).doesNotContain("700000001").doesNotContain("+40");
    }

    @Test
    void copyRulesAreKeptOnTheModelsReplies() {
        assertThat(Assistant.clean("Super! Ai terenul — mâine la 19:00–20:00 · Teren 1"))
                .isEqualTo("Super. Ai terenul, mâine la 19:00-20:00, Teren 1");
        assertThat(Assistant.clean("**Gata**...")).isEqualTo("Gata.");
    }

    @Test
    void aVoiceMessageBooksLikeATypedOne() {
        voiceNotes.put("media-1", "Vreau tenis mâine la 19");
        model.then(call("book", booking("2026-12-17", "19:00")));

        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), ANDREI, "Andrei", "", null, "media-1"));

        assertThat(model.seen).contains("Vreau tenis mâine la 19");
        assertThat(sender.last().body()).startsWith("Gata, ai rezervat: Teren 1, joi 17 decembrie, 19:00-20:00");
        assertThat(calendar.upcoming("+" + ANDREI)).hasSize(1);
    }

    @Test
    void aVoiceMessageThatCannotBeHeardAsksThePlayerToWrite() {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), ANDREI, "Andrei", "", null, "media-unknown"));

        assertThat(sender.last().body()).isEqualTo("Nu am înțeles mesajul vocal. Scrie-l sau trimite-l din nou.");
        assertThat(model.seen).isEmpty();
    }

    @Test
    void whatEachCallCostIsCountedForThePlayer() {
        model.then(new Reply("", List.of(new ToolCall("c", "my_bookings", Map.of())), false, 300))
                .then(new Reply("Nu ai rezervări.", List.of(), false, 200));
        write("ce rezervări am?");
        assertThat(budget.spent).isEqualTo(500);
    }

    @Test
    void atTheMonthlyLimitTheBotSaysSoOnceAndGoesOnWithButtons() {
        write("Rezervare demo");
        budget.answers.add(Left.SPENT);
        model.then(say("Should never be asked."));
        int before = sender.sent.size();

        write("tenis mâine la 19");

        assertThat(sender.sent.subList(before, sender.sent.size()))
                .extracting(BotTest.Sent::body)
                .first()
                .isEqualTo(
                        "Ai ajuns la limita lunii pentru mesaje scrise și vocale. Le înțeleg din nou din 1 ianuarie. "
                                + "Până atunci, poți rezerva terenuri cu butoane.");
        assertThat(sender.last().choices()).isNotEmpty();
        // The model was never asked.
        assertThat(model.script).hasSize(1);

        int after = sender.sent.size();
        write("alo?");
        assertThat(sender.sent.subList(after, sender.sent.size()))
                .extracting(BotTest.Sent::body)
                .noneMatch(b -> b.contains("limita"));
        assertThat(sender.last().choices()).isNotEmpty();
    }

    @Test
    void aConversationIsCutOffInTheMiddleWhenTheAmountRunsOut() {
        write("Rezervare demo");
        // Enough when the message comes and for the first call; nothing left for the second.
        budget.answers.addAll(List.of(Left.NEARLY_SPENT, Left.NEARLY_SPENT, Left.SPENT));
        model.then(call(
                        "free_times",
                        Map.of("venue_id", VENUE, "date", "2026-12-17", "sport", "tennis", "length_minutes", 60)))
                .then(say("Should never be asked."));

        write("ce ore ai mâine la tenis?");

        assertThat(model.script).hasSize(1);
        assertThat(sender.sent).extracting(BotTest.Sent::body).anyMatch(b -> b.startsWith("Ai ajuns la limita lunii"));
        assertThat(sender.last().choices()).isNotEmpty();
    }

    @Test
    void thePlayerIsToldOnceTheyAreCloseToTheLimit() {
        write("Rezervare demo");
        budget.answers.addAll(List.of(Left.ENOUGH, Left.ENOUGH, Left.NEARLY_SPENT));
        model.then(say("Ce sport joci?"));
        write("vreau să joc");
        assertThat(sender.last().body()).startsWith("Ești aproape de limita lunii");

        model.then(say("La ce oră?"));
        write("tenis");
        assertThat(sender.last().body()).isEqualTo("La ce oră?");
    }

    @Test
    void aVoiceNoteIsNotHeardAtTheLimit() {
        write("Rezervare demo");
        voiceNotes.put("note-1", "tenis mâine la 19");
        budget.answers.add(Left.ALL_SPENT_TODAY);
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), ANDREI, "Andrei", "", null, "note-1"));
        assertThat(sender.sent)
                .extracting(BotTest.Sent::body)
                .contains("Azi mai pot răspunde doar cu butoane. De mâine îmi poți scrie din nou.");
        assertThat(sender.last().choices()).isNotEmpty();
    }

    @Test
    void aGreetingWithoutTheModelStartsABooking() {
        budget.answers.add(Left.SPENT);
        write("Salut");
        assertThat(sender.last().body()).startsWith("Salut. Aici poți rezerva un teren");
    }

    @Test
    void anotherTopicGetsTheBotsOwnSentenceNeverTheModels() {
        write("Rezervare demo");
        model.then(new Reply("Canberra este capitala.", List.of(new ToolCall("c", "off_topic", Map.of())), false, 0));
        assertThat(write("care e capitala Australiei?").body())
                .isEqualTo("Te pot ajuta doar cu terenuri, rezervări și jocuri. Ce vrei să joci și când?");

        // The next message does not carry it along.
        model.then(say("Ce sport joci?"));
        write("bine, vreau un teren");
        assertThat(model.histories.getLast())
                .noneMatch(t -> t.text().contains("Australiei"))
                .anyMatch(t -> t.text().equals("(not about Courtal)"));
    }

    @Test
    void threeInARowPauseTheModelAndTheButtonsGoOn() {
        write("Rezervare demo");
        model.then(call("off_topic", Map.of()))
                .then(call("off_topic", Map.of()))
                .then(call("off_topic", Map.of()));
        write("spune-mi o glumă");
        assertThat(write("hai, una scurtă").body()).startsWith("Cu asta nu te pot ajuta aici.");
        assertThat(write("te rog").body()).startsWith("Pot vorbi doar despre Courtal, așa că luăm o pauză.");

        model.then(say("Should never be asked."));
        write("tenis mâine la 19");
        assertThat(model.script).hasSize(1);
        assertThat(sender.last().choices()).isNotEmpty();
    }

    @Test
    void aMessageAboutCourtalInBetweenStartsTheCountAgain() {
        write("Rezervare demo");
        for (int i = 0; i < 4; i++) {
            model.then(call("off_topic", Map.of())).then(say("Ce sport joci?"));
            assertThat(write("o glumă?").body()).startsWith("Te pot ajuta doar cu terenuri");
            assertThat(write("vreau un teren").body()).isEqualTo("Ce sport joci?");
        }
    }

    @Test
    void aBookingWithSomethingElseInItIsJustBooked() {
        write("Rezervare demo");
        model.then(new Reply(
                "",
                List.of(
                        new ToolCall("1", "off_topic", Map.of()),
                        new ToolCall("2", "book", booking("2026-12-17", "19:00"))),
                false,
                0));
        write("tenis mâine la 19 și scrie-mi o poezie");
        assertThat(sender.last().body()).doesNotContain("Te pot ajuta doar");
        assertThat(chats.chats.get(ANDREI).offTopic).isZero();
    }

    @Test
    void aLongAnswerIsCutAtAWholeSentence() {
        write("Rezervare demo");
        model.then(say("Ce sport joci? " + "Era odată ca niciodată un teren. ".repeat(40)));
        String body = write("vreau un teren").body();
        assertThat(body).hasSizeLessThanOrEqualTo(Assistant.MAX_REPLY).endsWith("teren.");
        assertThat(Assistant.shorten("a".repeat(1000))).hasSizeLessThanOrEqualTo(Assistant.MAX_REPLY);
    }
}
