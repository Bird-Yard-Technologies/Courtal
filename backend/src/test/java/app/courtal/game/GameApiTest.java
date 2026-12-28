package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/** Organising, editing and cancelling games over HTTP, rule by rule. */
@TestPropertySource(properties = "courtal.web-url=https://courtal.test")
class GameApiTest extends IntegrationTest {

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    String andrei;
    String ioana;
    String ioanaId;
    LocalDate tomorrow = LocalDate.now(GameService.CLUJ).plusDays(1);

    @BeforeEach
    void people() throws Exception {
        andrei = signUp("andrei@example.com", "en").get("accessToken").asString();
        JsonNode io = signUp("ioana@example.com", "ro");
        ioana = io.get("accessToken").asString();
        ioanaId = io.get("user").get("id").asString();
        playedTogether();
    }

    /** Only people the organiser played with can be put into a game (COURTAL-366). */
    private void playedTogether() throws Exception {
        ObjectNode body = football();
        ((ArrayNode) body.get("namedPlayers")).remove(1);
        String played = created(body).get("id").asString();
        jdbc.update(
                "INSERT INTO memberships (id, game_id, user_id, role, status, source)"
                        + " VALUES (gen_random_uuid(), ?::uuid, ?::uuid, 'player', 'accepted', 'invite_link')",
                played,
                ioanaId);
        jdbc.update(
                "UPDATE games SET starts_at = now() - interval '3 days', status = 'finished' WHERE id = ?::uuid",
                played);
    }

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM games");
        jdbc.update("DELETE FROM users");
    }

    JsonNode signUp(String email, String language) throws Exception {
        return json.readTree(send(HttpRequest.newBuilder(url("/api/v1/auth/sign-up"))
                        .header("Content-Type", "application/json")
                        .header("Courtal-Session", "body")
                        .POST(HttpRequest.BodyPublishers.ofString("{\"email\":\"" + email
                                + "\",\"password\":\"a-long-enough-secret\",\"language\":\"" + language + "\"}"))
                        .build())
                .body());
    }

    HttpResponse<String> call(String token, String method, String path, Object body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(url(path)).header("Authorization", "Bearer " + token);
        if (body != null) {
            b.header("Content-Type", "application/json");
        }
        return send(b.method(
                        method,
                        body == null
                                ? HttpRequest.BodyPublishers.noBody()
                                : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                .build());
    }

    /** The screenshots' game: Football 6v6 at Făget, tomorrow at 19:00, Vlad as a defender and Ioana up front. */
    ObjectNode football() {
        ObjectNode g = json.createObjectNode();
        g.put("sportId", "football")
                .put("formatId", "6v6")
                .put("positionsEnabled", true)
                .put("levelId", "int");
        g.put("cityId", "cluj").put("venueId", "faget").putNull("customVenueName");
        g.put("court", "have").put("day", tomorrow.toString()).put("startTime", "19:00");
        g.putArray("candidateDays");
        g.putArray("timeWindowIds");
        g.put("lengthMinutes", 90).put("repeat", "once").put("openToEveryone", false);
        g.putArray("publicPositionIds");
        g.put("linkJoin", "instant").put("organiserPositionId", "gk");
        ArrayNode named = g.putArray("namedPlayers");
        named.addObject().put("positionId", "def").put("name", "Vlad");
        named.addObject().put("positionId", "fwd").put("userId", ioanaId);
        return g;
    }

    JsonNode created(ObjectNode body) throws Exception {
        HttpResponse<String> r = call(andrei, "POST", "/api/v1/games", body);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }

    void assertField(HttpResponse<String> r, String field) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(400);
        assertThat(json.readTree(r.body()).get("errors").get(0).get("field").asString())
                .as(r.body())
                .isEqualTo(field);
    }

    Map<String, JsonNode> rows(JsonNode game) {
        Map<String, JsonNode> rows = new HashMap<>();
        game.get("roster")
                .forEach(r -> rows.put(
                        r.get("positionId").isNull() ? "" : r.get("positionId").asString(), r));
        return rows;
    }

    @Test
    void organisesTheGameFromTheScreenshots() throws Exception {
        HttpResponse<String> r = call(andrei, "POST", "/api/v1/games", football());
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        JsonNode game = json.readTree(r.body());
        assertThat(r.headers().firstValue("Location"))
                .hasValue("/api/v1/games/" + game.get("id").asString());

        assertThat(game.get("code").asString()).matches("[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}");
        assertThat(game.get("inviteLink").asString())
                .isEqualTo("https://courtal.test/g/" + game.get("code").asString());
        assertThat(game.get("title").asString()).isEqualTo("Football 6v6");
        assertThat(game.get("venue").get("name").asString()).isEqualTo("Făget Sport Arena");
        assertThat(game.get("status").asString()).isEqualTo("scheduled");
        String expectedStart = ZonedDateTime.of(tomorrow.atTime(19, 0), GameService.CLUJ)
                .toInstant()
                .toString();
        assertThat(game.get("startsAt").asString()).isEqualTo(expectedStart);

        Map<String, JsonNode> rows = rows(game);
        assertThat(rows.keySet()).containsExactlyInAnyOrder("gk", "def", "mid", "fwd");
        assertThat(rows.get("gk").get("filled").asInt()).isEqualTo(1);
        assertThat(rows.get("gk").get("total").asInt()).isEqualTo(2);
        assertThat(rows.get("gk").get("players").get(0).get("organiser").asBoolean())
                .isTrue();
        assertThat(rows.get("def").get("players").get(0).get("firstName").asString())
                .isEqualTo("Vlad");
        assertThat(rows.get("def").get("players").get(0).get("guest").asBoolean())
                .isTrue();
        assertThat(rows.get("fwd").get("players").get(0).get("firstName").asString())
                .isEqualTo("Ioana");
        assertThat(rows.get("mid").get("filled").asInt()).isZero();
        assertThat(game.get("spotsOpen").asInt()).isEqualTo(9);
        assertThat(r.body()).doesNotContain("@example.com");

        // The organiser reads it back; to anyone else it does not exist.
        assertThat(call(andrei, "GET", "/api/v1/games/" + game.get("id").asString(), null)
                        .statusCode())
                .isEqualTo(200);
        HttpResponse<String> other =
                call(ioana, "GET", "/api/v1/games/" + game.get("id").asString(), null);
        assertThat(other.statusCode()).isEqualTo(404);
        assertThat(other.body()).contains("https://courtal.app/problems/game-not-found");
    }

    @Test
    void theTitleIsInTheOrganisersLanguage() throws Exception {
        ObjectNode body = football();
        ((ArrayNode) body.get("namedPlayers")).remove(1);
        JsonNode game = json.readTree(call(ioana, "POST", "/api/v1/games", body).body());
        assertThat(game.get("title").asString()).isEqualTo("Fotbal 6v6");
    }

    @Test
    void theVenueMustHostTheSportOrBeTyped() throws Exception {
        assertField(call(andrei, "POST", "/api/v1/games", football().put("venueId", "clujana")), "venueId");
        assertField(call(andrei, "POST", "/api/v1/games", football().put("customVenueName", "Baza mea")), "venueId");
        assertField(
                call(
                        andrei,
                        "POST",
                        "/api/v1/games",
                        football().putNull("venueId").putNull("customVenueName")),
                "venueId");

        JsonNode typed = created(football().putNull("venueId").put("customVenueName", "  Terenul din parc "));
        assertThat(typed.get("venue").get("id").isNull()).isTrue();
        assertThat(typed.get("venue").get("name").asString()).isEqualTo("Terenul din parc");
    }

    @Test
    void timesFollowTheRules() throws Exception {
        assertField(call(andrei, "POST", "/api/v1/games", football().put("startTime", "05:30")), "startTime");
        assertField(call(andrei, "POST", "/api/v1/games", football().put("startTime", "19:15")), "startTime");
        assertField(
                call(
                        andrei,
                        "POST",
                        "/api/v1/games",
                        football().put("day", tomorrow.plusDays(7).toString())),
                "day");
        assertField(
                call(
                        andrei,
                        "POST",
                        "/api/v1/games",
                        football().put("day", tomorrow.minusDays(2).toString())),
                "day");
        assertThat(call(andrei, "POST", "/api/v1/games", football().put("lengthMinutes", 45))
                        .statusCode())
                .isEqualTo(400);
        assertThat(created(football().put("startTime", "23:30").put("lengthMinutes", 60))
                        .get("lengthMinutes")
                        .asInt())
                .isEqualTo(60);
    }

    @Test
    void positionsOnlyForFormatsThatHaveThem() throws Exception {
        ObjectNode tennis = football();
        tennis.put("sportId", "tennis").put("formatId", "singles").put("venueId", "clujana");
        tennis.putNull("organiserPositionId");
        tennis.putArray("namedPlayers");
        assertField(call(andrei, "POST", "/api/v1/games", tennis), "positionsEnabled");

        JsonNode generic = created(tennis.put("positionsEnabled", false));
        assertThat(generic.get("roster")).hasSize(1);
        assertThat(generic.get("roster").get(0).get("positionId").isNull()).isTrue();
        assertThat(generic.get("roster").get(0).get("total").asInt()).isEqualTo(2);
        assertThat(generic.get("spotsOpen").asInt()).isEqualTo(1);

        // Football with positions off: one row of 12 generic spots.
        ObjectNode off = football().put("positionsEnabled", false);
        off.putNull("organiserPositionId");
        ((ObjectNode) off.get("namedPlayers").get(0)).putNull("positionId");
        ((ObjectNode) off.get("namedPlayers").get(1)).putNull("positionId");
        JsonNode game = created(off);
        assertThat(game.get("roster").get(0).get("total").asInt()).isEqualTo(12);
        assertThat(game.get("roster").get(0).get("filled").asInt()).isEqualTo(3);
    }

    @Test
    void namedPlayersMustFit() throws Exception {
        ObjectNode full = football();
        ArrayNode named = full.putArray("namedPlayers");
        named.addObject().put("positionId", "gk").put("name", "Radu"); // organiser + Radu fill both goalkeepers
        named.addObject().put("positionId", "gk").put("name", "Mihai");
        assertField(call(andrei, "POST", "/api/v1/games", full), "namedPlayers[1].positionId");

        ObjectNode both = football();
        ((ObjectNode) both.get("namedPlayers").get(0)).put("userId", ioanaId);
        assertField(call(andrei, "POST", "/api/v1/games", both), "namedPlayers[0].name");

        ObjectNode unknown = football();
        ((ObjectNode) unknown.get("namedPlayers").get(1))
                .put("userId", UUID.randomUUID().toString());
        assertField(call(andrei, "POST", "/api/v1/games", unknown), "namedPlayers[1].userId");

        ObjectNode badPosition = football();
        ((ObjectNode) badPosition.get("namedPlayers").get(0)).put("positionId", "setter");
        assertField(call(andrei, "POST", "/api/v1/games", badPosition), "namedPlayers[0].positionId");
        ObjectNode phone = football();
        ((ObjectNode) phone.get("namedPlayers").get(0))
                .put("name", "Vlad 0722 123 456")
                .remove("userId");
        assertField(call(andrei, "POST", "/api/v1/games", phone), "namedPlayers[0].name");
    }

    @Test
    void findOneLaterUsesDaysAndTimeWindows() throws Exception {
        ObjectNode later = football().put("court", "find_later").putNull("day").putNull("startTime");
        later.putArray("candidateDays")
                .add(tomorrow.toString())
                .add(tomorrow.plusDays(1).toString());
        later.putArray("timeWindowIds").add("evening");

        JsonNode game = created(later);
        assertThat(game.get("court").asString()).isEqualTo("find_later");
        assertThat(game.get("startsAt").isNull()).isTrue();
        assertThat(game.get("candidateDays")).hasSize(2);
        assertThat(game.get("timeWindowIds").get(0).asString()).isEqualTo("evening");

        ObjectNode noDays = later.deepCopy();
        noDays.putArray("candidateDays");
        assertField(call(andrei, "POST", "/api/v1/games", noDays), "candidateDays");
        ObjectNode withTime = later.deepCopy().put("startTime", "19:00");
        assertField(call(andrei, "POST", "/api/v1/games", withTime), "day");
    }

    /** What the website sends for "Find one later": there is no court to name yet (COURTAL-315). */
    @Test
    void findOneLaterNeedsNoVenue() throws Exception {
        ObjectNode later = football()
                .put("court", "find_later")
                .putNull("day")
                .putNull("startTime")
                .putNull("venueId")
                .putNull("customVenueName");
        later.putArray("candidateDays").add(tomorrow.toString());
        later.putArray("timeWindowIds").add("evening");

        JsonNode game = created(later);
        String id = game.get("id").asString();
        assertThat(game.get("venue").get("name").asString()).isEmpty();
        assertThat(game.get("venue").path("id").isNull()
                        || game.get("venue").path("id").isMissingNode())
                .isTrue();

        // Everywhere it is read.
        for (String path : List.of(
                "/api/v1/games/" + id,
                "/api/v1/games/" + id + "/invite-message?language=ro",
                "/api/v1/me/games?role=organised",
                "/api/v1/public/invites/" + game.get("code").asString())) {
            HttpResponse<String> r = call(andrei, "GET", path, null);
            assertThat(r.statusCode()).as(path + " " + r.body()).isEqualTo(200);
            assertThat(r.body()).as(path).doesNotContain("\"null\"").doesNotContain("null,\"levelId");
        }

        // Once there is a court, it needs its name.
        ObjectNode found = later.deepCopy()
                .put("court", "have")
                .put("day", tomorrow.toString())
                .put("startTime", "19:00");
        found.putArray("candidateDays");
        found.putArray("timeWindowIds");
        assertField(call(andrei, "PUT", "/api/v1/games/" + id, found), "venueId");
        found.put("customVenueName", "Terenul din spate");
        assertThat(call(andrei, "PUT", "/api/v1/games/" + id, found).statusCode())
                .isEqualTo(200);
    }

    @Test
    void openToEveryonePublishesOnlyTickedPositions() throws Exception {
        ObjectNode open = football().put("openToEveryone", true);
        open.putArray("publicPositionIds").add("def").add("mid");
        JsonNode game = created(open);
        assertThat(game.get("openToEveryone").asBoolean()).isTrue();
        assertThat(game.get("publicPositionIds")).hasSize(2);
        assertThat(jdbc.queryForObject(
                        "SELECT visibility FROM games WHERE id = ?::uuid",
                        String.class,
                        game.get("id").asString()))
                .isEqualTo("open");

        ObjectNode none = football().put("openToEveryone", true);
        assertField(call(andrei, "POST", "/api/v1/games", none), "publicPositionIds");
        ObjectNode notOpen = football();
        notOpen.putArray("publicPositionIds").add("def");
        assertField(call(andrei, "POST", "/api/v1/games", notOpen), "publicPositionIds");
    }

    @Test
    void editingRecordsTheChangesAndOnlyTheOrganiserMayEdit() throws Exception {
        JsonNode game = created(football());
        String path = "/api/v1/games/" + game.get("id").asString();

        HttpResponse<String> edited = call(
                andrei,
                "PUT",
                path,
                football().put("startTime", "20:00").put("venueId", "unirea").put("linkJoin", "approval"));
        assertThat(edited.statusCode()).as(edited.body()).isEqualTo(200);
        JsonNode after = json.readTree(edited.body());
        assertThat(after.get("venue").get("id").asString()).isEqualTo("unirea");
        assertThat(after.get("linkJoin").asString()).isEqualTo("approval");
        assertThat(after.get("code").asString()).isEqualTo(game.get("code").asString());
        assertThat(after.get("spotsOpen").asInt()).isEqualTo(9);

        String changes =
                jdbc.queryForObject("SELECT changes::text FROM game_changes WHERE kind = 'edited'", String.class);
        assertThat(changes)
                .contains("startsAt")
                .contains("venue")
                .contains("linkJoin")
                .doesNotContain("level");

        assertThat(call(ioana, "PUT", path, football()).statusCode()).isEqualTo(404);
        assertThat(call(ioana, "POST", path + "/cancel", null).statusCode()).isEqualTo(404);
    }

    @Test
    void anEditCannotPushOutPlayersWhoJoinedThemselves() throws Exception {
        JsonNode game = created(football());
        String id = game.get("id").asString();
        // Someone joined from the invite link as a midfielder.
        JsonNode mihai = signUp("mihai@example.com", "en");
        jdbc.update(
                "INSERT INTO memberships (id, game_id, user_id, position_id, role, status, source)"
                        + " VALUES (?, ?::uuid, ?::uuid, 'mid', 'player', 'accepted', 'invite_link')",
                UUID.randomUUID(),
                id,
                mihai.get("user").get("id").asString());

        // Football 5v5 has no midfielders.
        ObjectNode fiveASide = football().put("formatId", "5v5");
        HttpResponse<String> refused = call(andrei, "PUT", "/api/v1/games/" + id, fiveASide);
        assertThat(refused.statusCode()).as(refused.body()).isEqualTo(409);
        assertThat(refused.body()).contains("https://courtal.app/problems/spot-taken");

        // Another time is fine. They stay, and the organiser's app can tell them from the friends it has to send.
        HttpResponse<String> later =
                call(andrei, "PUT", "/api/v1/games/" + id, football().put("startTime", "20:00"));
        assertThat(later.statusCode()).as(later.body()).isEqualTo(200);
        List<String> joined = new ArrayList<>();
        List<String> others = new ArrayList<>();
        for (JsonNode row : json.readTree(later.body()).get("roster")) {
            for (JsonNode p : row.get("players")) {
                (p.get("joined").asBoolean() ? joined : others)
                        .add(p.get("firstName").asString().toLowerCase());
            }
        }
        assertThat(joined).containsExactly("mihai");
        assertThat(others).doesNotContain("mihai").isNotEmpty();

        // Turning positions off keeps everyone, in one row.
        ObjectNode off = football().put("positionsEnabled", false);
        off.putNull("organiserPositionId");
        ((ObjectNode) off.get("namedPlayers").get(0)).putNull("positionId");
        ((ObjectNode) off.get("namedPlayers").get(1)).putNull("positionId");
        JsonNode offGame =
                json.readTree(call(andrei, "PUT", "/api/v1/games/" + id, off).body());
        assertThat(offGame.get("roster").get(0).get("filled").asInt()).isEqualTo(4);
    }

    @Test
    void cancellingIsFinalAndRecorded() throws Exception {
        JsonNode game = created(football());
        String path = "/api/v1/games/" + game.get("id").asString();

        JsonNode cancelled =
                json.readTree(call(andrei, "POST", path + "/cancel", null).body());
        assertThat(cancelled.get("status").asString()).isEqualTo("cancelled");
        assertThat(call(andrei, "POST", path + "/cancel", null).statusCode()).isEqualTo(200);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM game_changes WHERE kind = 'cancelled'", Integer.class))
                .isEqualTo(1);

        HttpResponse<String> edit = call(andrei, "PUT", path, football());
        assertThat(edit.statusCode()).isEqualTo(409);
        assertThat(edit.body()).contains("https://courtal.app/problems/game-cancelled");
    }

    @Test
    void theInviteMessageFollowsTheGameInBothLanguages() throws Exception {
        JsonNode game = created(football());
        String path = "/api/v1/games/" + game.get("id").asString() + "/invite-message";

        HttpResponse<String> ro = call(andrei, "GET", path + "?language=ro", null);
        assertThat(ro.statusCode()).as(ro.body()).isEqualTo(200);
        JsonNode message = json.readTree(ro.body());
        assertThat(message.get("language").asString()).isEqualTo("ro");
        assertThat(message.get("link").asString())
                .isEqualTo(game.get("inviteLink").asString());
        assertThat(message.get("text").asString())
                .isEqualTo("Fotbal 6v6, mâine la 19:00. Cine vine?\nLa Făget Sport Arena, nivel mediu.\n"
                        + "Lipsesc 1 portar, 3 fundași, 2 mijlocași și 3 atacanți.\n"
                        + "Intră aici: courtal.test/g/" + game.get("code").asString());

        JsonNode en =
                json.readTree(call(andrei, "GET", path + "?language=en", null).body());
        assertThat(en.get("text").asString()).startsWith("Football 6v6, tomorrow at 19:00. Who's in?");

        assertThat(call(ioana, "GET", path + "?language=ro", null).statusCode()).isEqualTo(404);
    }

    @Test
    void needsASignedInUser() throws Exception {
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/games"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(football())))
                .build());
        assertThat(r.statusCode()).isEqualTo(401);
    }
}
