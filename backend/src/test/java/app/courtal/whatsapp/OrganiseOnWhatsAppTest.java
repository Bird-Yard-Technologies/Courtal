package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.ai.FakeBudget;
import app.courtal.game.GameTestSupport;
import app.courtal.management.Availability.Interval;
import app.courtal.management.CalendarStore;
import app.courtal.whatsapp.LanguageModel.Reply;
import app.courtal.whatsapp.LanguageModel.ToolCall;
import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** Organising, changing and cancelling a game on WhatsApp (COURTAL-284), with the app showing the same game. */
class OrganiseOnWhatsAppTest extends GameTestSupport {

    private static final String ANDREI = "40733000222";

    @Autowired
    GameTools tools;

    @Autowired
    WhatsAppLinks links;

    @Autowired
    WhatsAppChats chats;

    @Autowired
    InAppCalendar calendar;

    @Autowired
    CalendarStore store;

    @Autowired
    Texts texts;

    private final AssistantTest.ScriptedModel model = new AssistantTest.ScriptedModel();
    private final BotTest.RecordingSender sender = new BotTest.RecordingSender();
    private Bot bot;
    private Person andrei;
    private Person mara;
    private UUID venue;

    @BeforeEach
    void linkedAndABookableVenue() throws Exception {
        andrei = person("andrei", "ro");
        mara = person("mara", "ro");
        links.link(links.newCode(andrei.id()).code(), ANDREI);
        Clock clock = Clock.systemUTC();
        bot = new Bot(
                chats,
                calendar,
                sender,
                texts,
                clock,
                new Assistant(model, calendar, texts, clock, json, new FakeBudget(), tools),
                BotTest.NO_VOICE,
                new FakeBudget(),
                links);
        venue = store.createVenue("v-" + UUID.randomUUID().toString().substring(0, 8), "Baza de test", "clujana");
        store.addCourt(venue, "Teren 1", List.of("tennis"), "clay", false, 100);
        Map<Integer, List<Interval>> hours = new HashMap<>();
        for (int d = 1; d <= 7; d++) {
            hours.put(d, List.of(new Interval(8 * 60, 22 * 60)));
        }
        store.setOpeningHours(venue, null, hours);
        store.setAppBookings(venue, true);
        store.setWhatsApp(venue, true);
    }

    /** A series this class makes, taken out again: other tests read every series. */
    private static final UUID SERIES = UUID.fromString("5e41e500-0000-4000-8000-000000000395");

    @AfterEach
    void forget() {
        jdbc.update("DELETE FROM games");
        jdbc.update("DELETE FROM game_series WHERE id = ?", SERIES);
        jdbc.update("DELETE FROM managed_venues WHERE id = ?", venue);
        jdbc.update("DELETE FROM whatsapp_chats");
        jdbc.update("DELETE FROM ai_links");
        jdbc.update("DELETE FROM ai_usage");
    }

    /** The model calls this tool; returns why it was refused, or {@code null} when the bot asked its question. */
    private String tool(String name, Map<String, Object> in) {
        int before = model.answers.size();
        model.script.clear();
        model.then(new Reply("", List.of(new ToolCall("1", name, in)), false, 0))
                .then(new Reply("Bine.", List.of(), false, 0));
        say("te rog");
        return model.answers.size() == before ? null : model.answers.getLast().content();
    }

    private String say(String text) {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), ANDREI, "X", text, null));
        return sender.last().body();
    }

    private Map<String, Object> singles(Object... more) {
        Map<String, Object> in = new HashMap<>(Map.of(
                "sport",
                "tennis",
                "format",
                "singles",
                "day",
                tomorrow.toString(),
                "start",
                "19:00",
                "place",
                "clujana"));
        for (int i = 0; i < more.length; i += 2) {
            in.put((String) more[i], more[i + 1]);
        }
        return in;
    }

    private JsonNode myGames() throws Exception {
        return ok(call(andrei.token(), "GET", "/api/v1/me/games?role=organised&when=upcoming", null))
                .get("items");
    }

    private JsonNode theGame() throws Exception {
        JsonNode mine = myGames();
        assertThat(mine).hasSize(1);
        return ok(call(
                andrei.token(), "GET", "/api/v1/games/" + mine.get(0).get("id").asString(), null));
    }

    private int courts() {
        return jdbc.queryForObject(
                "SELECT count(*) FROM court_bookings WHERE venue_id = ? AND status = 'confirmed'",
                Integer.class,
                venue);
    }

    @Test
    void aPrivateGameIsRepeatedMadeAndItsInviteSent() throws Exception {
        assertThat(tool("organise_game", singles())).contains("Ask the player whether to book one");
        assertThat(tool(
                        "organise_game",
                        singles(
                                "book_court",
                                false,
                                "level",
                                "beg",
                                "friends",
                                List.of("Vlad"),
                                "notes",
                                "Aduceți mingi")))
                .isNull();
        assertThat(sender.last().body())
                .startsWith("Fac jocul acesta? Tenis simplu, nivel începător, ")
                .contains(", 19:00-20:30, la ")
                .contains("Note: Aduceți mingi.")
                .contains("Cu tine: Vlad.")
                .contains("Fără teren rezervat.")
                .endsWith("Intră doar cine are linkul de la tine.");
        assertThat(myGames()).as("nothing before the yes").isEmpty();

        String invite = say("da");
        JsonNode game = theGame();
        assertThat(sender.sent.get(sender.sent.size() - 2).body()).startsWith("Gata, jocul e făcut.");
        assertThat(invite).contains("/g/" + game.get("code").asString());
        assertThat(game.get("openToEveryone").asBoolean()).isFalse();
        assertThat(game.get("levelId").asString()).isEqualTo("beg");
        assertThat(game.get("notes").asString()).isEqualTo("Aduceți mingi");
        assertThat(game.get("spotsOpen").asInt()).isZero();
        assertThat(courts()).isZero();
        // The link is all a friend needs; without it the game does not exist.
        assertThat(detail(mara, game).statusCode()).isEqualTo(404);

        // A second yes makes no second game.
        model.script.clear();
        say("da");
        assertThat(myGames()).hasSize(1);
    }

    @Test
    void aGameWithOpenSpotsShowsInTheApp() throws Exception {
        Map<String, Object> football = Map.of(
                "sport",
                "football",
                "format",
                "6v6",
                "day",
                tomorrow.toString(),
                "start",
                "20:00",
                "place",
                "terenul din spatele școlii",
                "open_positions",
                List.of("gk"));
        assertThat(tool("organise_game", football)).isNull();
        assertThat(sender.last().body())
                .contains("la terenul din spatele școlii.")
                .endsWith("Oricine din Courtal poate cere un loc de: portar.");
        say("da");
        JsonNode open = ok(call(mara.token(), "GET", "/api/v1/open-games?sportId=football", null))
                .get("items")
                .get(0);
        assertThat(open.get("id").asString()).isEqualTo(theGame().get("id").asString());
        assertThat(open.get("publicPositions").get(0).get("positionId").asString())
                .isEqualTo("gk");
    }

    @Test
    void theCourtIsBookedMovedAndCancelledWithTheGame() throws Exception {
        assertThat(tool("organise_game", singles("book_court", true))).isNull();
        assertThat(sender.last().body()).contains("Rezerv și terenul: 150 de lei, plătești la bază.");
        assertThat(courts()).isZero();
        say("da");
        JsonNode game = theGame();
        assertThat(game.get("courtBooking").get("courtName").asString()).isEqualTo("Teren 1");
        assertThat(courts()).isEqualTo(1);

        // The only court is taken now, and the bot says when it is free.
        assertThat(tool("organise_game", singles("book_court", true)))
                .contains("No court is free then for 90 minutes")
                .contains("10:00");

        String id = game.get("id").asString();
        assertThat(tool("change_game", Map.of("game_id", id, "start", "18:00"))).isNull();
        assertThat(sender.last().body()).contains("18:00-19:30").contains("Mut și terenul: 150 de lei.");
        assertThat(say("da")).isEqualTo("Gata, am schimbat jocul.");
        assertThat(theGame().get("startsAt"))
                .isEqualTo(theGame().get("courtBooking").get("startsAt"));
        assertThat(theGame().get("startsAt").asString())
                .isNotEqualTo(game.get("startsAt").asString());

        assertThat(tool("cancel_game", Map.of("game_id", id))).contains("whether to cancel the court too");
        assertThat(tool("cancel_game", Map.of("game_id", id, "cancel_court", true)))
                .isNull();
        assertThat(sender.last().body()).startsWith("Anulez jocul acesta? ").endsWith("Anulez și terenul.");
        assertThat(say("da")).isEqualTo("Gata, am anulat jocul și terenul.");
        assertThat(myGames()).isEmpty();
        assertThat(courts()).isZero();
    }

    @Test
    void cancellingAGameThatRepeatsAsksAboutTheLaterOnes() throws Exception {
        assertThat(tool("organise_game", singles("book_court", false))).isNull();
        say("da");
        String id = theGame().get("id").asString();
        jdbc.update("""
                INSERT INTO game_series (id, organiser_id, repeat, status, next_day, start_time, template,
                                         created_at, updated_at)
                VALUES (?, (SELECT organiser_id FROM games WHERE id = ?::uuid), 'weekly', 'active',
                        CURRENT_DATE + 8, '19:00',
                        '{"positionsEnabled": false, "openToEveryone": false, "lengthMinutes": 90}', now(), now())
                """, SERIES, id);
        jdbc.update("UPDATE games SET series_id = ?, repeat = 'weekly' WHERE id = ?::uuid", SERIES, id);

        assertThat(tool("cancel_game", Map.of("game_id", id))).contains("only this one or the later ones");
        assertThat(tool("cancel_game", Map.of("game_id", id, "end_series", true)))
                .isNull();
        assertThat(sender.last().body()).endsWith("Se opresc și jocurile următoare.");
        assertThat(say("da")).isEqualTo("Gata, am anulat jocul. Nu se mai adaugă alte jocuri.");
        assertThat(jdbc.queryForObject("SELECT status FROM game_series WHERE id = ?", String.class, SERIES))
                .isEqualTo("ended");
    }

    @Test
    void aCourtTakenBeforeTheYesLeavesNoGame() throws Exception {
        tool("organise_game", singles("book_court", true));
        calendar.book(
                venue,
                new VenueCalendar.NewBooking(
                        "tennis",
                        tomorrow.atTime(19, 0).atZone(Texts.ZONE).toInstant(),
                        60,
                        "Altcineva",
                        "+40700000009"),
                UUID.randomUUID());
        assertThat(say("da")).startsWith("Nu a mers: ora sau prețul terenului tocmai s-a schimbat.");
        assertThat(myGames()).isEmpty();
    }

    @Test
    void aGameIsPlayedOnTheCourtThePlayerAlreadyBooked() throws Exception {
        calendar.book(
                venue,
                new VenueCalendar.NewBooking(
                        "tennis", tomorrow.atTime(19, 0).atZone(Texts.ZONE).toInstant(), 60, "Andrei", "+" + ANDREI),
                UUID.randomUUID());
        assertThat(tool("organise_game", singles("length_minutes", 60))).isNull();
        assertThat(sender.last().body()).contains("Pe terenul rezervat de tine: Teren 1.");
        say("da");
        assertThat(theGame().get("courtBooking").get("courtName").asString()).isEqualTo("Teren 1");
        assertThat(courts()).isEqualTo(1);
    }

    @Test
    void aChangeKeepsWhatWasNotSaidAndWhoJoined() throws Exception {
        JsonNode made = create(andrei, football(tomorrow, "18:00", true, "mid"));
        ok(joinByLink(mara, made, "mid"));
        String id = made.get("id").asString();
        assertThat(tool("change_game", Map.of("game_id", id))).contains("Nothing would change");
        assertThat(tool("change_game", Map.of("game_id", id, "start", "20:00"))).isNull();
        say("da");
        JsonNode now = theGame();
        assertThat(ok(detail(mara, now)).get("myStatus").asString()).isEqualTo("accepted");
        assertThat(now.toString()).contains("\"firstName\":\"Vlad\"").contains("\"firstName\":\"Mara\"");
        assertThat(now.get("publicPositionIds")).isEqualTo(made.get("publicPositionIds"));
        assertThat(now.get("levelId")).isEqualTo(made.get("levelId"));
        assertThat(now.get("venue")).isEqualTo(made.get("venue"));
    }

    @Test
    void whatIsMissingOrWrongIsAskedFor() throws Exception {
        assertThat(tool("organise_game", singles("format", "simplu"))).contains("singles, doubles");
        assertThat(tool("organise_game", singles("day", today.minusDays(1).toString(), "book_court", false)))
                .contains("next 6 days");
        assertThat(tool("organise_game", singles("start", "ora 7"))).contains("HH:mm");
        assertThat(tool("organise_game", singles("start", "19:10", "book_court", false)))
                .contains("half hour");
        assertThat(tool("organise_game", singles("notes", "suna la 0722 123 456", "book_court", false)))
                .contains("Leave out phone numbers");
        // Someone else's game is not theirs to change or cancel.
        JsonNode hers = create(mara, football(tomorrow, "18:00", true, "mid"));
        for (String name : List.of("change_game", "cancel_game", "invite_message")) {
            assertThat(tool(name, Map.of("game_id", hers.get("id").asString(), "start", "20:00")))
                    .as(name)
                    .contains("not yours");
        }
        assertThat(chats.languageOf(ANDREI)).isNotNull();
    }
}
