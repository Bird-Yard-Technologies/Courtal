package app.courtal.feed;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameFinisher;
import app.courtal.game.GameTestSupport;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * The Home feed (COURTAL-95, decision D10): achievements of mine and of the people I played with, cheers, the sport
 * filter, paging, and open games that match my profile.
 */
class FeedApiTest extends GameTestSupport {

    @Autowired
    GameFinisher finisher;

    /** Andrei organises tennis singles at Clujana, Mara joins it, and it finishes. */
    private JsonNode playedTogether(Person andrei, Person mara) throws Exception {
        JsonNode game = create(andrei, singles(tomorrow, "18:00"));
        ok(ask(mara, game, null));
        String request = ok(detail(andrei, game))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
        ok(act(andrei, game, request, "accept"));
        moveToThePast(game);
        finisher.finishDue();
        return game;
    }

    @Test
    void showsMyAchievementsAndThoseOfPeopleIPlayedWith() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ioana = person("ioana", "en");
        playedTogether(andrei, mara);
        JsonNode alone = create(ioana, football(tomorrow, "20:00", false));
        moveToThePast(alone);
        finisher.finishDue();

        List<JsonNode> hers = items(feed(mara, ""));
        assertThat(hers)
                .extracting(i -> i.get("person").get("firstName").asString() + ":"
                        + i.get("badge").get("id").asString())
                .as("her own and Andrei's, never Ioana's, who never played with her")
                .containsExactlyInAnyOrder(
                        "Andrei:first_game", "Andrei:first_organised", "Andrei:full_squad", "Mara:first_game");

        String tennisRo = jdbc.queryForObject(
                "SELECT title_ro FROM formats WHERE sport_id = 'tennis' AND id = 'singles'", String.class);
        String clujana = jdbc.queryForObject("SELECT name FROM venues WHERE id = 'clujana'", String.class);
        JsonNode full = byBadge(hers, "Andrei", "full_squad");
        assertThat(full.get("kind").asString()).isEqualTo("achievement");
        assertThat(full.get("sportId").asString()).isEqualTo("tennis");
        assertThat(full.get("title").asString()).isEqualTo("Andrei a obținut Echipă completă");
        assertThat(full.get("subtitle").asString()).isEqualTo(tennisRo + " la " + clujana);
        assertThat(full.get("badge").get("title").asString()).isEqualTo("Echipă completă");
        assertThat(full.get("badge").get("iconPath").asString()).isNotBlank();
        assertThat(full.get("cheers").asInt()).isZero();
        assertThat(full.get("cheeredByMe").asBoolean()).isFalse();
        assertThat(full.get("person").get("isMe").asBoolean()).isFalse();
        assertThat(full.get("person").get("initial").asString()).isEqualTo("A");
        assertThat(fieldNames(full.get("person")))
                .as("first name only, never a last name or contact details")
                .containsExactlyInAnyOrder("userId", "firstName", "initial", "isMe");

        JsonNode mine = byBadge(hers, "Mara", "first_game");
        assertThat(mine.get("title").asString()).isEqualTo("Ai obținut Primul meci");
        assertThat(mine.get("person").get("isMe").asBoolean()).isTrue();

        assertThat(items(feed(andrei, "")))
                .extracting(i -> i.get("title").asString())
                .contains("You earned Full squad", "Mara earned First game");
        assertThat(items(feed(ioana, "")))
                .extracting(i -> i.get("person").get("firstName").asString())
                .containsOnly("Ioana");
    }

    @Test
    void cheersCountOncePerPersonAndOnlyInMyFeed() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "en");
        Person ioana = person("ioana", "en");
        playedTogether(andrei, mara);
        String item =
                byBadge(items(feed(mara, "")), "Andrei", "full_squad").get("id").asString();

        JsonNode cheered = ok(call(mara.token(), "PUT", "/api/v1/feed/" + item + "/cheer", null));
        assertThat(cheered.get("cheers").asInt()).isEqualTo(1);
        assertThat(cheered.get("cheeredByMe").asBoolean()).isTrue();
        assertThat(ok(call(mara.token(), "PUT", "/api/v1/feed/" + item + "/cheer", null))
                        .get("cheers")
                        .asInt())
                .as("cheering twice counts once")
                .isEqualTo(1);

        JsonNode seenByHim = byBadge(items(feed(andrei, "")), "Andrei", "full_squad");
        assertThat(seenByHim.get("cheers").asInt()).isEqualTo(1);
        assertThat(seenByHim.get("cheeredByMe").asBoolean()).isFalse();

        assertProblem(call(ioana.token(), "PUT", "/api/v1/feed/" + item + "/cheer", null), 404, "feed-item-not-found");
        assertProblem(
                call(mara.token(), "PUT", "/api/v1/feed/" + UUID.randomUUID() + "/cheer", null),
                404,
                "feed-item-not-found");

        JsonNode back = ok(call(mara.token(), "DELETE", "/api/v1/feed/" + item + "/cheer", null));
        assertThat(back.get("cheers").asInt()).isZero();
        assertThat(back.get("cheeredByMe").asBoolean()).isFalse();
        assertThat(ok(call(mara.token(), "DELETE", "/api/v1/feed/" + item + "/cheer", null))
                        .get("cheers")
                        .asInt())
                .as("taking back a cheer I never gave changes nothing")
                .isZero();
    }

    @Test
    void filtersBySportKeepingItemsWithoutOneAndPages() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "en");
        playedTogether(andrei, mara);
        // A badge earned before the feed existed: no game, so no sport.
        jdbc.update(
                "INSERT INTO feed_items (id, kind, user_id, badge_id, created_at)"
                        + " VALUES (gen_random_uuid(), 'achievement', ?, 'three_sports', now() - interval '30 days')",
                andrei.id());

        assertThat(items(feed(mara, "?sportId=football")))
                .extracting(i -> i.get("badge").get("id").asString())
                .as("no tennis items; the one without a sport stays")
                .containsExactly("three_sports");
        assertThat(items(feed(mara, "?sportId=tennis"))).hasSize(5);
        assertProblem(call(mara.token(), "GET", "/api/v1/feed?sportId=chess", null), 400, "validation");

        JsonNode first = feed(mara, "?limit=3");
        assertThat(items(first)).hasSize(3);
        assertThat(first.get("nextCursor").isNull()).isFalse();
        JsonNode second =
                feed(mara, "?limit=3&cursor=" + first.get("nextCursor").asString());
        assertThat(second.get("nextCursor").isNull()).isTrue();
        List<String> ids = new ArrayList<>();
        items(first).forEach(i -> ids.add(i.get("id").asString()));
        items(second).forEach(i -> ids.add(i.get("id").asString()));
        assertThat(ids).hasSize(5).doesNotHaveDuplicates();
        assertThat(items(second).getLast().get("badge").get("id").asString())
                .as("newest first")
                .isEqualTo("three_sports");
    }

    @Test
    void listsOpenGamesThatMatchMyProfile() throws Exception {
        Person andrei = person("andrei", "en");
        Person ana = person("ana", "en");
        jdbc.update(
                "INSERT INTO sport_profiles (id, user_id, sport_id) VALUES (gen_random_uuid(), ?, 'tennis')", ana.id());

        JsonNode beginner = create(andrei, singles(tomorrow, "10:00"));
        ObjectNode intermediateBody = singles(tomorrow, "11:00");
        intermediateBody.put("levelId", "int");
        JsonNode intermediate = create(andrei, intermediateBody);
        create(andrei, football(tomorrow, "12:00", true, "def"));
        ObjectNode privateBody = singles(tomorrow, "13:00");
        privateBody.put("openToEveryone", false);
        create(andrei, privateBody);
        JsonNode asked = create(andrei, singles(tomorrow, "14:00"));
        ok(ask(ana, asked, null));
        create(ana, singles(tomorrow, "15:00"));

        assertThat(feedGames(ana))
                .as("no level for tennis: Beginner games only; not football, private, asked for, or my own")
                .containsExactly(beginner.get("id").asString());

        jdbc.update(
                "INSERT INTO player_levels (user_id, sport_id, survey_level, level, answers, surveyed_at, updated_at)"
                        + " VALUES (?, 'tennis', 4.0, 4.0, '{}', now(), now())",
                ana.id());
        assertThat(feedGames(ana))
                .as("level 4.0 is inside Intermediate (2 to 5), not Beginner (0 to 3)")
                .containsExactly(intermediate.get("id").asString());

        jdbc.update(
                "UPDATE users SET city_id = (SELECT id FROM cities WHERE id <> 'cluj' LIMIT 1) WHERE id = ?", ana.id());
        assertThat(feedGames(ana)).as("only my city").isEmpty();
    }

    @Test
    void needsASession() throws Exception {
        for (String path : new String[] {"/api/v1/feed", "/api/v1/feed/games"}) {
            HttpResponse<String> r =
                    send(HttpRequest.newBuilder(url(path)).GET().build());
            assertThat(r.statusCode()).as(path).isEqualTo(401);
        }
    }

    private JsonNode feed(Person who, String query) throws Exception {
        return ok(call(who.token(), "GET", "/api/v1/feed" + query, null));
    }

    private List<String> feedGames(Person who) throws Exception {
        List<String> ids = new ArrayList<>();
        ok(call(who.token(), "GET", "/api/v1/feed/games", null))
                .get("items")
                .forEach(g -> ids.add(g.get("id").asString()));
        return ids;
    }

    private static List<JsonNode> items(JsonNode page) {
        List<JsonNode> list = new ArrayList<>();
        page.get("items").forEach(list::add);
        return list;
    }

    private static JsonNode byBadge(List<JsonNode> items, String firstName, String badgeId) {
        Map<String, JsonNode> found = new HashMap<>();
        items.forEach(i -> found.put(
                i.get("person").get("firstName").asString() + ":"
                        + i.get("badge").get("id").asString(),
                i));
        assertThat(found).containsKey(firstName + ":" + badgeId);
        return found.get(firstName + ":" + badgeId);
    }

    private static List<String> fieldNames(JsonNode node) {
        List<String> names = new ArrayList<>();
        node.propertyNames().forEach(names::add);
        return names;
    }
}
