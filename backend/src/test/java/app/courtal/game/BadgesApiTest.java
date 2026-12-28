package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** Badges are stored when games finish, for everyone in them, and listed with progress and the date earned. */
class BadgesApiTest extends GameTestSupport {

    @Autowired
    GameFinisher finisher;

    @Test
    void finishingAGameAwardsBadgesToEveryoneInIt() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00"));
        ok(ask(mara, game, null));
        String request = ok(detail(andrei, game))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
        ok(act(andrei, game, request, "accept"));
        moveToThePast(game);

        Map<String, JsonNode> before = badges(andrei);
        assertThat(before).hasSize(6);
        assertThat(before.values())
                .as("nothing until the game is finished, not on page load")
                .allSatisfy(b -> {
                    assertThat(b.get("progress").asInt()).isZero();
                    assertThat(b.get("earnedAt").isNull()).isTrue();
                });

        finisher.finishDue();

        Map<String, JsonNode> his = badges(andrei);
        for (String earned : new String[] {"first_game", "first_organised", "full_squad"}) {
            assertThat(his.get(earned).get("progress").asInt()).as(earned).isEqualTo(1);
            assertThat(his.get(earned).get("earnedAt").isNull()).as(earned).isFalse();
        }
        assertThat(his.get("three_sports").get("progress").asInt()).isEqualTo(1);
        assertThat(his.get("three_sports").get("target").asInt()).isEqualTo(3);
        assertThat(his.get("three_sports").get("earnedAt").isNull()).isTrue();
        assertThat(his.get("new_people_5").get("progress").asInt()).isEqualTo(1);
        assertThat(his.get("weeks_in_row_4").get("progress").asInt()).isEqualTo(1);
        assertThat(his.get("first_game").get("title").asString()).isEqualTo("First game");
        assertThat(his.get("first_game").get("iconPath").asString()).isNotBlank();

        Map<String, JsonNode> hers = badges(mara);
        assertThat(hers.get("first_game").get("earnedAt").isNull()).isFalse();
        assertThat(hers.get("first_game").get("title").asString()).isEqualTo("Primul meci");
        assertThat(hers.get("first_organised").get("progress").asInt()).isZero();
        assertThat(hers.get("full_squad").get("progress").asInt())
                .as("not her game")
                .isZero();

        assertThat(recorded.of(GameEvents.BadgeEarned.class))
                .extracting(e -> (e.userId().equals(andrei.id()) ? "andrei:" : "mara:") + e.badgeId())
                .containsExactlyInAnyOrder(
                        "andrei:first_game", "andrei:first_organised", "andrei:full_squad", "mara:first_game");
    }

    /** COURTAL-423. */
    @Test
    void aGameTheyDidNotComeToIsNotOneTheyPlayed() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00"));
        ok(ask(mara, game, null));
        String spot = ok(detail(andrei, game))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
        ok(act(andrei, game, spot, "accept"));
        moveToThePast(game);
        ok(call(
                andrei.token(),
                "PUT",
                "/api/v1/games/" + game.get("id").asString() + "/attendance/" + spot,
                json.createObjectNode().put("attendance", "no_show")));

        finisher.finishDue();

        assertThat(badges(mara).get("first_game").get("earnedAt").isNull()).isTrue();
        assertThat(badges(andrei).get("first_game").get("earnedAt").isNull()).isFalse();
        assertThat(ok(call(mara.token(), "GET", "/api/v1/me/stats", null))
                        .get("gamesPlayed")
                        .asInt())
                .isZero();
    }

    @Test
    void anEarnedBadgeIsEarnedOnce() throws Exception {
        Person andrei = person("andrei", "en");
        for (String time : new String[] {"17:00", "19:00"}) {
            JsonNode game = create(andrei, football(tomorrow, time, false));
            moveToThePast(game);
            finisher.finishDue();
        }
        String earnedAt = badges(andrei).get("first_game").get("earnedAt").asString();
        assertThat(badges(andrei).get("first_game").get("earnedAt").asString()).isEqualTo(earnedAt);
        assertThat(recorded.of(GameEvents.BadgeEarned.class))
                .filteredOn(e -> e.badgeId().equals("first_game"))
                .hasSize(1);
        assertThat(badges(andrei).get("full_squad").get("progress").asInt())
                .as("a 6v6 with two people is not full")
                .isZero();
    }

    Map<String, JsonNode> badges(Person who) throws Exception {
        Map<String, JsonNode> byId = new HashMap<>();
        ok(call(who.token(), "GET", "/api/v1/me/badges", null))
                .get("items")
                .forEach(b -> byId.put(b.get("id").asString(), b));
        return byId;
    }
}
