package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** The Profile tab's numbers and History, from a few finished games, and the job that finishes games. */
class StatsApiTest extends GameTestSupport {

    @Autowired
    GameFinisher finisher;

    @Test
    void statsAndHistoryCountOnlyFinishedGamesAndMeetEachPersonOnce() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        setLevel(andrei, "tennis", "int");
        setLevel(andrei, "volleyball", "beg");

        JsonNode first = singlesWith(andrei, mara);
        endedDaysAgo(first, 9);
        JsonNode second = singlesWith(andrei, mara);
        endedDaysAgo(second, 2);
        JsonNode third = singlesWith(ion, andrei);
        endedDaysAgo(third, 5);
        singlesWith(mara, andrei); // upcoming: not played yet
        JsonNode cancelled = singlesWith(andrei, ion);
        endedDaysAgo(cancelled, 1);
        jdbc.update(
                "UPDATE games SET status = 'cancelled' WHERE id = ?::uuid",
                cancelled.get("id").asString());

        JsonNode stats = ok(call(andrei.token(), "GET", "/api/v1/me/stats", null));
        assertThat(stats.get("gamesPlayed").asInt()).isEqualTo(3);
        assertThat(stats.get("organised").asInt()).isEqualTo(2);
        assertThat(stats.get("newPlayers").asInt())
                .as("Mara and Ion, each once")
                .isEqualTo(2);
        assertThat(stats.get("sports").toString()).isEqualTo(json.readTree("""
                        [{"sportId":"tennis","levelId":"int","gamesPlayed":3},
                         {"sportId":"volleyball","levelId":"beg","gamesPlayed":0}]""").toString());

        JsonNode history = ok(call(andrei.token(), "GET", "/api/v1/me/history", null));
        assertThat(ids(history))
                .as("newest first, without the upcoming or cancelled game")
                .containsExactly(id(second), id(third), id(first));
        JsonNode latest = history.get("items").get(0);
        assertThat(latest.get("newToYou").asInt()).as("Mara again").isZero();
        assertThat(latest.get("organisedByMe").asBoolean()).isTrue();
        assertThat(latest.get("players").asInt()).isEqualTo(2);
        assertThat(latest.get("total").asInt()).isEqualTo(2);
        assertThat(latest.get("title").asString()).isEqualTo("Tennis singles");
        assertThat(latest.get("venue").get("id").asString()).isEqualTo("clujana");
        assertThat(history.get("items").get(1).get("newToYou").asInt())
                .as("Ion, first time")
                .isEqualTo(1);
        assertThat(history.get("items").get(1).get("organisedByMe").asBoolean()).isFalse();
        assertThat(history.get("items").get(2).get("newToYou").asInt())
                .as("Mara, first time")
                .isEqualTo(1);

        JsonNode hers = ok(call(mara.token(), "GET", "/api/v1/me/stats", null));
        assertThat(hers.get("gamesPlayed").asInt()).isEqualTo(2);
        assertThat(hers.get("organised").asInt()).isZero();
        assertThat(hers.get("newPlayers").asInt()).isEqualTo(1);
        JsonNode herHistory = ok(call(mara.token(), "GET", "/api/v1/me/history", null));
        assertThat(herHistory.get("items").get(0).get("title").asString()).isEqualTo("Tenis simplu");
        assertThat(herHistory.get("items").get(0).get("newToYou").asInt()).isZero();
        assertThat(herHistory.get("items").get(1).get("newToYou").asInt()).isEqualTo(1);
    }

    @Test
    void historyPages() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        for (int days = 1; days <= 3; days++) {
            endedDaysAgo(singlesWith(andrei, mara), days);
        }
        JsonNode page = ok(call(andrei.token(), "GET", "/api/v1/me/history?limit=2", null));
        assertThat(page.get("items")).hasSize(2);
        JsonNode rest = ok(call(
                andrei.token(),
                "GET",
                "/api/v1/me/history?limit=2&cursor=" + page.get("nextCursor").asString(),
                null));
        assertThat(rest.get("items")).hasSize(1);
        assertThat(rest.get("nextCursor").isNull()).isTrue();
    }

    @Test
    void theJobFinishesEndedGamesOnce() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode ended = create(andrei, singles(tomorrow, "18:00"));
        moveToThePast(ended);
        JsonNode upcoming = create(andrei, singles(tomorrow, "19:00"));
        JsonNode cancelled = create(andrei, singles(tomorrow, "20:00"));
        ok(call(andrei.token(), "POST", "/api/v1/games/" + id(cancelled) + "/cancel", null));
        moveToThePast(cancelled);

        assertThat(finisher.finishDue()).containsExactly(UUID.fromString(id(ended)));
        assertThat(finisher.finishDue()).isEmpty();
        assertThat(status(ended)).isEqualTo("finished");
        assertThat(status(upcoming)).isEqualTo("scheduled");
        assertThat(status(cancelled)).isEqualTo("cancelled");
        assertThat(recorded.of(GameEvents.GameFinished.class))
                .singleElement()
                .satisfies(e -> assertThat(e.gameId().toString()).isEqualTo(id(ended)));

        assertThat(ok(call(andrei.token(), "GET", "/api/v1/me/stats", null))
                        .get("gamesPlayed")
                        .asInt())
                .isEqualTo(1);
    }

    // ---------------------------------------------------------------- helpers

    /** Tennis singles organised by {@code organiser}, with {@code player} accepted. */
    JsonNode singlesWith(Person organiser, Person player) throws Exception {
        JsonNode game = create(organiser, singles(tomorrow, "18:00"));
        ok(ask(player, game, null));
        String request = ok(detail(organiser, game))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
        ok(act(organiser, game, request, "accept"));
        return game;
    }

    void endedDaysAgo(JsonNode game, int days) {
        jdbc.update("UPDATE games SET starts_at = now() - make_interval(days => ?) WHERE id = ?::uuid", days, id(game));
    }

    void setLevel(Person who, String sportId, String levelId) {
        jdbc.update(
                "INSERT INTO sport_profiles (id, user_id, sport_id, level_id) VALUES (gen_random_uuid(), ?, ?, ?)",
                who.id(),
                sportId,
                levelId);
    }

    String status(JsonNode game) {
        return jdbc.queryForObject("SELECT status FROM games WHERE id = ?::uuid", String.class, id(game));
    }

    static String id(JsonNode game) {
        return game.get("id").asString();
    }

    static List<String> ids(JsonNode page) {
        List<String> ids = new java.util.ArrayList<>();
        page.get("items").forEach(g -> ids.add(g.get("gameId").asString()));
        return ids;
    }
}
