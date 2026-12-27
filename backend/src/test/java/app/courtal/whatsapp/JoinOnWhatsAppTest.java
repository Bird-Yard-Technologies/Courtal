package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.ai.FakeBudget;
import app.courtal.game.GameTestSupport;
import app.courtal.game.SignUps;
import app.courtal.whatsapp.LanguageModel.Reply;
import app.courtal.whatsapp.LanguageModel.ToolCall;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Joining, leaving and answering requests on WhatsApp (COURTAL-285), with the app showing the same. Mara and Andrei
 * have linked numbers; the model's calls are scripted, everything after them is real.
 */
class JoinOnWhatsAppTest extends GameTestSupport {

    private static final String MARA = "40733000111";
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
    Texts texts;

    @Autowired
    SignUps signUps;

    private final AssistantTest.ScriptedModel model = new AssistantTest.ScriptedModel();
    private final BotTest.RecordingSender sender = new BotTest.RecordingSender();
    private Bot bot;
    private Person mara;
    private Person andrei;

    @BeforeEach
    void linked() throws Exception {
        andrei = person("andrei", "ro");
        mara = person("mara", "ro");
        jdbc.update("UPDATE users SET last_name = 'Secretescu'");
        links.link(links.newCode(mara.id()).code(), MARA);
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
    }

    @AfterEach
    void forget() {
        jdbc.update("DELETE FROM groups");
        jdbc.update("DELETE FROM whatsapp_chats");
        jdbc.update("DELETE FROM ai_links");
        jdbc.update("DELETE FROM ai_usage");
    }

    /** The model calls this tool, then says "Bine."; returns what the tool answered. */
    private String tool(String from, String name, Map<String, Object> in) {
        int before = model.answers.size();
        model.script.clear();
        model.then(new Reply("", List.of(new ToolCall("1", name, in)), false, 0))
                .then(new Reply("Bine.", List.of(), false, 0));
        write(from, "te rog");
        return model.answers.size() == before ? null : model.answers.getLast().content();
    }

    private BotTest.Sent write(String from, String text) {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), from, "X", text, null));
        return sender.last();
    }

    private BotTest.Sent tap(String from, String choice) {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), from, "X", "Da", choice));
        return sender.last();
    }

    private static String id(JsonNode node) {
        return node.get("id").asString();
    }

    private String inTheApp(Person who, JsonNode game) throws Exception {
        return ok(detail(who, game)).get("myStatus").asString();
    }

    private int lateCancels() {
        return jdbc.queryForObject(
                "SELECT count(*) FROM attendance_records WHERE user_id = ? AND attendance = 'late_cancel'",
                Integer.class,
                mara.id());
    }

    @Test
    void aRequestIsAcceptedByTheOrganiserAndThePlayerLeavesInTime() throws Exception {
        JsonNode game = create(andrei, singles(tomorrow, "19:00").put("lateCancelHours", 2));
        JsonNode open = json.readTree(tool(MARA, "open_games", Map.of("sport", "tennis")));
        assertThat(open.get(0).get("game_id").asString()).isEqualTo(id(game));
        tool(MARA, "ask_to_join", Map.of("game_id", id(game)));
        assertThat(inTheApp(mara, game)).isEqualTo("requested");
        assertThat(json.readTree(tool(MARA, "my_games", Map.of()))
                        .at("/in_or_waiting/0/player_is")
                        .asString())
                .isEqualTo("requested");

        assertThat(json.readTree(tool(ANDREI, "my_games", Map.of()))
                        .at("/organised_by_the_player/0/waiting_for_an_answer")
                        .asInt())
                .isEqualTo(1);
        String sheet = tool(ANDREI, "game_details", Map.of("game_id", id(game)));
        JsonNode request = json.readTree(sheet).at("/requests/0");
        assertThat(request.get("first_name").asString()).isEqualTo("Mara");
        assertThat(sheet)
                .doesNotContain("Secretescu")
                .doesNotContain("@example.com")
                .doesNotContain(MARA);
        tool(
                ANDREI,
                "answer_request",
                Map.of(
                        "game_id",
                        id(game),
                        "request_id",
                        request.get("request_id").asString(),
                        "accept",
                        true));
        assertThat(inTheApp(mara, game)).isEqualTo("accepted");

        // Leaving waits for a yes; a no leaves everything as it is.
        assertThat(tool(MARA, "leave_game", Map.of("game_id", id(game)))).isNull();
        assertThat(sender.last().body()).startsWith("Ieși din ").endsWith("?").doesNotContain("târziu");
        assertThat(write(MARA, "nu").body()).isEqualTo("Bine, nu am schimbat nimic.");
        assertThat(inTheApp(mara, game)).isEqualTo("accepted");

        tool(MARA, "leave_game", Map.of("game_id", id(game)));
        String yes = sender.last().choices().getFirst();
        assertThat(tap(MARA, yes).body()).isEqualTo("Gata, ai ieșit din joc.");
        assertThat(ok(detail(mara, game)).get("myStatus").isNull()).isTrue();
        assertThat(lateCancels()).isZero();
        assertThat(tap(MARA, yes).body()).startsWith("Întrebarea asta e veche.");
    }

    @Test
    void leavingLateIsSaidFirstAndCountsInTheAppToo() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "20:00", true, "fwd").put("lateCancelHours", 48));
        ok(joinByLink(mara, game, "fwd"));

        tool(MARA, "leave_game", Map.of("game_id", id(game)));
        assertThat(sender.last().body()).endsWith("? Dacă renunți acum, se consideră târziu.");
        // Agreed in other words, which only the model understands.
        model.script.clear();
        model.then(new Reply("", List.of(new ToolCall("1", "confirm_action", Map.of())), false, 0));
        assertThat(write(MARA, "da, ieși te rog").body()).isEqualTo("Gata, ai ieșit din joc.");
        assertThat(model.lastContext).contains("Waiting for the player's answer to: \"Ieși din ");

        assertThat(lateCancels()).isEqualTo(1);
        assertThat(ok(detail(andrei, game)).toString()).contains("\"leftLate\":true");
    }

    @Test
    void aRequestIsDeclinedOrTakenBack() throws Exception {
        JsonNode game = create(andrei, singles(tomorrow, "19:00"));
        tool(MARA, "ask_to_join", Map.of("game_id", id(game)));
        tool(MARA, "leave_game", Map.of("game_id", id(game)));
        assertThat(sender.last().body()).startsWith("Îți retrag cererea pentru ");
        assertThat(write(MARA, "da").body()).isEqualTo("Gata, ți-am retras cererea.");
        assertThat(ok(detail(andrei, game)).get("requests")).isEmpty();

        tool(MARA, "ask_to_join", Map.of("game_id", id(game)));
        String request = json.readTree(tool(ANDREI, "game_details", Map.of("game_id", id(game))))
                .at("/requests/0/request_id")
                .asString();
        // Only the organiser answers.
        tool(MARA, "answer_request", Map.of("game_id", id(game), "request_id", request, "accept", true));
        assertThat(model.answers.getLast().error()).isTrue();
        tool(ANDREI, "answer_request", Map.of("game_id", id(game), "request_id", request, "accept", false));
        assertThat(ok(detail(andrei, game)).get("requests")).isEmpty();
        assertThat(tool(MARA, "ask_to_join", Map.of("game_id", id(game)))).contains("already answered your request");

        // The organiser cannot leave their own game, and a stranger has nothing to leave.
        tool(ANDREI, "leave_game", Map.of("game_id", id(game)));
        assertThat(model.answers.getLast().error()).isTrue();
        tool(MARA, "leave_game", Map.of("game_id", id(game)));
        assertThat(model.answers.getLast().error()).isTrue();
    }

    @Test
    void aGameOfAGroupIsSignedUpForAndDeclined() throws Exception {
        ObjectNode body = json.createObjectNode()
                .put("name", "Joi seara")
                .put("sportId", "tennis")
                .put("cityId", "cluj")
                .put("linkJoin", "instant");
        JsonNode group = ok(call(andrei.token(), "POST", "/api/v1/groups", body));
        ok(call(
                mara.token(),
                "POST",
                "/api/v1/group-invites/" + group.get("code").asString() + "/join",
                null));
        ObjectNode doubles = singles(tomorrow, "19:00")
                .put("formatId", "doubles")
                .put("openToEveryone", false)
                .put("linkJoin", "instant")
                .put("groupId", id(group));
        JsonNode game = create(andrei, doubles);
        jdbc.update("""
                UPDATE games SET sign_up_opens_at = now() - interval '1 minute',
                                 sign_up_closes_at = now() + interval '1 hour',
                                 sign_up_late_after = now() + interval '2 hours',
                                 sign_up_opened_at = NULL, sign_up_decided_at = NULL
                WHERE id = ?::uuid
                """, id(game));
        signUps.advanceDue();

        assertThat(tool(MARA, "my_games", Map.of())).contains("asked whether they come, no answer yet");
        tool(MARA, "answer_sign_up", Map.of("game_id", id(game), "coming", false));
        assertThat(inTheApp(mara, game)).isEqualTo("declined_week");
        JsonNode coming = json.readTree(tool(MARA, "answer_sign_up", Map.of("game_id", id(game), "coming", true)));
        assertThat(coming.get("player_is").asString()).isEqualTo(inTheApp(mara, game));
        assertThat(coming.get("player_is").asString()).isIn("accepted", "signed_up");
    }
}
