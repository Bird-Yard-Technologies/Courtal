package app.courtal.group;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-190: a group's minimum to play and the sign-up reminder. Andrei organises tennis doubles (four spots, his
 * among them). The steps are taken by the test ({@code advanceDue}, {@code remindDue}) after moving the game's times.
 */
class MinimumAndReminderTest extends SignUpTestSupport {

    ObjectNode withMinimum(int minPlayers) {
        return settings("first_come", null, false).put("minPlayers", minPlayers);
    }

    HttpResponse<String> playAnyway(Person who, JsonNode game) throws Exception {
        return call(who.token(), "POST", "/api/v1/games/" + id(game) + "/play-anyway", null);
    }

    static JsonNode belowMinimum(JsonNode sheet) {
        return sheet.get("signUp").get("belowMinimum");
    }

    @Test
    void theMinimumIsAGroupSetting() throws Exception {
        JsonNode group = group("tennis", withMinimum(4));
        assertThat(group.get("signUp").get("minPlayers").asInt()).isEqualTo(4);
        JsonNode none = group("tennis", null);
        assertThat(none.get("signUp").has("minPlayers")
                        && !none.get("signUp").get("minPlayers").isNull())
                .as("no minimum by default")
                .isFalse();
        HttpResponse<String> one = call(
                andrei.token(),
                "POST",
                "/api/v1/groups",
                json.createObjectNode()
                        .put("name", "Prea putini")
                        .put("sportId", "tennis")
                        .put("cityId", "cluj")
                        .put("linkJoin", "instant")
                        .set("signUp", withMinimum(1)));
        assertThat(one.statusCode()).isEqualTo(400);
    }

    @Test
    void belowTheMinimumTheOrganiserChoosesToPlayAnyway() throws Exception {
        JsonNode group = group("tennis", withMinimum(4), mara, ioana);
        JsonNode game = create(andrei, doubles(group, today.plusDays(3)));
        open(game);
        ok(signUp(mara, game, null));
        assertThat(belowMinimum(ok(detail(andrei, game))).isNull())
                .as("not asked before sign-up closes")
                .isTrue();
        close(game);

        JsonNode organisers = ok(detail(andrei, game));
        assertThat(belowMinimum(organisers).asString()).isEqualTo("waiting");
        assertThat(belowMinimum(ok(detail(mara, game))).isNull())
                .as("the organiser's question only")
                .isTrue();
        assertThat(types(andrei)).containsOnlyOnce("not_enough_players");
        assertThat(notifications(andrei).getFirst())
                .startsWith("not_enough_players: Tennis doubles on ")
                .endsWith(" has 2 players, fewer than your minimum of 4. Play anyway or cancel the game.");
        assertThat(signUps.advanceDue()).as("asked once").isZero();
        assertThat(types(andrei)).containsOnlyOnce("not_enough_players");

        assertThat(playAnyway(mara, game).statusCode()).as("only the organiser").isEqualTo(404);
        JsonNode playing = ok(playAnyway(andrei, game));
        assertThat(belowMinimum(playing).asString()).isEqualTo("playing");
        assertThat(belowMinimum(ok(playAnyway(andrei, game))).asString())
                .as("answering again changes nothing")
                .isEqualTo("playing");
        assertThat(types(mara))
                .as("the players are not told: nothing changes for them")
                .doesNotContain("game_cancelled", "game_changed", "not_enough_players");

        // Someone finding a spot later does not change the answer.
        ok(signUp(ioana, game, null));
        assertThat(belowMinimum(ok(detail(andrei, game))).asString()).isEqualTo("playing");
    }

    @Test
    void belowTheMinimumTheOrganiserCancelsAndThePlayersAreTold() throws Exception {
        JsonNode group = group("tennis", withMinimum(3), mara);
        JsonNode game = create(andrei, doubles(group, today.plusDays(3)));
        open(game);
        ok(signUp(mara, game, null));
        close(game);
        assertThat(belowMinimum(ok(detail(andrei, game))).asString()).isEqualTo("waiting");

        ok(call(andrei.token(), "POST", "/api/v1/games/" + id(game) + "/cancel", null));
        JsonNode cancelled = ok(detail(andrei, game));
        assertThat(cancelled.get("status").asString()).isEqualTo("cancelled");
        assertThat(belowMinimum(cancelled).isNull()).as("cancelling answers it").isTrue();
        assertThat(types(mara)).contains("game_cancelled");
        assertProblem(playAnyway(andrei, game), 409, "game-cancelled");
    }

    @Test
    void atTheMinimumOrWithNoneNobodyIsAsked() throws Exception {
        JsonNode group = group("tennis", withMinimum(3), mara, ioana);
        JsonNode game = create(andrei, doubles(group, today.plusDays(3)));
        open(game);
        ok(signUp(mara, game, null));
        ok(signUp(ioana, game, null));
        close(game);
        assertThat(belowMinimum(ok(detail(andrei, game))).isNull()).isTrue();
        assertThat(types(andrei)).doesNotContain("not_enough_players");
        assertProblem(playAnyway(andrei, game), 409, "not-below-minimum");

        // A minimum above the game's spots uses its number of spots: four of four is enough.
        JsonNode bigger = group("tennis", withMinimum(6), mara, ioana, radu);
        JsonNode full = create(andrei, doubles(bigger, today.plusDays(4)));
        open(full);
        ok(signUp(mara, full, null));
        ok(signUp(ioana, full, null));
        ok(signUp(radu, full, null));
        close(full);
        assertThat(belowMinimum(ok(detail(andrei, full))).isNull()).isTrue();

        JsonNode noMinimum = group("tennis", null, mara);
        JsonNode alone = create(andrei, doubles(noMinimum, today.plusDays(5)));
        open(alone);
        close(alone);
        assertThat(belowMinimum(ok(detail(andrei, alone))).isNull()).isTrue();
        assertThat(types(andrei)).doesNotContain("not_enough_players");
    }

    @Test
    void theReminderGoesOnceOnlyToMembersWhoHaveNotAnswered() throws Exception {
        JsonNode group = group("tennis", null, mara, ioana, radu, elena);
        JsonNode game = create(andrei, doubles(group, today.plusDays(3)));
        times(game, "-4 hours", "4 hours", "5 hours");
        assertThat(signUps.advanceDue()).isEqualTo(1); // opens
        ok(signUp(mara, game, null));
        ok(notThisWeek(radu, game));
        assertThat(signUps.remindDue())
                .as("too early: more than 3 hours before closing")
                .isZero();

        jdbc.update("UPDATE games SET sign_up_closes_at = now() + interval '2 hours' WHERE id = ?::uuid", id(game));
        assertThat(signUps.remindDue()).isEqualTo(1);
        assertThat(types(ioana)).containsExactly("sign_up_open", "sign_up_reminder");
        assertThat(types(elena)).containsExactly("sign_up_open", "sign_up_reminder");
        assertThat(types(mara)).doesNotContain("sign_up_reminder");
        assertThat(types(radu)).as("not this week").doesNotContain("sign_up_reminder");
        assertThat(types(andrei)).doesNotContain("sign_up_reminder");
        assertThat(notifications(ioana).getFirst())
                .startsWith("sign_up_reminder: Înscrierea la Tenis dublu, ")
                .endsWith(". Înscrie-te sau alege „Nu săptămâna asta”.");
        assertThat(notifications(elena).getFirst()).startsWith("sign_up_reminder: Sign-up for Tennis doubles on ");

        assertThat(signUps.remindDue()).as("once").isZero();
        assertThat(types(ioana)).containsExactly("sign_up_open", "sign_up_reminder");
    }

    @Test
    void noReminderWhenSignUpOpensWithinTheLastThreeHours() throws Exception {
        JsonNode group = group("tennis", null, mara);
        JsonNode game = create(andrei, doubles(group, today.plusDays(3)));
        times(game, "-1 minute", "2 hours", "3 hours");
        assertThat(signUps.advanceDue()).isEqualTo(1);
        assertThat(signUps.remindDue()).isZero();
        assertThat(types(mara)).containsExactly("sign_up_open");
    }
}
