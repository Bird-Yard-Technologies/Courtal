package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/** "Open games near you": only open, scheduled, future games with a public spot left, filtered and paged. */
class OpenGamesApiTest extends IntegrationTest {

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    String andrei;
    String mara;
    LocalDate today = LocalDate.now(GameService.CLUJ);
    LocalDate tomorrow = today.plusDays(1);

    @BeforeEach
    void people() throws Exception {
        andrei = signUp("andrei@example.com", "en");
        mara = signUp("mara@example.com", "ro");
    }

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM games");
        jdbc.update("DELETE FROM users");
    }

    String signUp(String email, String language) throws Exception {
        String first = email.substring(0, 1).toUpperCase() + email.substring(1, email.indexOf('@'));
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/auth/sign-up"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString("{\"email\":\"" + email
                        + "\",\"password\":\"a-long-enough-secret\",\"language\":\"" + language + "\"}"))
                .build());
        String token = json.readTree(r.body()).get("accessToken").asString();
        call(token, "PATCH", "/api/v1/me", json.createObjectNode().put("firstName", first));
        return token;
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

    /** Football 6v6 at Făget: Andrei in goal, Vlad (by name) in defence. */
    ObjectNode football(LocalDate day, String time, boolean open, String... publicPositions) {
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

    /** Tennis singles: two spots, no positions. */
    ObjectNode singles(LocalDate day, String time, String... friends) {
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

    JsonNode create(String token, ObjectNode body) throws Exception {
        HttpResponse<String> r = call(token, "POST", "/api/v1/games", body);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }

    JsonNode list(String token, String query) throws Exception {
        HttpResponse<String> r = call(token, "GET", "/api/v1/open-games" + query, null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return json.readTree(r.body());
    }

    List<String> ids(JsonNode page) {
        List<String> ids = new ArrayList<>();
        page.get("items").forEach(i -> ids.add(i.get("id").asString()));
        return ids;
    }

    @Test
    void showsAnOpenGameAsACard() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));

        JsonNode page = list(mara, "");
        assertThat(ids(page)).containsExactly(game.get("id").asString());
        assertThat(page.get("nextCursor").isNull()).isTrue();
        JsonNode card = page.get("items").get(0);
        assertThat(card.get("title").asString()).isEqualTo("Fotbal 6v6");
        assertThat(card.get("sportId").asString()).isEqualTo("football");
        assertThat(card.get("formatId").asString()).isEqualTo("6v6");
        assertThat(card.get("venue").get("id").asString()).isEqualTo("faget");
        assertThat(card.get("venue").get("name").asString()).isEqualTo("Făget Sport Arena");
        assertThat(card.get("startsAt").asString())
                .isEqualTo(game.get("startsAt").asString());
        assertThat(card.get("lengthMinutes").asInt()).isEqualTo(90);
        assertThat(card.get("levelId").asString()).isEqualTo("int");
        assertThat(card.get("filled").asInt()).isEqualTo(2);
        assertThat(card.get("total").asInt()).isEqualTo(12);
        assertThat(card.get("organiserFirstName").asString()).isEqualTo("Andrei");
        assertThat(card.get("myStatus").isNull()).isTrue();
        assertThat(card.toString()).doesNotContain("andrei@example.com");
    }

    @Test
    void privateGamesNeverAppearAndMyOwnShowElsewhere() throws Exception {
        create(andrei, football(tomorrow, "19:00", false));
        JsonNode open = create(andrei, football(tomorrow, "20:00", true, "def"));

        assertThat(ids(list(mara, ""))).containsExactly(open.get("id").asString());
        assertThat(ids(list(andrei, ""))).isEmpty();
    }

    @Test
    void offersOnlyTheTickedPositionsThatHaveASpotLeft() throws Exception {
        ObjectNode body = football(tomorrow, "19:00", true, "gk", "def");
        // The second goalkeeper spot goes to a friend: goalkeepers are full, so only defence is offered.
        ((ArrayNode) body.get("namedPlayers"))
                .addObject()
                .put("positionId", "gk")
                .put("name", "Radu");
        create(andrei, body);

        JsonNode card = list(mara, "").get("items").get(0);
        JsonNode positions = card.get("publicPositions");
        assertThat(positions).hasSize(1);
        assertThat(positions.get(0).get("positionId").asString()).isEqualTo("def");
        assertThat(positions.get(0).get("open").asInt()).isEqualTo(3);
        assertThat(card.get("filled").asInt()).isEqualTo(3);
    }

    @Test
    void withPositionsOffEverySpotIsPublic() throws Exception {
        create(andrei, singles(tomorrow, "10:00"));

        JsonNode card = list(mara, "").get("items").get(0);
        assertThat(card.get("title").asString()).isEqualTo("Tenis simplu");
        assertThat(card.get("publicPositions")).hasSize(1);
        assertThat(card.get("publicPositions").get(0).get("positionId").isNull())
                .isTrue();
        assertThat(card.get("publicPositions").get(0).get("open").asInt()).isEqualTo(1);
    }

    @Test
    void leavesOutFullPastCancelledAndPositionlessGames() throws Exception {
        // Full: both singles spots taken.
        create(andrei, singles(tomorrow, "10:00", "Radu"));
        // The only public position is full.
        ObjectNode gkOnly = football(tomorrow, "11:00", true, "gk");
        ((ArrayNode) gkOnly.get("namedPlayers"))
                .addObject()
                .put("positionId", "gk")
                .put("name", "Radu");
        create(andrei, gkOnly);
        // Past.
        JsonNode past = create(andrei, football(tomorrow, "12:00", true, "def"));
        jdbc.update(
                "UPDATE games SET starts_at = now() - interval '1 hour' WHERE id = ?::uuid",
                past.get("id").asString());
        // Cancelled.
        JsonNode cancelled = create(andrei, football(tomorrow, "13:00", true, "def"));
        call(andrei, "POST", "/api/v1/games/" + cancelled.get("id").asString() + "/cancel", null);
        // "Find one later": no start time yet.
        ObjectNode later = singles(tomorrow, "10:00");
        later.putNull("day").putNull("startTime").put("court", "find_later");
        later.putArray("candidateDays").add(tomorrow.toString());
        later.putArray("timeWindowIds").add("evening");
        create(andrei, later);

        JsonNode still = create(andrei, football(tomorrow, "14:00", true, "def"));
        assertThat(ids(list(mara, ""))).containsExactly(still.get("id").asString());
    }

    @Test
    void filtersByCitySportAndDays() throws Exception {
        JsonNode footballTomorrow = create(andrei, football(tomorrow, "19:00", true, "def"));
        JsonNode tennisTomorrow = create(andrei, singles(tomorrow, "09:00"));
        JsonNode footballLater = create(andrei, football(today.plusDays(4), "19:00", true, "def"));
        ObjectNode elsewhere = singles(tomorrow, "08:00");
        elsewhere.put("cityId", "buc").putNull("venueId").put("customVenueName", "Parcul Herăstrău");
        create(andrei, elsewhere);

        assertThat(ids(list(mara, "")))
                .containsExactly(
                        tennisTomorrow.get("id").asString(),
                        footballTomorrow.get("id").asString(),
                        footballLater.get("id").asString());
        assertThat(ids(list(mara, "?sportId=football")))
                .containsExactly(
                        footballTomorrow.get("id").asString(),
                        footballLater.get("id").asString());
        assertThat(ids(list(mara, "?sportId=all&from=" + tomorrow + "&to=" + tomorrow)))
                .containsExactly(
                        tennisTomorrow.get("id").asString(),
                        footballTomorrow.get("id").asString());
        assertThat(ids(list(mara, "?from=" + today.plusDays(2))))
                .containsExactly(footballLater.get("id").asString());
        assertThat(list(mara, "?cityId=buc").get("items")).hasSize(1);
        assertThat(list(mara, "?cityId=bv").get("items")).isEmpty();

        assertThat(call(mara, "GET", "/api/v1/open-games?sportId=curling", null).statusCode())
                .isEqualTo(400);
        assertThat(call(mara, "GET", "/api/v1/open-games?cityId=paris", null).statusCode())
                .isEqualTo(400);
        assertThat(call(mara, "GET", "/api/v1/open-games?from=" + tomorrow + "&to=" + today, null)
                        .statusCode())
                .isEqualTo(400);
    }

    @Test
    void pagesThroughGamesInStartOrder() throws Exception {
        List<String> created = new ArrayList<>();
        for (String time : List.of("17:00", "18:00", "19:00", "20:00", "21:00")) {
            created.add(create(andrei, football(tomorrow, time, true, "def"))
                    .get("id")
                    .asString());
        }

        List<String> seen = new ArrayList<>();
        JsonNode page = list(mara, "?limit=2");
        seen.addAll(ids(page));
        assertThat(ids(page)).hasSize(2);
        while (!page.get("nextCursor").isNull()) {
            page = list(mara, "?limit=2&cursor=" + page.get("nextCursor").asString());
            seen.addAll(ids(page));
        }
        assertThat(seen).containsExactlyElementsOf(created);

        HttpResponse<String> bad = call(mara, "GET", "/api/v1/open-games?cursor=nonsense", null);
        assertThat(bad.statusCode()).isEqualTo(400);
        assertThat(bad.body()).contains("cursor");
        assertThat(call(mara, "GET", "/api/v1/open-games?limit=0", null).statusCode())
                .isEqualTo(400);
    }

    @Test
    void showsWhereIStand() throws Exception {
        JsonNode instant = create(andrei, football(tomorrow, "19:00", true, "def"));
        JsonNode approval = create(andrei, singles(tomorrow, "10:00"));
        HttpResponse<String> joined = call(
                mara,
                "POST",
                "/api/v1/invites/" + instant.get("code").asString() + "/join",
                json.createObjectNode().put("positionId", "def"));
        assertThat(joined.statusCode()).as(joined.body()).isEqualTo(200);
        HttpResponse<String> asked = call(
                mara,
                "POST",
                "/api/v1/invites/" + approval.get("code").asString() + "/join",
                json.createObjectNode().putNull("positionId"));
        assertThat(asked.statusCode()).as(asked.body()).isEqualTo(200);

        JsonNode page = list(mara, "");
        assertThat(page.get("items").get(0).get("myStatus").asString()).isEqualTo("requested");
        assertThat(page.get("items").get(1).get("myStatus").asString()).isEqualTo("accepted");
    }

    @Test
    void needsASignedInUser() throws Exception {
        assertThat(get("/api/v1/open-games").statusCode()).isEqualTo(401);
    }

    @Test
    void theQueryUsesTheOpenGamesIndexes() {
        // Thousands of games across cities, sports and weeks, most of them private.
        jdbc.update("""
                INSERT INTO games (id, organiser_id, sport_id, format_id, positions_enabled, level_id, city_id,
                                   custom_venue_name, court, starts_at, length_minutes, visibility,
                                   public_position_ids, link_join, invite_code)
                SELECT gen_random_uuid(), NULL, 'tennis', 'singles', false, 'beg',
                       (ARRAY['cluj', 'buc', 'bv', 'tm', 'iasi', 'bm'])[1 + i % 6], 'Court', 'have',
                       now() + (i % 60) * interval '1 day' + (i % 17) * interval '1 hour', 60,
                       CASE WHEN i % 5 = 0 THEN 'open' ELSE 'private' END, '{}', 'approval',
                       'T' || translate(upper(lpad(to_hex(i), 5, '0')), '01', 'XY')
                FROM generate_series(1, 20000) AS i
                """);
        jdbc.execute("ANALYZE games");
        String plan = String.join(
                "\n",
                jdbc.queryForList(
                        "EXPLAIN SELECT id FROM games g WHERE g.status = 'scheduled' AND g.visibility = 'open'"
                                + " AND g.city_id = 'cluj' AND g.starts_at > now()"
                                + " AND g.starts_at < now() + interval '7 days' ORDER BY g.starts_at, g.id LIMIT 21",
                        String.class));
        assertThat(plan).contains("games_open_by_city");
    }
}
