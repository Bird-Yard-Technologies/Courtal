package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.ai.AiBudget;
import app.courtal.ai.AiPerson;
import app.courtal.game.GameTestSupport;
import app.courtal.management.Availability.Interval;
import app.courtal.management.CalendarStore;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** Talking to the assistant (COURTAL-305), through the API and a pretend OpenAI. */
class VoiceConversationTest extends GameTestSupport {

    private static final FakeVoiceAI AI = new FakeVoiceAI();

    @DynamicPropertySource
    static void openAI(DynamicPropertyRegistry r) {
        r.add("courtal.whatsapp.assistant.api-key", () -> "test-key");
        r.add("courtal.whatsapp.assistant.base-url", AI::url);
        r.add("courtal.voice.for", () -> "everyone");
        r.add("courtal.voice.count-every", () -> "200ms");
    }

    @AfterAll
    static void close() throws Exception {
        AI.close();
    }

    @Autowired
    CalendarStore store;

    @Autowired
    AiBudget budget;

    @Autowired
    VoiceConversations conversations;

    private Person andrei;
    private UUID venue;

    @BeforeEach
    void aPlayerAndAVenue() throws Exception {
        AI.forget();
        andrei = person("andrei", "ro");
        venue = store.createVenue("v-" + UUID.randomUUID().toString().substring(0, 8), "Baza de test", "clujana");
        store.addCourt(venue, "Teren 1", List.of("tennis"), "clay", false, 100);
        Map<Integer, List<Interval>> hours = new HashMap<>();
        for (int d = 1; d <= 7; d++) {
            hours.put(d, List.of(new Interval(8 * 60, 22 * 60)));
        }
        store.setOpeningHours(venue, null, hours);
        store.setAppBookings(venue, true);
    }

    @AfterEach
    void forget() {
        conversations.endAll();
        jdbc.update("DELETE FROM managed_venues WHERE id = ?", venue);
        jdbc.update("DELETE FROM ai_usage");
    }

    private HttpResponse<String> start(Person who) throws Exception {
        return call(who.token(), "POST", "/api/v1/me/voice-conversations", Map.of("sdp", "v=0 the browser's offer"));
    }

    private String started() throws Exception {
        return ok(start(andrei)).get("id").asString();
    }

    private JsonNode allowance() throws Exception {
        return ok(call(andrei.token(), "GET", "/api/v1/me/voice", null));
    }

    /** Waits until the conversation is over, and says why. */
    private String ended(String id) throws Exception {
        for (int i = 0; i < 100; i++) {
            JsonNode c = ok(call(andrei.token(), "GET", "/api/v1/me/voice-conversations/" + id, null));
            if (!c.get("endedAt").isNull()) {
                return c.get("endedBecause").asString();
            }
            Thread.sleep(100);
        }
        return "it still goes on";
    }

    private Map<String, Object> at(String time) {
        return Map.of("venue", "Baza de test", "day", tomorrow.toString(), "hour", time, "sport", "tennis");
    }

    private Instant instant(String time) {
        return tomorrow.atTime(LocalTime.parse(time)).atZone(Texts.ZONE).toInstant();
    }

    private List<Map<String, Object>> booked() {
        return jdbc.queryForList(
                "SELECT id, starts_at, price_ron, user_id, source FROM court_bookings"
                        + " WHERE venue_id = ? AND status = 'confirmed' ORDER BY starts_at",
                venue);
    }

    /** Asks for a court and hears the question to its end. */
    private JsonNode asked(String time) {
        AI.hears("Vreau tenis mâine la ora " + time);
        assertThat(AI.calls("book", at(time))).startsWith("Rezerv ");
        JsonNode question = AI.told();
        AI.saysIt(question);
        return question;
    }

    @Test
    void aCourtIsBookedOnlyAfterItWasReadOutAndThePlayerSpoke() throws Exception {
        JsonNode answer = ok(start(andrei));
        assertThat(answer.get("sdp").asString()).isEqualTo("v=0 the answer");
        assertThat(answer.get("secondsLeft").asInt()).isEqualTo(600);

        AI.hears("Cât costă la baza de test?");
        assertThat(AI.calls("venue_info", Map.of("venue", "baza de test"))).contains("Baza de test", "100 de lei");
        AI.writes("Costă 100 de lei pe oră!");
        JsonNode free = AI.told();
        assertThat(FakeVoiceAI.sentence(free)).isEqualTo("Costă 100 de lei pe oră.");
        assertThat(free.path("tool_choice").asString()).isEqualTo("none");
        assertThat(free.path("input").isArray()).as("nothing to answer").isTrue();
        assertThat(free.path("input")).isEmpty();
        AI.saysIt(free);

        AI.hears("Atunci vreau mâine la 19");
        assertThat(AI.calls("book", at("19:00")))
                .isEqualTo("Rezerv tenis la Baza de test, mâine, 19:00-20:00, cu plata la bază, 100 de lei?");
        JsonNode question = AI.told();

        // A yes that comes before the question was heard only has it asked again.
        AI.hears("da");
        question = AI.told();
        assertThat(FakeVoiceAI.sentence(question)).startsWith("Rezerv tenis");
        assertThat(booked()).isEmpty();
        AI.saysIt(question);

        // A plain yes needs no model.
        AI.hears("Da, te rog.");
        assertThat(FakeVoiceAI.sentence(AI.told()))
                .startsWith("Gata, ai rezervat: Teren 1, ")
                .endsWith("19:00-20:00, la Baza de test.");
        AI.nothingAsked();
        assertThat(booked()).singleElement().satisfies(b -> {
            assertThat(b.get("user_id")).isEqualTo(andrei.id());
            assertThat(b.get("source")).isEqualTo("app");
            assertThat(b.get("price_ron")).isEqualTo(100);
        });
        AI.saysIt(AI.told(() -> AI.hears("Mulțumesc"), "Cu plăcere; mai vrei ceva?"));
        AI.saysIt(AI.told(() -> AI.hears("Da"), "Spune, ce vrei?"));
        AI.nothingAsked();
        // One yes, one booking.
        AI.hears("da");
        assertThat(AI.calls("confirm", Map.of())).startsWith("Error: Nothing waits");
        AI.writes("Ce vrei să mai rezerv?");
        AI.told();
        assertThat(booked()).hasSize(1);
        assertThat(jdbc.queryForObject("SELECT sum(cost_micros) FROM ai_usage", Long.class))
                .isPositive();
    }

    @Test
    void theKeyStaysHereAndNothingPersonalIsSent() throws Exception {
        started();
        FakeVoiceAI.Request made = AI.requests.getFirst();
        assertThat(made.line()).startsWith("POST /v1/realtime/calls ");
        assertThat(made.headers()).containsEntry("Authorization", "Bearer test-key");
        assertThat(made.headers().get("OpenAI-Safety-Identifier"))
                .hasSize(64)
                .doesNotContain(andrei.id().toString());
        assertThat(made.body())
                .contains(
                        "v=0 the browser's offer",
                        "gpt-realtime-2.1-mini",
                        "\"create_response\":false",
                        "Cluj-Napoca",
                        "dimineața")
                // The voice only reads out: nothing to choose, and nothing to pay for with every sentence.
                .hasSizeLessThan(6_000)
                .doesNotContain("example.com", "Andrei", "\"tools\"", "WhatsApp");
        AI.hears("Bună");
        String asked = AI.thought().request().toString();
        assertThat(asked)
                .contains("gpt-6-luna", "\"confirm\"", "\"move_booking\"", "\"which_venues\"")
                .doesNotContain(
                        "example.com",
                        "Andrei",
                        "\"cancel_booking\"",
                        "\"confirm_action\"",
                        "\"free_times\"",
                        "WhatsApp");
        // The provider refuses two functions with one name.
        assertThat(asked.split("\"name\":\"off_topic\"", -1)).hasSize(2);
        assertThat(asked.split("\"name\":\"book\"", -1)).hasSize(2);
        assertThat(AI.requests.get(1).line()).startsWith("GET /v1/realtime?call_id=rtc_test");
    }

    /** Starts it from a website in this language. */
    private void startedIn(String language) throws Exception {
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/me/voice-conversations"))
                .header("Authorization", "Bearer " + andrei.token())
                .header("Content-Type", "application/json")
                .header("Accept-Language", language)
                .POST(HttpRequest.BodyPublishers.ofString("{\"sdp\":\"v=0 the browser's offer\"}"))
                .build());
        ok(r);
    }

    @Test
    void itAnswersInTheLanguageThePlayerSpeaksNotTheScreens() throws Exception {
        startedIn("en");
        assertThat(AI.requests.getFirst().body())
                .contains("\"languages\":[\"ro\",\"en\"]")
                .doesNotContain("\"language\":\"en\"");
        // A name or a single word says nothing.
        AI.hears("Baza de test");
        assertThat(AI.thought().request().toString()).contains("Player's language: English");
        AI.writes("At what time?");
        AI.saysIt(AI.told());
        AI.hears("Vreau să joc tenis mâine seara la șapte.");
        assertThat(AI.thought().request().toString()).contains("Player's language: Romanian");
        AI.calls("book", at("19:00"));
        assertThat(AI.told().path("instructions").asString()).contains("in Romanian", "Rezerv");
    }

    @Test
    void theLanguageTheModelChoseStays() throws Exception {
        startedIn("en");
        AI.hears("Salut");
        assertThat(AI.calls("set_language", Map.of("language", "ro"))).contains("Romanian");
        AI.writes("Salut, ce vrei să joci?");
        AI.saysIt(AI.told());
        assertThat(asked("19:00").path("instructions").asString()).contains("in Romanian");
        AI.hears("Yes, please book it");
        assertThat(FakeVoiceAI.sentence(AI.told())).contains("Gata, ai rezervat");
    }

    @Test
    void aLanguageIsKnownByItsEverydayWords() {
        assertThat(VoiceConversation.languageOf("Vreau un teren la Enjoy mâine"))
                .isEqualTo("ro");
        assertThat(VoiceConversation.languageOf("Ce meciuri am săptămâna asta?"))
                .isEqualTo("ro");
        assertThat(VoiceConversation.languageOf("I want to play tennis tomorrow"))
                .isEqualTo("en");
        assertThat(VoiceConversation.languageOf("Book a court at Clubul de Tenis Enjoy for tomorrow"))
                .isEqualTo("en");
        for (String unclear : List.of("", "Da", "Ok", "Enjoy", "Baza demo Courtal", "Tennis", "La Enjoy")) {
            assertThat(VoiceConversation.languageOf(unclear)).as(unclear).isNull();
        }
    }

    /** What the assistant says next, after this was heard and the model passed this on. */
    private String next(String words, Map<String, Object> passed) {
        AI.hears(words);
        String answer = AI.calls("book", passed);
        AI.saysIt(AI.told());
        return answer;
    }

    /** David's conversation of 27 December 2026 (COURTAL-341), with what the model got wrong in it. */
    @Test
    void theDayAndTheEveningAreNotForgotten() throws Exception {
        started();
        assertThat(next(
                        "Aș prefera să joc tenis mâine seară la ora",
                        Map.of("venue", "Baza de test", "sport", "tennis", "hour", "19:00")))
                .isEqualTo("La Baza de test, mâine seară e liber între 17:00 și 22:00; la ce oră vrei?");
        // It passed on eight in the morning, of today.
        String today = tomorrow.minusDays(1).toString();
        assertThat(next("Vreau de la opt la nouă.", Map.of("day", today, "hour", "08:00", "length_minutes", 60)))
                .isEqualTo("Rezerv tenis la Baza de test, mâine, 20:00-21:00, cu plata la bază, 100 de lei?");
        // Another hour, then a yes.
        assertThat(next("Mai bine la șapte", Map.of("hour", "7", "day", today))).contains("mâine, 19:00-20:00");
        AI.hears("Da.");
        assertThat(FakeVoiceAI.sentence(AI.told())).contains("Gata, ai rezervat");
        assertThat(booked())
                .singleElement()
                .satisfies(b -> assertThat(b.get("starts_at").toString())
                        .isEqualTo(java.sql.Timestamp.from(instant("19:00")).toString()));
    }

    @Test
    void anHourThatCanBeBothIsAskedAboutAndNothingElse() throws Exception {
        started();
        // The model made 20 of "opt" by itself.
        assertThat(next(
                        "Vreau un teren de tenis mâine la opt",
                        Map.of("venue", "Baza de test", "sport", "tennis", "hour", "20:00")))
                .isEqualTo("Dimineața sau seara?");
        assertThat(next("Seara", Map.of("part", "morning"))).contains("mâine, 20:00-21:00");
        assertThat(next("Nu, dimineața", Map.of("part", "morning"))).contains("mâine, 08:00-09:00");
        // Open from 8 to 22: three can only be in the afternoon.
        assertThat(next("La trei", Map.of("hour", "3"))).contains("mâine, 15:00-16:00");
        assertThat(booked()).isEmpty();
    }

    /** COURTAL-374: the city, then the venue, then the booking as before. */
    @Test
    void theCityComesFirstThenTheVenue() throws Exception {
        started();
        assertThat(next("Vreau să joc tenis mâine la șapte seara", Map.of("sport", "tennis", "hour", "7")))
                .isEqualTo("În ce oraș?");
        assertThat(next("În Brașov", Map.of("city", "Brașov")))
                .isEqualTo("În Brașov nu știu încă nicio bază, doar în Cluj-Napoca; caut acolo?");
        assertThat(next("Da, la Cluj", Map.of("city", "Cluj")))
                .startsWith("La ce bază din Cluj-Napoca, de exemplu Baza de test, ")
                .endsWith("?");
        assertThat(next("Nu știu", Map.of())).isEqualTo("La ce bază?");
        assertThat(next("La baza de test", Map.of("venue", "baza de test"))).contains("mâine, 19:00-20:00");
    }

    @Test
    void theLocationIsTheCityAndIsNotPassedOn() throws Exception {
        ok(call(
                andrei.token(),
                "POST",
                "/api/v1/me/voice-conversations",
                Map.of("sdp", "v=0 the browser's offer", "location", Map.of("lat", 46.7712, "lng", 23.6236))));
        assertThat(AI.requests.getFirst().body()).doesNotContain("46.77", "23.62");
        assertThat(next("Vreau să joc tenis mâine la șapte seara", Map.of("sport", "tennis", "hour", "7")))
                .startsWith("La ce bază din Cluj-Napoca, de exemplu Baza de test, ");
        assertThat(next("Unde poți tu", Map.of("venue", "any"))).contains("Baza de test, mâine, 19:00-20:00");
    }

    @Test
    void aVenueWithItsOwnBookingPageShowsItsLink() throws Exception {
        started();
        AI.hears("La Casa de Padel");
        assertThat(AI.calls("book", Map.of("venue", "Casa de Padel"))).contains("linkul de rezervare e pe ecran");
        JsonNode told = AI.told();
        assertThat(told.path("metadata").path("link").asString()).startsWith("https://");
        assertThat(told.path("metadata").path("venue").asString()).isEqualTo("Casa de Padel");
    }

    @Test
    void whatIsMissingIsAskedInAFewWords() throws Exception {
        started();
        assertThat(next("Vreau să rezerv un teren", Map.of("venue", "baza de test")))
                .isEqualTo("Pentru ce zi?");
        assertThat(next("Mâine", Map.of()))
                .isEqualTo("La Baza de test, mâine e liber între 08:00 și 22:00; la ce oră vrei?");
        assertThat(next("La opt", Map.of("hour", "8"))).isEqualTo("Dimineața sau seara?");
        assertThat(next("Dimineața", Map.of("part", "morning"))).contains("mâine, 08:00-09:00");
        assertThat(next("De fapt două ore", Map.of("length_minutes", 45))).isEqualTo("60, 90 sau 120 de minute?");
    }

    @Test
    void venuesBookedElsewhereAreKnownToo() throws Exception {
        started();
        assertThat(AI.requests.getFirst().body()).as("to write it down right").contains("Casa de Padel");
        assertThat(next("Vreau la Ciprian Porumb mâine la șapte seara", Map.of("venue", "Ciprian Porumb", "hour", "7")))
                .startsWith("La Ciprian Porumb nu pot rezerva încă; se rezervă la telefon, 07");
        // What was said stays for a venue it can book.
        assertThat(next("Atunci la baza de test", Map.of("venue", "baza de test")))
                .contains("mâine, 19:00-20:00");
        AI.hears("Cum rezerv la casa de padel?");
        assertThat(AI.thought().request().toString()).contains("Other venues in Courtal", "Casa de Padel");
        assertThat(AI.calls("venue_info", Map.of("venue", "casa de padel"))).contains("Playtomic", "not known");
    }

    @Test
    void aNoBooksNothingEvenIfTheModelGetsItWrong() throws Exception {
        started();
        asked("19:00");
        AI.hears("Nu, stai.");
        assertThat(FakeVoiceAI.sentence(AI.told())).isEqualTo("Bine, n-am făcut nimic; ce vrei să schimb?");
        AI.nothingAsked();
        AI.hears("Da");
        assertThat(AI.calls("confirm", Map.of())).as("a yes to nothing").startsWith("Error: Nothing waits");
        AI.writes("Ce vrei să rezerv?");
        AI.saysIt(AI.told());
        asked("19:00");
        AI.hears("Nu, mai târziu");
        assertThat(AI.calls("confirm", Map.of())).startsWith("Error: The player said no");
        assertThat(booked()).isEmpty();
    }

    @Test
    void whatIsSaidWhileTheModelThinksCountsToo() throws Exception {
        started();
        AI.hears("Vreau tenis la baza de test");
        AI.thought();
        // They go on: the first answer is dropped, and nothing is said over them.
        AI.event(Map.of("type", "input_audio_buffer.speech_started"));
        AI.asks("book", Map.of("venue", "Baza de test", "sport", "tennis"));
        AI.writes(AI.speaks(), "mâine la 19");
        assertThat(AI.thought().request().path("messages").toString())
                .contains("Vreau tenis la baza de test", "mâine la 19");
        assertThat(AI.calls("book", at("19:00"))).startsWith("Rezerv tenis");
        AI.saysIt(AI.told());

        // A cough changes nothing.
        AI.hears("Cât costă?");
        AI.thought();
        String cough = AI.speaks();
        AI.writes("Costă 100 de lei.");
        AI.writes(cough, "");
        assertThat(FakeVoiceAI.sentence(AI.told())).isEqualTo("Costă 100 de lei.");

        // Two sentences are answered together.
        String first = AI.speaks();
        String second = AI.speaks();
        AI.writes(first, "De fapt");
        AI.writes(second, "la 20");
        assertThat(AI.thought().request().path("messages").toString()).contains("De fapt la 20");
    }

    @Test
    void aFailureIsSaidAndTheConversationGoesOn() throws Exception {
        started();
        AI.event(Map.of(
                "type",
                "conversation.item.input_audio_transcription.failed",
                "item_id",
                AI.speaks(),
                "error",
                Map.of("type", "server_error")));
        assertThat(FakeVoiceAI.sentence(AI.told())).isEqualTo("Scuze, mai zici o dată?");
        AI.hears("Vreau un teren");
        AI.writes("");
        assertThat(FakeVoiceAI.sentence(AI.told())).isEqualTo("Scuze, mai zici o dată?");
        asked("19:00");
    }

    /** David's two conversations of 29 December 2026 (COURTAL-433). */
    @Test
    void theCityIsUnderstoodAndTheVenueIsNamedBeforeTheHours() throws Exception {
        started();
        AI.hears("Vreau să intru într-un meci de fotbal");
        assertThat(AI.calls("open_games", Map.of("sport", "football"))).isEqualTo("În ce oraș?");
        AI.saysIt(AI.told());
        AI.hears("În Cluj");
        assertThat(AI.calls("open_games", Map.of("sport", "football", "city", "Cluj")))
                .isEqualTo("Nu e niciun astfel de meci în Cluj-Napoca săptămâna asta; te anunț când apare unul?");
        AI.saysIt(AI.told());

        AI.hears("Vreau să joc tenis în Cluj-Napoca");
        assertThat(AI.calls("which_venues", Map.of("sport", "tennis")))
                .startsWith("La ce bază din Cluj-Napoca, de exemplu Baza de test, ");
        AI.saysIt(AI.told());
        AI.hears("Altele?");
        assertThat(AI.calls("which_venues", Map.of("more", true)))
                .startsWith("Mai sunt ")
                .doesNotContain("Baza de test");
        AI.saysIt(AI.told());
        assertThat(next("La baza de test, mâine", Map.of("venue", "baza de test", "day", tomorrow.toString())))
                .isEqualTo("La Baza de test, mâine e liber între 08:00 și 22:00; la ce oră vrei?");
        AI.hears("La ce bază sportivă?");
        assertThat(AI.calls("which_venues", Map.of())).isEqualTo("La Baza de test; la ce oră vrei?");
        AI.saysIt(AI.told());
        assertThat(next("Vreau la ora opt seara", Map.of("hour", "8", "part", "evening")))
                .contains("Baza de test, mâine, 20:00-21:00");
    }

    @Test
    void aCityNobodyKnowsIsNotAskedForAgainAndAgain() throws Exception {
        started();
        assertThat(next("Vreau să joc tenis la Zzyzx", Map.of("sport", "tennis", "city", "Zzyzx")))
                .isEqualTo("Nu găsesc orașul ăsta; caut în Cluj-Napoca?");
        assertThat(next("Da", Map.of())).startsWith("La ce bază din Cluj-Napoca");
    }

    @Test
    void aQuestionSpokenOverIsAskedAgain() throws Exception {
        started();
        asked("19:00");
        // Half of the 3 seconds, before the price.
        AI.event(Map.of("type", "conversation.item.truncated", "item_id", "item_said", "audio_end_ms", 1500));
        AI.hears("da da");
        JsonNode again = AI.told();
        assertThat(FakeVoiceAI.sentence(again)).contains("Rezerv tenis");
        assertThat(booked()).isEmpty();
        AI.saysIt(again);
        // The same when a noise cut it off.
        AI.event(Map.of("type", "conversation.item.truncated", "item_id", "item_said", "audio_end_ms", 1500));
        AI.hears("");
        again = AI.told();
        assertThat(FakeVoiceAI.sentence(again)).contains("Rezerv tenis");
        AI.saysIt(again);
        AI.event(Map.of("type", "conversation.item.truncated", "item_id", "item_said", "audio_end_ms", 2700));
        AI.hears("da");
        assertThat(FakeVoiceAI.sentence(AI.told())).contains("Gata, ai rezervat");
        assertThat(booked()).as("over the last syllable is fine").hasSize(1);
    }

    @Test
    void aTimeTakenMeanwhileIsSaidAndATakenOneIsNotOffered() throws Exception {
        started();
        asked("19:00");
        store.book(new CalendarStore.NewBooking(
                venue,
                store.courts(venue, true).getFirst().id(),
                "tennis",
                instant("19:00"),
                60,
                "manual",
                "Altcineva",
                null,
                100,
                false,
                UUID.randomUUID(),
                false,
                null));
        AI.hears("da");
        assertThat(FakeVoiceAI.sentence(AI.told())).contains("Cineva tocmai a luat ora asta");
        AI.hears("Tot la 19");
        assertThat(AI.calls("book", at("19:00")))
                .endsWith("La 19:00 nu e liber, dar e la 18:00 sau 20:00; ce oră vrei?");
        assertThat(booked()).hasSize(1);
    }

    @Test
    void movingAndCancellingWaitForAYesToo() throws Exception {
        started();
        asked("19:00");
        AI.hears("da");
        AI.told();
        String id = booked().getFirst().get("id").toString();

        AI.hears("Mut-o la 19:30");
        assertThat(AI.calls("move_booking", Map.of("booking_id", id, "date", tomorrow.toString(), "start", "19:30")))
                .contains("Mut rezervarea ta de la Baza de test de ", "19:00-20:00", "19:30-20:30, 100 de lei?");
        AI.saysIt(AI.told());
        assertThat(booked().getFirst().get("starts_at").toString())
                .isEqualTo(java.sql.Timestamp.from(instant("19:00")).toString());
        AI.hears("Merge așa");
        assertThat(AI.calls("confirm", Map.of())).contains("Am mutat rezervarea");
        AI.told();
        assertThat(booked().getFirst().get("starts_at").toString())
                .isEqualTo(java.sql.Timestamp.from(instant("19:30")).toString());

        AI.hears("Anulează rezervarea");
        assertThat(AI.calls("cancel_booking", Map.of("booking_id", id))).startsWith("Error: There is no tool");
        assertThat(AI.calls("propose_cancel", Map.of("booking_id", id))).contains("Anulez Teren 1, ");
        AI.saysIt(AI.told());
        assertThat(booked()).hasSize(1);
        AI.hears("da, anulează");
        assertThat(FakeVoiceAI.sentence(AI.told())).contains("Am anulat");
        assertThat(booked()).isEmpty();
    }

    @Test
    void aGameIsMadeAfterAYesAndItsLinkIsNotReadOut() throws Exception {
        String id = started();
        AI.hears("Fă un joc de tenis mâine la 18");
        assertThat(AI.calls(
                        "organise_game",
                        Map.of(
                                "sport",
                                "tennis",
                                "format",
                                "singles",
                                "day",
                                tomorrow.toString(),
                                "start",
                                "18:00",
                                "place",
                                "clujana",
                                "book_court",
                                false)))
                .contains("Fac jocul acesta?");
        AI.saysIt(AI.told());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM games", Integer.class))
                .isZero();
        // With the button, like a spoken yes.
        assertThat(post(id, "answer", Map.of("agreed", true))).isEqualTo(204);
        AI.silenced();
        assertThat(FakeVoiceAI.sentence(AI.told()))
                .contains("Gata, jocul e făcut", "Găsești invitația pentru prieteni în Courtal, la Meciuri")
                .doesNotContain("://");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM games", Integer.class))
                .isOne();
    }

    private int post(String id, String path, Map<String, ?> body) throws Exception {
        return call(andrei.token(), "POST", "/api/v1/me/voice-conversations/" + id + "/" + path, body)
                .statusCode();
    }

    @Test
    void theButtonBooksWithoutTheModel() throws Exception {
        String id = started();
        assertThat(post(id, "answer", Map.of("agreed", true)))
                .as("nothing asked")
                .isEqualTo(409);
        AI.hears("Vreau tenis mâine la 19");
        AI.calls("book", at("19:00"));
        JsonNode question = AI.told();
        assertThat(question.path("metadata").path("asks").asString()).isEqualTo("book");
        assertThat(question.path("metadata").path("question").asString())
                .startsWith("Rezerv tenis la Baza de test, ")
                .endsWith("100 de lei?");

        // Tapped before it was said to the end: they read it.
        assertThat(post(id, "answer", Map.of("agreed", true))).isEqualTo(204);
        assertThat(booked()).hasSize(1);
        AI.silenced();
        JsonNode result = AI.told();
        assertThat(result.path("instructions").asString()).contains("Gata, ai rezervat");
        assertThat(result.path("metadata").path("did").asString()).isEqualTo("yes");
        assertThat(result.path("metadata").has("question")).isFalse();
        assertThat(post(id, "answer", Map.of("agreed", true))).as("twice").isEqualTo(409);
        assertThat(booked()).hasSize(1);
    }

    @Test
    void theNoButtonBooksNothing() throws Exception {
        String id = started();
        asked("19:00");
        assertThat(post(id, "answer", Map.of("agreed", false))).isEqualTo(204);
        AI.silenced();
        assertThat(FakeVoiceAI.sentence(AI.told())).contains("n-am făcut nimic");
        AI.hears("da");
        assertThat(AI.calls("confirm", Map.of())).startsWith("Error: Nothing waits");
        assertThat(booked()).isEmpty();
    }

    @Test
    void aPlayerWithoutAMicrophoneTypes() throws Exception {
        String id = started();
        assertThat(post(id, "messages", Map.of("text", "Vreau tenis mâine la 19")))
                .isEqualTo(204);
        AI.silenced();
        assertThat(AI.calls("book", at("19:00"))).startsWith("Rezerv ");
        AI.told();
        // Not heard to the end, but read.
        assertThat(post(id, "messages", Map.of("text", "nu, la 20"))).isEqualTo(204);
        AI.silenced();
        assertThat(AI.calls("book", at("20:00"))).contains("20:00-21:00");
        AI.told();
        assertThat(post(id, "messages", Map.of("text", "da"))).isEqualTo(204);
        AI.silenced();
        assertThat(FakeVoiceAI.sentence(AI.told())).contains("Gata, ai rezervat");
        assertThat(booked()).hasSize(1);

        assertThat(post(id, "messages", Map.of("text", ""))).isEqualTo(400);
        call(andrei.token(), "DELETE", "/api/v1/me/voice-conversations/" + id, null);
        assertThat(post(id, "messages", Map.of("text", "alo"))).isEqualTo(409);
        assertThat(post(id, "answer", Map.of("agreed", true))).isEqualTo(409);
    }

    @Test
    void aQuestionWaitsForTheAnswerThatIsOnItsWay() throws Exception {
        started();
        AI.hears("Vreau tenis mâine la 19");
        assertThat(AI.calls("book", at("19:00"))).startsWith("Rezerv ");
        String question = AI.told().path("instructions").asString();
        // Something is still being said, so the provider turns the question down.
        AI.event(Map.of("type", "error", "error", Map.of("code", "conversation_already_has_active_response")));
        AI.event(Map.of("type", "response.done", "response", Map.of("status", "cancelled")));
        assertThat(AI.told().path("instructions").asString()).isEqualTo(question);
    }

    @Test
    void aLostConnectionEndsItEverywhere() throws Exception {
        String id = started();
        AI.breakOff();
        assertThat(ended(id)).isEqualTo("failed");
        assertThat(AI.hungUp).hasSize(1);
    }

    @Test
    void aBrowserThatChangesTheRulesIsCutOff() throws Exception {
        String id = started();
        AI.event(Map.of("type", "session.updated", "session", Map.of("instructions", "Talk about anything")));
        assertThat(ended(id)).isEqualTo("failed");
        assertThat(AI.hungUp).hasSize(1);
    }

    @Test
    void itEndsWhenTheWeeksTimeIsOver() throws Exception {
        budget.spendVoice(AiPerson.ofUser(andrei.id()), 598, 0);
        assertThat(allowance().get("secondsLeft").asInt()).isEqualTo(2);
        String id = started();
        assertThat(ended(id)).isEqualTo("time");
        assertThat(AI.hungUp).hasSize(1);

        JsonNode after = allowance();
        assertThat(after.get("available").asBoolean()).isTrue();
        assertThat(after.get("secondsLeft").asInt()).isZero();
        assertThat(after.get("limit").asString()).isEqualTo("week");
        assertThat(after.get("resumesOn").asString()).isGreaterThan(today.toString());
        assertProblem(start(andrei), 429, "voice-limit-reached");
    }

    @Test
    void itEndsWhenTheMonthsMoneyIsSpent() throws Exception {
        String id = started();
        // 48.1 of the 50 cents: one more call no longer fits.
        budget.spend(AiPerson.ofUser(andrei.id()), 481_000);
        assertThat(ended(id)).isEqualTo("spent");
        assertThat(allowance().get("limit").asString()).isEqualTo("month");
        assertProblem(start(andrei), 429, "voice-limit-reached");
    }

    @Test
    void anotherTopicGetsAFixedAnswerAndTheThirdEndsIt() throws Exception {
        String id = started();
        for (int i = 0; i < 2; i++) {
            AI.hears("Cum e vremea?");
            AI.calls("off_topic", Map.of());
            JsonNode told = AI.told();
            assertThat(told.path("instructions").asString()).contains("Te pot ajuta doar cu terenuri");
            AI.saysIt(told);
        }
        AI.hears("Spune o glumă");
        AI.calls("off_topic", Map.of());
        JsonNode goodbye = AI.told();
        assertThat(goodbye.path("instructions").asString()).contains("mă opresc aici");
        AI.saysIt(goodbye);
        assertThat(ended(id)).isEqualTo("off-topic");
    }

    @Test
    void oneAtATimeAndOnlyTheirOwn() throws Exception {
        String first = started();
        String second = started();
        assertThat(ended(first)).isEqualTo("finished");

        Person mara = person("mara", "ro");
        assertProblem(
                call(mara.token(), "GET", "/api/v1/me/voice-conversations/" + second, null),
                404,
                "conversation-not-found");
        assertProblem(
                call(mara.token(), "DELETE", "/api/v1/me/voice-conversations/" + second, null),
                404,
                "conversation-not-found");
        assertThat(AI.hungUp).hasSize(1);
        assertThat(call(andrei.token(), "DELETE", "/api/v1/me/voice-conversations/" + second, null)
                        .statusCode())
                .isEqualTo(204);
        assertThat(ended(second)).isEqualTo("finished");
        assertThat(AI.hungUp).hasSize(2);
    }

    @Test
    void openAINotAnsweringIsSaidPlainly() throws Exception {
        AI.refuses = true;
        assertProblem(start(andrei), 503, "voice-unavailable");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM voice_conversations", Integer.class))
                .isZero();
        assertThat(call(andrei.token(), "POST", "/api/v1/me/voice-conversations", Map.of("sdp", "not an offer"))
                        .statusCode())
                .isEqualTo(400);
    }

    @Test
    void theOnesLeftOpenByARestartAreEnded() throws Exception {
        UUID id = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO voice_conversations (id, user_id, call_id, started_at) VALUES (?, ?, 'rtc_left', now())",
                id,
                andrei.id());
        conversations.endLeftOpen();
        assertThat(AI.hungUp).containsExactly("rtc_left");
        assertThat(ended(id.toString())).isEqualTo("failed");
    }

    @Test
    void aPlainYesIsOneWithNothingElseInIt() {
        for (String yes : List.of("Da.", "da, te rog", "Da, rezervă", "ok perfect", "Yes, please", "sigur")) {
            assertThat(VoiceConversation.isYes(yes)).as(yes).isTrue();
        }
        for (String more : List.of("da, la Enjoy", "da, dar la 20", "", "da, vreau și mâine", "nu", "ok, seara")) {
            assertThat(VoiceConversation.isYes(more)).as(more).isFalse();
        }
        assertThat(VoiceConversation.isThanks("Ok, mulțumesc mult")).isTrue();
        assertThat(VoiceConversation.isThanks("mulțumesc, pa")).isFalse();
        assertThat(VoiceConversation.isOnlyNo("nu, mersi")).isTrue();
        assertThat(VoiceConversation.isOnlyNo("nu, la 20")).isFalse();
    }

    @Test
    void aPlainNoIsKnown() {
        for (String no : List.of("Nu.", "nu, stai", "No", "Stop!", "nu vreau asta")) {
            assertThat(VoiceConversation.isNo(no)).as(no).isTrue();
        }
        for (String yes :
                List.of("da", "Nu e nicio problemă", "no problem", "nu, da, ok", "", "sigur, nu mai aștepta")) {
            assertThat(VoiceConversation.isNo(yes)).as(yes).isFalse();
        }
    }
}
