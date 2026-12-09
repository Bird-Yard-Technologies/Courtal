package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/** People, games and calls for the game tests. Everything is deleted after each test. */
public abstract class GameTestSupport extends IntegrationTest {

    @Autowired
    protected JsonMapper json;

    @Autowired
    protected JdbcTemplate jdbc;

    @Autowired
    protected GameEventRecorder recorded;

    protected LocalDate today = LocalDate.now(GameService.CLUJ);
    protected LocalDate tomorrow = today.plusDays(1);

    /** Someone with an account: their token and id. */
    public record Person(String token, UUID id) {}

    @AfterEach
    void cleanUpGamesAndPeople() {
        jdbc.update("DELETE FROM games");
        jdbc.update("DELETE FROM users");
        recorded.clear();
    }

    /** Signs up {@code name@example.com}, with the capitalised name as first name. */
    protected Person person(String name, String language) throws Exception {
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/auth/sign-up"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString("{\"email\":\"" + name
                        + "@example.com\",\"password\":\"a-long-enough-secret\",\"language\":\"" + language + "\"}"))
                .build());
        assertThat(r.statusCode()).as(r.body()).isBetween(200, 201);
        JsonNode body = json.readTree(r.body());
        String token = body.get("accessToken").asString();
        String first = name.substring(0, 1).toUpperCase() + name.substring(1);
        call(token, "PATCH", "/api/v1/me", json.createObjectNode().put("firstName", first));
        return new Person(token, UUID.fromString(body.get("user").get("id").asString()));
    }

    protected HttpResponse<String> call(String token, String method, String path, Object body) throws Exception {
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

    protected JsonNode ok(HttpResponse<String> r) {
        assertThat(r.statusCode()).as(r.body()).isBetween(200, 299);
        return r.body().isEmpty() ? null : json.readTree(r.body());
    }

    protected void assertProblem(HttpResponse<String> r, int status, String type) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(status);
        assertThat(json.readTree(r.body()).get("type").asString())
                .as(r.body())
                .isEqualTo("https://courtal.app/problems/" + type);
    }

    /** Football 6v6 at Făget: the organiser in goal, Vlad (by name) in defence. */
    protected ObjectNode football(LocalDate day, String time, boolean open, String... publicPositions) {
        ObjectNode g = json.createObjectNode();
        g.put("sportId", "football")
                .put("formatId", "6v6")
                .put("positionsEnabled", true)
                .put("levelId", "int");
        g.put("cityId", "cluj").put("venueId", "faget").putNull("customVenueName");
        g.put("court", "have").put("day", day.toString()).put("startTime", time);
        g.putArray("candidateDays");
        g.putArray("timeWindowIds");
        g.put("lengthMinutes", 90).put("repeat", "once").put("openToEveryone", open);
        ArrayNode pub = g.putArray("publicPositionIds");
        for (String p : publicPositions) {
            pub.add(p);
        }
        g.put("linkJoin", "instant").put("organiserPositionId", "gk");
        g.putArray("namedPlayers").addObject().put("positionId", "def").put("name", "Vlad");
        return g;
    }

    /** Tennis singles, open to everyone: two spots, no positions, the link needs approval. */
    protected ObjectNode singles(LocalDate day, String time, String... friends) {
        ObjectNode g = json.createObjectNode();
        g.put("sportId", "tennis")
                .put("formatId", "singles")
                .put("positionsEnabled", false)
                .put("levelId", "beg");
        g.put("cityId", "cluj").put("venueId", "clujana").putNull("customVenueName");
        g.put("court", "have").put("day", day.toString()).put("startTime", time);
        g.putArray("candidateDays");
        g.putArray("timeWindowIds");
        g.put("lengthMinutes", 60).put("repeat", "once").put("openToEveryone", true);
        g.putArray("publicPositionIds");
        g.put("linkJoin", "approval").putNull("organiserPositionId");
        ArrayNode named = g.putArray("namedPlayers");
        for (String f : friends) {
            named.addObject().putNull("positionId").put("name", f);
        }
        return g;
    }

    protected JsonNode create(Person organiser, ObjectNode body) throws Exception {
        HttpResponse<String> r = call(organiser.token(), "POST", "/api/v1/games", body);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }

    protected HttpResponse<String> ask(Person who, JsonNode game, String positionId) throws Exception {
        ObjectNode body = json.createObjectNode();
        if (positionId == null) {
            body.putNull("positionId");
        } else {
            body.put("positionId", positionId);
        }
        return call(who.token(), "POST", "/api/v1/games/" + game.get("id").asString() + "/join-requests", body);
    }

    protected HttpResponse<String> joinByLink(Person who, JsonNode game, String positionId) throws Exception {
        ObjectNode body = json.createObjectNode();
        if (positionId == null) {
            body.putNull("positionId");
        } else {
            body.put("positionId", positionId);
        }
        return call(who.token(), "POST", "/api/v1/invites/" + game.get("code").asString() + "/join", body);
    }

    protected HttpResponse<String> detail(Person who, JsonNode game) throws Exception {
        return call(who.token(), "GET", "/api/v1/games/" + game.get("id").asString() + "/detail", null);
    }

    protected HttpResponse<String> act(Person who, JsonNode game, String membershipId, String action) throws Exception {
        return call(
                who.token(),
                "POST",
                "/api/v1/games/" + game.get("id").asString() + "/members/" + membershipId + "/" + action,
                null);
    }

    protected HttpResponse<String> leave(Person who, JsonNode game) throws Exception {
        return call(who.token(), "DELETE", "/api/v1/games/" + game.get("id").asString() + "/my-spot", null);
    }

    protected void moveToThePast(JsonNode game) {
        jdbc.update(
                "UPDATE games SET starts_at = now() - interval '3 hours' WHERE id = ?::uuid",
                game.get("id").asString());
    }
}
