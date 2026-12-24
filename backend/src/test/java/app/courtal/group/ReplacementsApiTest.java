package app.courtal.group;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.Replacements;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-158: replacements in waves (F4). Tennis doubles of Andrei's group: Mara, Ioana and Radu play, Elena (and
 * sometimes Dan) wait among the reserves. The waves move on when the test runs the job with their time moved back.
 */
class ReplacementsApiTest extends SignUpTestSupport {

    @Autowired
    Replacements replacements;

    ObjectNode waves(int minutes, String lastWave) {
        return settings("first_come", null, false).put("waveMinutes", minutes).put("lastWave", lastWave);
    }

    /** A decided doubles game, five days away: Mara, Ioana and Radu play, these people wait as reserves. */
    JsonNode decidedGame(JsonNode group, Person... reserves) throws Exception {
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)));
        open(game);
        ok(signUp(mara, game, null));
        ok(signUp(ioana, game, null));
        ok(signUp(radu, game, null));
        for (Person p : reserves) {
            ok(signUp(p, game, null));
        }
        close(game);
        return game;
    }

    /** The next wave is due now. */
    void nextWave(JsonNode game) {
        jdbc.update(
                "UPDATE replacements SET next_wave_at = now() - interval '1 second'"
                        + " WHERE game_id = ?::uuid AND status = 'running'",
                id(game));
        assertThat(replacements.advanceDue()).isEqualTo(1);
    }

    JsonNode replacement(JsonNode game) throws Exception {
        JsonNode list = list(game).get("replacements");
        return list.isEmpty() ? null : list.get(0);
    }

    HttpResponse<String> take(Person who, JsonNode game, String offerId) throws Exception {
        return call(who.token(), "POST", "/api/v1/games/" + id(game) + "/spot-offers/" + offerId + "/take", null);
    }

    JsonNode myOffers(Person who) throws Exception {
        return ok(call(who.token(), "GET", "/api/v1/me/spot-offers", null));
    }

    @Test
    void theWavesGoOnUntilNobodyIsLeftAndAnOfferLastsUntilTheGame() throws Exception {
        JsonNode group = group("tennis", waves(30, "nobody"), mara, ioana, radu, elena, dan);
        JsonNode game = decidedGame(group, elena);
        assertProblem(
                call(
                        andrei.token(),
                        "POST",
                        "/api/v1/games/" + id(game) + "/replacements",
                        json.createObjectNode().putNull("positionId")),
                409,
                "no-free-spot");

        // Mara leaves: her spot goes to the reserves first.
        ok(leave(mara, game));
        JsonNode r = replacement(game);
        assertThat(r.get("status").asString()).isEqualTo("running");
        assertThat(r.get("wave").asInt()).isEqualTo(1);
        assertThat(r.get("nextWaveAt").isNull()).isFalse();
        assertThat(list(game).get("openPositions").get(0).get("open").asInt())
                .as("a spot with a replacement running is not counted")
                .isZero();
        String offer = r.get("offerId").asString();
        assertThat(types(elena)).contains("spot_offer");
        assertThat(notifications(elena).getFirst())
                .startsWith("spot_offer: A spot opened in Tennis doubles on ")
                .endsWith(". The first to take it plays.");
        assertThat(myOffers(elena).get(0).get("wave").asInt()).isEqualTo(1);
        assertThat(ok(detail(elena, game)).get("mySpotOffers")).hasSize(1);
        assertThat(myOffers(dan)).isEmpty();
        assertProblem(
                call(
                        andrei.token(),
                        "POST",
                        "/api/v1/games/" + id(game) + "/replacements",
                        json.createObjectNode().putNull("positionId")),
                409,
                "no-free-spot");

        // Wave 2: the members who did not say no. Mara left, so she is not asked.
        nextWave(game);
        assertThat(replacement(game).get("wave").asInt()).isEqualTo(2);
        JsonNode dans = myOffers(dan);
        assertThat(dans).hasSize(1);
        assertThat(dans.get(0).get("wave").asInt()).isEqualTo(2);
        assertThat(dans.get(0).get("nextWaveAt").isNull()).isFalse();
        assertThat(myOffers(elena)).as("earlier waves keep the offer").hasSize(1);
        assertThat(myOffers(mara)).isEmpty();
        assertThat(ok(detail(dan, game)).get("myStatus").isNull())
                .as("an offer lets Dan open the game sheet")
                .isTrue();

        // Wave 3, nobody: every wave passed, and Andrei is told.
        nextWave(game);
        JsonNode none = replacement(game);
        assertThat(none.get("status").asString()).isEqualTo("no_taker");
        assertThat(none.get("wave").asInt()).isEqualTo(3);
        assertThat(none.get("nextWaveAt").isNull()).isTrue();
        assertThat(notifications(andrei).getFirst())
                .startsWith("spot_filled: Nobody took the free spot in Tennis doubles on ")
                .endsWith(". Share the invite to find someone.");

        // The offer lasts until the game: Dan takes it, and only once.
        assertProblem(take(radu, game, offer), 404, "offer-not-found");
        JsonNode taken = ok(take(dan, game, offer));
        assertThat(taken.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(taken.get("mySpotOffers")).isEmpty();
        assertThat(inChat(dan, game)).isTrue();
        assertProblem(take(elena, game, offer), 409, "offer-taken");
        assertThat(notifications(elena).getFirst()).startsWith("spot_filled: The free spot in Tennis doubles on ");
        assertThat(notifications(andrei).getFirst())
                .startsWith("spot_filled: Dan took the free spot in Tennis doubles on ");
        JsonNode after = list(game);
        assertThat(after.get("replacements")).isEmpty();
        assertThat(names(after.get("playing"))).containsExactly("Andrei", "Ioana", "Radu", "Dan");
        assertThat(after.get("playing").get(3).get("reason").asString()).isEqualTo("took_offered_spot");
        assertThat(names(after.get("reserves"))).containsExactly("Elena");
    }

    @Test
    void aReserveTakesTheSpotInTheFirstWave() throws Exception {
        JsonNode group = group("tennis", waves(30, "nobody"), mara, ioana, radu, elena, dan);
        JsonNode game = decidedGame(group, elena);
        ok(notThisWeek(radu, game)); // Radu had a spot: leaving opens it

        String offer = replacement(game).get("offerId").asString();
        assertThat(myOffers(dan)).as("wave 1 is only the reserves").isEmpty();
        JsonNode taken = ok(take(elena, game, offer));
        assertThat(taken.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(taken.get("myReservePlace").isNull()).isTrue();
        assertThat(list(game).get("replacements")).isEmpty();
        assertThat(replacements.advanceDue())
                .as("no wave after the spot is taken")
                .isZero();
        assertThat(myOffers(dan)).isEmpty();
    }

    @Test
    void offersAreWrittenInEachPersonsLanguage() throws Exception {
        // Ioana reads Romanian: she waits among the reserves this time.
        JsonNode group = group("tennis", waves(30, "nobody"), mara, ioana, radu, elena);
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)));
        open(game);
        ok(signUp(mara, game, null));
        ok(signUp(radu, game, null));
        ok(signUp(elena, game, null));
        ok(signUp(ioana, game, null));
        close(game);
        ok(leave(mara, game));
        assertThat(notifications(ioana).getFirst())
                .startsWith("spot_offer: S-a eliberat un loc la Tenis dublu, ")
                .endsWith(". Primul care îl ia joacă.");
        ok(take(ioana, game, replacement(game).get("offerId").asString()));
        assertThat(notifications(andrei).getFirst()).startsWith("spot_filled: Ioana took the free spot");
    }

    @Test
    void twoPeopleTakingTheSameSpotAtOnceOneWins() throws Exception {
        JsonNode group = group("tennis", waves(30, "nobody"), mara, ioana, radu, elena, dan);
        JsonNode game = decidedGame(group, elena, dan);
        ok(leave(mara, game));
        String offer = replacement(game).get("offerId").asString();

        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Callable<HttpResponse<String>>> both =
                    List.of(() -> take(elena, game, offer), () -> take(dan, game, offer));
            List<Integer> codes = new ArrayList<>();
            for (Future<HttpResponse<String>> f : pool.invokeAll(both)) {
                codes.add(f.get().statusCode());
            }
            assertThat(codes).containsExactlyInAnyOrder(200, 409);
        } finally {
            pool.shutdownNow();
        }
        JsonNode list = list(game);
        assertThat(list.get("playing")).hasSize(4);
        assertThat(list.get("reserves")).hasSize(1);
    }

    @Test
    void aDropoutAnHourBeforeTheGameSendsEveryWaveTogether() throws Exception {
        JsonNode group = group("tennis", waves(60, "nobody"), mara, ioana, radu, elena, dan);
        JsonNode game = decidedGame(group, elena);
        jdbc.update("UPDATE games SET starts_at = now() + interval '1 hour' WHERE id = ?::uuid", id(game));

        ok(leave(radu, game));
        JsonNode r = replacement(game);
        assertThat(r.get("wave").asInt()).isEqualTo(3);
        assertThat(r.get("nextWaveAt").isNull()).isTrue();
        assertThat(r.get("status").asString())
                .as("the reserve and Dan still have the offer")
                .isEqualTo("running");
        assertThat(myOffers(elena)).hasSize(1);
        assertThat(myOffers(dan)).hasSize(1);
        assertThat(types(andrei)).doesNotContain("spot_filled");
    }

    @Test
    void theLastWaveOpensThePositionToEveryone() throws Exception {
        JsonNode group = group("football", waves(30, "everyone"), mara, ioana);
        // Football 6v6: Andrei in goal, Vlad by name in defence; Mara and Ioana sign up up front.
        JsonNode game =
                create(andrei, football(today.plusDays(5), "19:00", false).put("groupId", id(group)));
        open(game);
        ok(signUp(mara, game, "fwd"));
        ok(signUp(ioana, game, "fwd"));
        close(game);
        ok(leave(mara, game));

        // No reserves and no other member to ask: the empty waves pass at once, to the last one.
        JsonNode r = replacement(game);
        assertThat(r.get("positionId").asString()).isEqualTo("fwd");
        assertThat(r.get("wave").asInt()).isEqualTo(3);
        assertThat(r.get("status").asString()).isEqualTo("running");
        JsonNode open = ok(detail(andrei, game));
        assertThat(open.get("openToEveryone").asBoolean()).isTrue();
        JsonNode stranger = ok(ask(radu, game, "fwd"));
        assertThat(stranger.get("status").asString())
                .as("strangers ask, the organiser approves (D2)")
                .isEqualTo("requested");
    }
}
