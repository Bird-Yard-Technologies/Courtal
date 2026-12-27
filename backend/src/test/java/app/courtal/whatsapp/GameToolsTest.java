package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.ai.FakeBudget;
import app.courtal.game.GameTestSupport;
import app.courtal.whatsapp.LanguageModel.Reply;
import app.courtal.whatsapp.LanguageModel.ToolCall;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Games on WhatsApp do what the app does, for the account the number is linked to (COURTAL-283). */
class GameToolsTest extends GameTestSupport {

    private static final String PHONE = "40733000111";

    @Autowired
    GameTools tools;

    @Autowired
    WhatsAppLinks links;

    @Autowired
    InAppCalendar calendar;

    @Autowired
    Texts texts;

    private Person mara;
    private Person andrei;
    private final Chat chat = new Chat(PHONE, "ro", false);

    @BeforeEach
    void linked() throws Exception {
        andrei = person("andrei", "ro");
        mara = person("mara", "ro");
        jdbc.update("UPDATE users SET last_name = 'Secretescu'");
        links.link(links.newCode(mara.id()).code(), PHONE);
    }

    @AfterEach
    void forget() {
        jdbc.update("DELETE FROM ai_links");
        jdbc.update("DELETE FROM ai_usage");
    }

    private JsonNode run(String tool, Map<String, Object> in) {
        return json.readTree(tools.run(mara.id(), chat, tool, in));
    }

    private Map<String, Object> tomorrowEvening() {
        return Map.of("sport", "tennis", "days", List.of(tomorrow.toString()), "times_of_day", List.of("evening"));
    }

    private JsonNode inTheApp(String path) throws Exception {
        return ok(call(mara.token(), "GET", "/api/v1/me/match-requests" + path, null));
    }

    private static List<String> ids(JsonNode items, String... path) {
        List<String> out = new ArrayList<>();
        items.forEach(i -> {
            JsonNode at = i;
            for (String p : path) {
                at = at.path(p);
            }
            out.add(at.asString());
        });
        return out;
    }

    @Test
    void theSameRequestFindsTheSameGamesInTheAppAndOnWhatsApp() throws Exception {
        JsonNode later = create(andrei, singles(tomorrow, "20:00"));
        JsonNode first = create(andrei, singles(tomorrow, "19:00"));
        create(andrei, singles(tomorrow, "10:00"));
        create(andrei, football(tomorrow, "19:00", true, "mid"));

        JsonNode found = run("find_match", tomorrowEvening());

        assertThat(ids(found.get("games"), "game_id"))
                .containsExactly(first.get("id").asString(), later.get("id").asString());
        String id = found.get("request_id").asString();
        assertThat(ids(inTheApp("/" + id + "/matches").get("items"), "game", "id"))
                .isEqualTo(ids(found.get("games"), "game_id"));

        // The same search sent from the app is the request already open.
        ObjectNode same = json.createObjectNode();
        same.put("sportId", "tennis").put("cityId", "cluj").put("distanceKm", 5).putNull("near");
        same.putArray("days").add(tomorrow.toString());
        same.put("perDay", false).putArray("timeWindowIds").add("evening");
        same.putArray("hoursByDay");
        assertThat(ok(call(mara.token(), "POST", "/api/v1/me/match-requests", same))
                        .get("id")
                        .asString())
                .isEqualTo(id);
        JsonNode card = found.get("games").get(0);
        assertThat(card.get("hours").asString()).isEqualTo("19:00-20:00");
        assertThat(card.get("players").asString()).isEqualTo("1 of 2");
        assertThat(card.get("organiser").asString()).isEqualTo("Andrei");
        assertThat(found.toString()).doesNotContain("Secretescu").doesNotContain("@example.com");
    }

    @Test
    void aRequestIsSeenChangedToHoursAndCancelled() throws Exception {
        JsonNode game = create(andrei, singles(tomorrow, "10:00"));
        String id = run("find_match", tomorrowEvening()).get("request_id").asString();
        assertThat(run("my_match_requests", Map.of()).get(0).get("games")).isEmpty();

        JsonNode changed = run(
                "find_match",
                Map.of(
                        "request_id",
                        id,
                        "sport",
                        "tennis",
                        "days",
                        List.of(tomorrow.toString()),
                        "from_hour",
                        9,
                        "to_hour",
                        11));

        assertThat(changed.get("request_id").asString()).isEqualTo(id);
        assertThat(ids(changed.get("games"), "game_id"))
                .containsExactly(game.get("id").asString());
        assertThat(inTheApp("/" + id).get("perDay").asBoolean()).isTrue();

        tools.run(mara.id(), chat, "cancel_match_request", Map.of("request_id", id));
        assertThat(inTheApp("").get("items")).isEmpty();
        assertThat(tools.run(mara.id(), chat, "my_match_requests", Map.of())).contains("no open request");
    }

    @Test
    void aSpotIsAskedForByTheRulesOfTheApp() throws Exception {
        ObjectNode open = football(tomorrow, "19:00", true, "mid");
        // Mara has no football level: only games for beginners fit, and the bot can say so.
        JsonNode game = create(andrei, open.put("levelId", "beg"));
        String id = game.get("id").asString();
        JsonNode found = run("find_match", Map.of("sport", "football", "days", List.of(tomorrow.toString())));
        assertThat(found.get("level").asString()).contains("only games for beginners fit");
        JsonNode card = found.get("games").get(0);
        assertThat(card.get("free_positions").get(0).get("position_id").asString())
                .isEqualTo("mid");
        assertThat(card.get("free_positions").get(0).get("name").asString()).isNotBlank();

        assertThatThrownBy(() -> tools.run(mara.id(), chat, "ask_to_join", Map.of("game_id", id)))
                .isInstanceOf(Assistant.Refused.class)
                .hasMessage("Pick a position.");
        tools.run(mara.id(), chat, "ask_to_join", Map.of("game_id", id, "position_id", "mid"));

        assertThat(ok(detail(mara, game)).get("myStatus").asString()).isEqualTo("requested");
        assertThat(ids(ok(detail(andrei, game)).get("requests"), "player", "firstName"))
                .containsExactly("Mara");
        assertThatThrownBy(() -> tools.run(mara.id(), chat, "ask_to_join", Map.of("game_id", id, "position_id", "mid")))
                .hasMessageContaining("already in this game");

        // A private game does not exist for someone who guesses its id.
        JsonNode closed = create(andrei, football(tomorrow, "21:00", false));
        assertThatThrownBy(() -> tools.run(
                        mara.id(),
                        chat,
                        "ask_to_join",
                        Map.of("game_id", closed.get("id").asString(), "position_id", "mid")))
                .hasMessageContaining("does not exist");
    }

    @Test
    void aTownIsFoundByItsNameAndIsNotListedToTheModel() {
        assertThat(GameTools.city(jdbc, "cluj napoca".replace(' ', '-'))).isEqualTo("cluj");
        assertThat(GameTools.city(jdbc, " BUCURESTI ")).isEqualTo(GameTools.city(jdbc, "Bucharest"));
        String shared = jdbc.queryForObject(
                "SELECT name_ro FROM cities GROUP BY name_ro HAVING count(*) > 1 ORDER BY name_ro LIMIT 1",
                String.class);
        assertThatThrownBy(() -> GameTools.city(jdbc, shared))
                .isInstanceOf(Assistant.Refused.class)
                .hasMessageContaining("which county");
        String one = jdbc.queryForObject("SELECT min(id) FROM cities WHERE name_ro = ?", String.class, shared);
        assertThat(GameTools.city(jdbc, one)).isEqualTo(one);
        assertThat(tools.context(chat, java.util.Optional.of(mara.id())))
                .contains("City: Cluj-Napoca.")
                .hasSizeLessThan(600);
    }

    @Test
    void whatCannotBeSearchedIsExplained() {
        for (Map<String, Object> wrong : List.<Map<String, Object>>of(
                Map.of("sport", "chess", "days", List.of(tomorrow.toString())),
                Map.of("sport", "tennis", "days", List.of()),
                Map.of("sport", "tennis", "days", List.of("mâine")),
                Map.of("sport", "tennis", "days", List.of(today.plusDays(7).toString())),
                Map.of("sport", "tennis", "days", List.of(tomorrow.toString()), "times_of_day", List.of("night")),
                Map.of("sport", "tennis", "days", List.of(tomorrow.toString()), "from_hour", 23),
                Map.of("sport", "tennis", "days", List.of(tomorrow.toString()), "city", "Paris"),
                Map.of(
                        "sport",
                        "tennis",
                        "days",
                        List.of(tomorrow.toString()),
                        "request_id",
                        UUID.randomUUID().toString()))) {
            assertThatThrownBy(() -> tools.run(mara.id(), chat, "find_match", wrong))
                    .as(wrong.toString())
                    .isInstanceOf(Assistant.Refused.class);
        }
    }

    @Test
    void onlyALinkedAccountInGoodStandingHasGames() throws Exception {
        create(andrei, singles(tomorrow, "19:00"));
        AssistantTest.ScriptedModel model = new AssistantTest.ScriptedModel();
        Assistant assistant = new Assistant(model, calendar, texts, Clock.systemUTC(), json, new FakeBudget(), tools);
        Reply search = new Reply(
                "", List.of(new ToolCall("1", "find_match", new java.util.HashMap<>(tomorrowEvening()))), false, 0);
        IncomingMessage message = new IncomingMessage("wamid.1", PHONE, "Mara", "vreau tenis mâine seară", null);

        model.then(search).then(new Reply("Joacă Andrei la 19.", List.of(), false, 0));
        assertThat(assistant.handle(chat, message).text()).isEqualTo("Joacă Andrei la 19.");
        assertThat(model.answers.getLast().error()).isFalse();
        assertThat(model.lastContext).contains("Courtal account: linked. City: Cluj-Napoca.");

        // Not linked: told how, and the tool is not there even if the model tries.
        Chat stranger = new Chat("40733000222", "ro", false);
        model.then(search).then(new Reply("Îți trebuie un cont.", List.of(), false, 0));
        assistant.handle(stranger, message);
        assertThat(model.lastContext).contains("none linked").contains("/profile?sheet=whatsapp");
        assertThat(model.answers.getLast().error()).isTrue();

        jdbc.update("DELETE FROM whatsapp_links");
        assertThat(tools.account(PHONE)).isEmpty();
    }
}
