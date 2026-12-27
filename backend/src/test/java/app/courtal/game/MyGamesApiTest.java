package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpRequest;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** My games, both views of the game sheet and player profiles. */
class MyGamesApiTest extends GameTestSupport {

    Person andrei;
    Person mara;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
    }

    JsonNode mine(Person who, String query) throws Exception {
        return ok(call(who.token(), "GET", "/api/v1/me/games" + query, null));
    }

    List<String> ids(JsonNode page) {
        List<String> ids = new ArrayList<>();
        page.get("items").forEach(i -> ids.add(i.get("id").asString()));
        return ids;
    }

    void sports(Person who, String sportId, String levelId, String positionId) throws Exception {
        ObjectNode body = json.createObjectNode();
        ObjectNode sport = body.putArray("sports").addObject().put("sportId", sportId);
        if (levelId == null) {
            sport.putNull("levelId");
        } else {
            sport.put("levelId", levelId);
        }
        if (positionId == null) {
            sport.putNull("preferredPositionId");
        } else {
            sport.put("preferredPositionId", positionId);
        }
        ok(call(who.token(), "PUT", "/api/v1/me/sports", body));
    }

    /** Mara in Andrei's game, accepted through an instant link. */
    JsonNode playedTogether(String time, String position) throws Exception {
        JsonNode game = create(andrei, football(tomorrow, time, false));
        ok(joinByLink(mara, game, position));
        return game;
    }

    /** COURTAL-321: a Romanian account on an English page, and the other way round. */
    @Test
    void titlesFollowThePageAndNotTheAccount() throws Exception {
        playedTogether("19:00", "def");
        assertThat(titleFor(mara, "joined", null)).startsWith("Fotbal");
        assertThat(titleFor(mara, "joined", "en")).startsWith("Football");
        assertThat(titleFor(andrei, "organised", null)).startsWith("Football");
        assertThat(titleFor(andrei, "organised", "ro-RO,ro;q=0.9,en;q=0.8")).startsWith("Fotbal");
        assertThat(titleFor(andrei, "organised", "*")).startsWith("Football");
    }

    private String titleFor(Person who, String role, String acceptLanguage) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(url("/api/v1/me/games?role=" + role))
                .header("Authorization", "Bearer " + who.token());
        if (acceptLanguage != null) {
            b.header("Accept-Language", acceptLanguage);
        }
        return ok(send(b.build())).get("items").get(0).get("title").asString();
    }

    @Test
    void joinedGamesAreTheOnesIAskedForOrAmIn() throws Exception {
        JsonNode in = playedTogether("19:00", "def");
        JsonNode asked = create(andrei, football(tomorrow, "18:00", true, "fwd"));
        ok(ask(mara, asked, "fwd"));
        JsonNode cancelled = playedTogether("20:00", "mid");
        ok(call(andrei.token(), "POST", "/api/v1/games/" + cancelled.get("id").asString() + "/cancel", null));
        JsonNode left = playedTogether("21:00", "fwd");
        ok(leave(mara, left));
        create(andrei, football(tomorrow, "17:00", true, "def"));

        JsonNode page = mine(mara, "?role=joined");
        assertThat(ids(page))
                .containsExactly(asked.get("id").asString(), in.get("id").asString());
        JsonNode first = page.get("items").get(0);
        assertThat(first.get("myStatus").asString()).isEqualTo("requested");
        assertThat(first.get("title").asString()).isEqualTo("Fotbal 6v6");
        assertThat(first.get("organiserFirstName").asString()).isEqualTo("Andrei");
        assertThat(first.get("venue").get("name").asString()).isEqualTo("Făget Sport Arena");
        assertThat(first.get("status").asString()).isEqualTo("scheduled");
        assertThat(first.get("filled").asInt()).isEqualTo(2);
        assertThat(first.get("total").asInt()).isEqualTo(12);
        assertThat(first.get("waitingRequests").asInt()).isZero();
        assertThat(page.get("items").get(1).get("myStatus").asString()).isEqualTo("accepted");
        assertThat(page.get("items").get(1).get("filled").asInt()).isEqualTo(3);

        assertThat(mine(andrei, "?role=joined").get("items")).isEmpty();
    }

    @Test
    void organisedGamesCountTheWaitingRequests() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));
        ok(ask(mara, game, "fwd"));
        JsonNode other = create(andrei, singles(today.plusDays(2), "10:00"));

        JsonNode page = mine(andrei, "?role=organised");
        assertThat(ids(page))
                .containsExactly(game.get("id").asString(), other.get("id").asString());
        assertThat(page.get("items").get(0).get("myStatus").asString()).isEqualTo("organiser");
        assertThat(page.get("items").get(0).get("waitingRequests").asInt()).isEqualTo(1);
        assertThat(page.get("items").get(1).get("waitingRequests").asInt()).isZero();
        assertThat(mine(mara, "?role=organised").get("items")).isEmpty();
    }

    @Test
    void upcomingSoonestFirstAndPastMostRecentFirst() throws Exception {
        JsonNode soon = create(andrei, football(tomorrow, "09:00", false));
        JsonNode later = create(andrei, football(today.plusDays(3), "09:00", false));
        ObjectNode findLater = singles(tomorrow, "10:00");
        findLater.putNull("day").putNull("startTime").put("court", "find_later");
        findLater.putArray("candidateDays").add(today.plusDays(2).toString());
        findLater.putArray("timeWindowIds").add("evening");
        JsonNode undecided = create(andrei, findLater);
        JsonNode lastWeek = create(andrei, football(tomorrow, "11:00", false));
        JsonNode yesterday = create(andrei, football(tomorrow, "12:00", false));
        jdbc.update(
                "UPDATE games SET starts_at = now() - interval '7 days' WHERE id = ?::uuid",
                lastWeek.get("id").asString());
        jdbc.update(
                "UPDATE games SET starts_at = now() - interval '1 day' WHERE id = ?::uuid",
                yesterday.get("id").asString());

        assertThat(ids(mine(andrei, "?role=organised")))
                .containsExactly(
                        soon.get("id").asString(),
                        undecided.get("id").asString(),
                        later.get("id").asString());
        assertThat(ids(mine(andrei, "?role=organised&when=past")))
                .containsExactly(
                        yesterday.get("id").asString(), lastWeek.get("id").asString());
    }

    @Test
    void pagesAndRejectsBadParameters() throws Exception {
        List<String> created = new ArrayList<>();
        for (String time : List.of("10:00", "11:00", "12:00")) {
            created.add(
                    create(andrei, football(tomorrow, time, false)).get("id").asString());
        }
        List<String> seen = new ArrayList<>();
        JsonNode page = mine(andrei, "?role=organised&limit=2");
        seen.addAll(ids(page));
        page = mine(
                andrei,
                "?role=organised&limit=2&cursor=" + page.get("nextCursor").asString());
        seen.addAll(ids(page));
        assertThat(page.get("nextCursor").isNull()).isTrue();
        assertThat(seen).containsExactlyElementsOf(created);

        assertThat(call(andrei.token(), "GET", "/api/v1/me/games", null).statusCode())
                .isEqualTo(400);
        assertThat(call(andrei.token(), "GET", "/api/v1/me/games?role=watched", null)
                        .statusCode())
                .isEqualTo(400);
        assertThat(call(andrei.token(), "GET", "/api/v1/me/games?role=joined&when=soon", null)
                        .statusCode())
                .isEqualTo(400);
        assertThat(call(andrei.token(), "GET", "/api/v1/me/games?role=joined&cursor=x", null)
                        .statusCode())
                .isEqualTo(400);
    }

    @Test
    void theGameSheetShowsLevelsAndGamesPlayed() throws Exception {
        sports(mara, "football", "adv", "def");
        JsonNode earlier = playedTogether("08:00", "def");
        moveToThePast(earlier);
        JsonNode game = playedTogether("19:00", "def");
        ok(ask(person("ioana", "en"), create(andrei, football(tomorrow, "20:00", true, "fwd")), "fwd"));

        JsonNode player = ok(detail(mara, game));
        assertThat(player.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(player.get("title").asString()).isEqualTo("Fotbal 6v6");
        assertThat(player.get("spotsOpen").asInt()).isEqualTo(9);
        assertThat(player.get("organiser").get("firstName").asString()).isEqualTo("Andrei");
        assertThat(player.get("organiser").get("levelId").isNull()).isTrue();
        assertThat(player.get("requests").isNull()).isTrue();
        JsonNode maraRow = null;
        for (JsonNode p : player.get("players")) {
            assertThat(p.get("membershipId").isNull()).isTrue();
            if ("Mara".equals(p.get("firstName").asString())) {
                maraRow = p;
            }
        }
        assertThat(maraRow).isNotNull();
        assertThat(maraRow.get("levelId").asString()).isEqualTo("adv");
        assertThat(maraRow.get("gamesPlayed").asInt()).isEqualTo(1);
        assertThat(maraRow.get("positionId").asString()).isEqualTo("def");
        // Every position, since Mara is in the game.
        assertThat(player.get("openPositions")).hasSize(4);

        JsonNode organiser = ok(detail(andrei, game));
        assertThat(organiser.get("myStatus").asString()).isEqualTo("organiser");
        assertThat(organiser.get("openToEveryone").asBoolean()).isFalse();
        assertThat(organiser.get("requests")).isEmpty();
        organiser
                .get("players")
                .forEach(p -> assertThat(p.get("membershipId").isNull()).isFalse());
        assertThat(organiser.get("organiser").get("gamesPlayed").asInt()).isEqualTo(1);
    }

    @Test
    void aPlayerProfileHasNoContactDetails() throws Exception {
        sports(mara, "football", "int", "fwd");
        moveToThePast(playedTogether("08:00", "fwd"));
        ok(call(mara.token(), "PATCH", "/api/v1/me", json.createObjectNode().put("lastName", "Popescu")));

        JsonNode profile = ok(call(andrei.token(), "GET", "/api/v1/players/" + mara.id() + "?sportId=football", null));
        assertThat(profile.get("userId").asString()).isEqualTo(mara.id().toString());
        assertThat(profile.get("firstName").asString()).isEqualTo("Mara");
        assertThat(profile.get("initial").asString()).isEqualTo("M");
        assertThat(profile.get("sportId").asString()).isEqualTo("football");
        assertThat(profile.get("levelId").asString()).isEqualTo("int");
        assertThat(profile.get("gamesPlayed").asInt()).isEqualTo(1);
        assertThat(profile.get("preferredPositionId").asString()).isEqualTo("fwd");
        assertThat(profile.toString()).doesNotContain("Popescu").doesNotContain("@example.com");

        JsonNode tennis = ok(call(andrei.token(), "GET", "/api/v1/players/" + mara.id() + "?sportId=tennis", null));
        assertThat(tennis.get("levelId").isNull()).isTrue();
        assertThat(tennis.get("gamesPlayed").asInt()).isZero();
        assertThat(tennis.get("preferredPositionId").isNull()).isTrue();

        assertProblem(
                call(andrei.token(), "GET", "/api/v1/players/" + java.util.UUID.randomUUID() + "?sportId=tennis", null),
                404,
                "player-not-found");
        assertThat(call(andrei.token(), "GET", "/api/v1/players/" + mara.id() + "?sportId=curling", null)
                        .statusCode())
                .isEqualTo(400);
        assertThat(call(andrei.token(), "GET", "/api/v1/players/" + mara.id(), null)
                        .statusCode())
                .isEqualTo(400);
    }
}
