package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** The invite link: reading it as anyone, and joining with an account (decision D2). */
class InviteApiTest extends IntegrationTest {

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    String andrei;
    LocalDate tomorrow = LocalDate.now(GameService.CLUJ).plusDays(1);
    int people;

    @BeforeEach
    void organiser() throws Exception {
        andrei = token("andrei@example.com");
    }

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM games");
        jdbc.update("DELETE FROM users");
    }

    String token(String email) throws Exception {
        return json.readTree(send(HttpRequest.newBuilder(url("/api/v1/auth/sign-up"))
                                .header("Content-Type", "application/json")
                                .header("Courtal-Session", "body")
                                .POST(HttpRequest.BodyPublishers.ofString("{\"email\":\"" + email
                                        + "\",\"password\":\"a-long-enough-secret\",\"language\":\"en\"}"))
                                .build())
                        .body())
                .get("accessToken")
                .asString();
    }

    String newPlayer() throws Exception {
        return token("player" + (++people) + "@example.com");
    }

    ObjectNode football(String linkJoin) {
        ObjectNode g = json.createObjectNode();
        g.put("sportId", "football")
                .put("formatId", "6v6")
                .put("positionsEnabled", true)
                .put("levelId", "int");
        g.put("cityId", "cluj").put("venueId", "faget").put("court", "have");
        g.put("day", tomorrow.toString()).put("startTime", "19:00");
        g.putArray("candidateDays");
        g.putArray("timeWindowIds");
        g.put("lengthMinutes", 90).put("repeat", "once").put("openToEveryone", false);
        g.putArray("publicPositionIds");
        g.put("linkJoin", linkJoin).put("organiserPositionId", "gk");
        g.putArray("namedPlayers").addObject().put("positionId", "def").put("name", "Vlad Ionescu");
        return g;
    }

    JsonNode create(ObjectNode body) throws Exception {
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/games"))
                .header("Authorization", "Bearer " + andrei)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                .build());
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }

    HttpResponse<String> read(String code, String token, String language) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(url("/api/v1/public/invites/" + code));
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        if (language != null) {
            b.header("Accept-Language", language);
        }
        return send(b.GET().build());
    }

    HttpResponse<String> join(String code, String token, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(url("/api/v1/invites/" + code + "/join"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return send(b.POST(HttpRequest.BodyPublishers.ofString(body)).build());
    }

    /** The game sheet, as this person sees it. */
    JsonNode sheet(JsonNode game, String token) throws Exception {
        HttpResponse<String> r = send(
                HttpRequest.newBuilder(url("/api/v1/games/" + game.get("id").asString() + "/detail"))
                        .header("Authorization", "Bearer " + token)
                        .GET()
                        .build());
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return json.readTree(r.body());
    }

    int open(JsonNode invite, String position) {
        for (JsonNode p : invite.get("openPositions")) {
            if (position.equals(p.get("positionId").asString())) {
                return p.get("open").asInt();
            }
        }
        throw new AssertionError(position);
    }

    /** COURTAL-400. */
    @Test
    void onlyTheOrganiserSeesAFriendsWholeName() throws Exception {
        JsonNode game = create(football("instant"));
        String player = newPlayer();
        assertThat(join(game.get("code").asString(), player, "{\"positionId\":\"mid\"}")
                        .statusCode())
                .isEqualTo(200);
        assertThat(sheet(game, andrei).get("players").findValuesAsString("firstName"))
                .contains("Vlad Ionescu");
        assertThat(sheet(game, player).get("players").findValuesAsString("firstName"))
                .contains("Vlad")
                .doesNotContain("Vlad Ionescu");
    }

    @Test
    void anyoneCanReadTheInviteButOnlyFirstNames() throws Exception {
        String code = create(football("instant")).get("code").asString();

        HttpResponse<String> r = read(code.toLowerCase(), null, "ro-RO,ro;q=0.9");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        JsonNode invite = json.readTree(r.body());
        assertThat(invite.get("title").asString()).isEqualTo("Fotbal 6v6");
        assertThat(invite.get("organiserFirstName").asString()).isEqualTo("Andrei");
        assertThat(invite.get("venueName").asString()).isEqualTo("Făget Sport Arena");
        assertThat(invite.get("status").asString()).isEqualTo("scheduled");
        assertThat(invite.get("linkJoin").asString()).isEqualTo("instant");
        assertThat(open(invite, "gk")).isEqualTo(1);
        assertThat(open(invite, "def")).isEqualTo(3);
        assertThat(open(invite, "mid")).isEqualTo(2);
        assertThat(open(invite, "fwd")).isEqualTo(4);
        assertThat(invite.get("players").findValuesAsString("firstName")).containsExactly("Andrei", "Vlad");
        assertThat(r.body()).as("a friend's last name (COURTAL-400)").doesNotContain("Ionescu");
        assertThat(invite.get("myStatus").isNull()).isTrue();
        assertThat(invite.get("gameId").isNull()).isTrue();
        assertThat(r.body()).doesNotContain("@").doesNotContain("example.com").doesNotContain("userId");

        assertThat(json.readTree(read(code, null, "en").body()).get("title").asString())
                .isEqualTo("Football 6v6");
        assertThat(json.readTree(read(code, andrei, null).body())
                        .get("myStatus")
                        .asString())
                .isEqualTo("organiser");
        // An expired or broken token just means "signed out" here.
        assertThat(read(code, "not-a-token", null).statusCode()).isEqualTo(200);
        assertThat(read("bad!code", null, null).statusCode()).isEqualTo(400);
        HttpResponse<String> missing = read("ZZZZZZ", null, null);
        assertThat(missing.statusCode()).isEqualTo(404);
        assertThat(missing.body()).contains("https://courtal.app/problems/invite-not-found");
    }

    @Test
    void withInstantJoinTheFriendIsInStraightAway() throws Exception {
        String code = create(football("instant")).get("code").asString();
        String ioana = newPlayer();

        HttpResponse<String> r = join(code, ioana, "{\"positionId\":\"def\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(json.readTree(r.body()).get("status").asString()).isEqualTo("accepted");

        JsonNode invite = json.readTree(read(code, ioana, null).body());
        assertThat(invite.get("myStatus").asString()).isEqualTo("accepted");
        // Someone in the game can open it; everyone else only sees the invite.
        assertThat(invite.get("gameId").asString())
                .isEqualTo(json.readTree(r.body()).get("gameId").asString());
        assertThat(json.readTree(read(code, newPlayer(), null).body())
                        .get("gameId")
                        .isNull())
                .isTrue();
        assertThat(open(invite, "def")).isEqualTo(2);

        HttpResponse<String> twice = join(code, ioana, "{\"positionId\":\"mid\"}");
        assertThat(twice.statusCode()).isEqualTo(409);
        assertThat(twice.body()).contains("https://courtal.app/problems/already-joined");
    }

    @Test
    void withApprovalTheFriendAsksAndWaits() throws Exception {
        String code = create(football("approval")).get("code").asString();
        String ioana = newPlayer();

        JsonNode result =
                json.readTree(join(code, ioana, "{\"positionId\":\"mid\"}").body());
        assertThat(result.get("status").asString()).isEqualTo("requested");

        JsonNode invite = json.readTree(read(code, ioana, null).body());
        assertThat(invite.get("myStatus").asString()).isEqualTo("requested");
        assertThat(open(invite, "mid"))
                .as("a request does not take the spot yet")
                .isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT source FROM memberships WHERE status = 'requested'", String.class))
                .isEqualTo("invite_link");
    }

    @Test
    void joiningNeedsAnAccountAndAValidSpot() throws Exception {
        String code = create(football("instant")).get("code").asString();
        assertThat(join(code, null, "{\"positionId\":\"def\"}").statusCode()).isEqualTo(401);

        String ioana = newPlayer();
        assertThat(join(code, ioana, "{}").statusCode()).isEqualTo(400);
        assertThat(join(code, ioana, "{\"positionId\":\"setter\"}").statusCode())
                .isEqualTo(400);

        // The organiser and one more fill both goalkeeper spots.
        assertThat(join(code, ioana, "{\"positionId\":\"gk\"}").statusCode()).isEqualTo(200);
        HttpResponse<String> full = join(code, newPlayer(), "{\"positionId\":\"gk\"}");
        assertThat(full.statusCode()).isEqualTo(409);
        assertThat(full.body()).contains("https://courtal.app/problems/position-full");
    }

    @Test
    void cancelledAndPastGamesCannotBeJoined() throws Exception {
        JsonNode game = create(football("instant"));
        String code = game.get("code").asString();

        send(HttpRequest.newBuilder(url("/api/v1/games/" + game.get("id").asString() + "/cancel"))
                .header("Authorization", "Bearer " + andrei)
                .POST(HttpRequest.BodyPublishers.noBody())
                .build());
        assertThat(json.readTree(read(code, null, null).body()).get("status").asString())
                .isEqualTo("cancelled");
        HttpResponse<String> cancelled = join(code, newPlayer(), "{\"positionId\":\"def\"}");
        assertThat(cancelled.statusCode()).isEqualTo(409);
        assertThat(cancelled.body()).contains("https://courtal.app/problems/game-cancelled");

        String past = create(football("instant")).get("code").asString();
        jdbc.update("UPDATE games SET starts_at = now() - interval '1 hour' WHERE invite_code = ?", past);
        HttpResponse<String> over = join(past, newPlayer(), "{\"positionId\":\"def\"}");
        assertThat(over.statusCode()).isEqualTo(409);
        assertThat(over.body()).contains("https://courtal.app/problems/game-past");
    }

    @Test
    void findOneLaterPlayersSayWhenTheyCanPlay() throws Exception {
        ObjectNode later =
                football("instant").put("court", "find_later").putNull("day").putNull("startTime");
        later.put("positionsEnabled", false).putNull("organiserPositionId");
        later.putArray("namedPlayers");
        later.putArray("candidateDays")
                .add(tomorrow.toString())
                .add(tomorrow.plusDays(1).toString());
        later.putArray("timeWindowIds").add("afternoon").add("evening");
        String code = create(later).get("code").asString();

        String ok = "{\"availableDays\":[\"" + tomorrow + "\"],\"availableTimeWindowIds\":[\"evening\"]}";
        assertThat(join(code, newPlayer(), ok).statusCode()).isEqualTo(200);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM membership_availability", Integer.class))
                .isEqualTo(1);

        String otherDay =
                "{\"availableDays\":[\"" + tomorrow.plusDays(3) + "\"],\"availableTimeWindowIds\":[\"evening\"]}";
        assertThat(join(code, newPlayer(), otherDay).statusCode()).isEqualTo(400);
        String noWindow = "{\"availableDays\":[\"" + tomorrow + "\"],\"availableTimeWindowIds\":[]}";
        assertThat(join(code, newPlayer(), noWindow).statusCode()).isEqualTo(400);

        // Each day with its own time of day, and nothing they did not choose (COURTAL-394).
        jdbc.update("DELETE FROM membership_availability");
        String chosen = "{\"availableTimes\":[{\"day\":\"" + tomorrow + "\",\"timeWindowId\":\"evening\"},"
                + "{\"day\":\"" + tomorrow.plusDays(1) + "\",\"timeWindowId\":\"afternoon\"}]}";
        assertThat(join(code, newPlayer(), chosen).statusCode()).isEqualTo(200);
        assertThat(jdbc.queryForList(
                        "SELECT day || ' ' || time_window_id FROM membership_availability ORDER BY day", String.class))
                .containsExactly(tomorrow + " evening", tomorrow.plusDays(1) + " afternoon");
        String notOffered = "{\"availableTimes\":[{\"day\":\"" + tomorrow + "\",\"timeWindowId\":\"morning\"}]}";
        assertThat(join(code, newPlayer(), notOffered).statusCode()).isEqualTo(400);
    }

    @Test
    void theOrganiserAndThePlayersSeeWhenEachCanPlay() throws Exception {
        ObjectNode later =
                football("approval").put("court", "find_later").putNull("day").putNull("startTime");
        later.put("positionsEnabled", false).putNull("organiserPositionId");
        later.putArray("namedPlayers");
        later.putArray("candidateDays")
                .add(tomorrow.toString())
                .add(tomorrow.plusDays(1).toString());
        later.putArray("timeWindowIds").add("afternoon").add("evening");
        JsonNode game = create(later);
        String code = game.get("code").asString();
        String mara = newPlayer();
        String ion = newPlayer();
        String days = "{\"availableDays\":[\"" + tomorrow + "\",\"" + tomorrow.plusDays(1) + "\"],";
        assertThat(join(code, mara, days + "\"availableTimeWindowIds\":[\"evening\"]}")
                        .statusCode())
                .isEqualTo(200);
        assertThat(join(
                                code,
                                ion,
                                "{\"availableDays\":[\"" + tomorrow.plusDays(1)
                                        + "\"],\"availableTimeWindowIds\":[\"evening\"]}")
                        .statusCode())
                .isEqualTo(200);

        // Asking: only the organiser sees it, with the request.
        JsonNode sheet = sheet(game, andrei);
        assertThat(sheet.path("playersTimes")).isEmpty();
        assertThat(sheet.path("requests").path(0).path("availableTimes")).hasSize(2);
        assertThat(sheet(game, mara).path("playersTimes")).isEmpty();

        jdbc.update("UPDATE memberships SET status = 'accepted' WHERE status = 'requested'");
        for (String viewer : List.of(andrei, mara)) {
            JsonNode both = sheet(game, viewer);
            assertThat(both.path("playersWithTimes").asInt()).isEqualTo(2);
            assertThat(both.path("playersTimes")).hasSize(2);
            JsonNode best = both.path("playersTimes").path(0);
            assertThat(best.path("day").asString())
                    .as("the day that suits both comes first")
                    .isEqualTo(tomorrow.plusDays(1).toString());
            assertThat(best.path("timeWindowId").asString()).isEqualTo("evening");
            assertThat(best.path("firstNames")).hasSize(2);
        }
    }

    HttpResponse<String> calendar(String code, String language) throws Exception {
        return send(HttpRequest.newBuilder(url("/api/v1/public/invites/" + code + "/calendar.ics"))
                .header("Accept-Language", language)
                .GET()
                .build());
    }

    @Test
    void anyoneWithTheCodeGetsTheCalendarFileAndItFollowsChanges() throws Exception {
        JsonNode game = create(football("instant"));
        String code = game.get("code").asString();

        HttpResponse<String> r = calendar(code, "ro");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(r.headers().firstValue("Content-Type"))
                .hasValueSatisfying(ct -> assertThat(ct).startsWith("text/calendar"));
        assertThat(r.headers().firstValue("Content-Disposition"))
                .hasValue("attachment; filename=\"courtal-" + code + ".ics\"");
        String ics = r.body().replace("\r\n ", "");
        assertThat(ics)
                .contains("UID:" + game.get("id").asString() + "@courtal.app")
                .contains("SUMMARY:Fotbal 6v6")
                .contains("LOCATION:Făget Sport Arena\\, Cluj-Napoca")
                .contains("DTSTART;TZID=Europe/Bucharest:" + tomorrow.toString().replace("-", "") + "T190000")
                .contains("DESCRIPTION:" + game.get("inviteLink").asString())
                .contains("SEQUENCE:0")
                .contains("STATUS:CONFIRMED");
        assertThat(calendar(code, "en").body()).contains("SUMMARY:Football 6v6");

        String id = game.get("id").asString();
        send(HttpRequest.newBuilder(url("/api/v1/games/" + id))
                .header("Authorization", "Bearer " + andrei)
                .header("Content-Type", "application/json")
                .PUT(HttpRequest.BodyPublishers.ofString(
                        json.writeValueAsString(football("instant").put("startTime", "20:00"))))
                .build());
        assertThat(calendar(code, "en").body()).contains("SEQUENCE:1").contains("T200000");

        send(HttpRequest.newBuilder(url("/api/v1/games/" + id + "/cancel"))
                .header("Authorization", "Bearer " + andrei)
                .POST(HttpRequest.BodyPublishers.noBody())
                .build());
        assertThat(calendar(code, "en").body()).contains("SEQUENCE:2").contains("STATUS:CANCELLED");
    }

    @Test
    void findOneLaterGamesHaveNoCalendarFileYet() throws Exception {
        ObjectNode later =
                football("instant").put("court", "find_later").putNull("day").putNull("startTime");
        later.putArray("candidateDays").add(tomorrow.toString());
        later.putArray("timeWindowIds").add("evening");
        String code = create(later).get("code").asString();

        HttpResponse<String> r = calendar(code, "en");
        assertThat(r.statusCode()).isEqualTo(409);
        assertThat(r.body()).contains("https://courtal.app/problems/time-not-set");
        assertThat(calendar("ZZZZZZ", "en").statusCode()).isEqualTo(404);
    }

    @Test
    void twoPeopleTakingTheLastSpotCannotBothSucceed() throws Exception {
        String code = create(football("instant")).get("code").asString(); // one goalkeeper spot left
        List<String> players = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            players.add(newPlayer());
        }

        ExecutorService pool = Executors.newFixedThreadPool(players.size());
        try {
            List<Future<Integer>> results = new ArrayList<>();
            for (String p : players) {
                Callable<Integer> task =
                        () -> join(code, p, "{\"positionId\":\"gk\"}").statusCode();
                results.add(pool.submit(task));
            }
            List<Integer> codes = new ArrayList<>();
            for (Future<Integer> f : results) {
                codes.add(f.get());
            }
            assertThat(codes).containsOnlyOnce(200);
            assertThat(codes.stream().filter(c -> c == 409)).hasSize(players.size() - 1);
        } finally {
            pool.shutdown();
        }
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM memberships WHERE position_id = 'gk' AND status = 'accepted'",
                        Integer.class))
                .isEqualTo(2);
    }
}
