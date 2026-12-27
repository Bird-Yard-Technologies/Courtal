package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/** Join requests and roster changes: every transition, the forbidden ones and the race for the last spot. */
class RosterApiTest extends GameTestSupport {

    Person andrei;
    Person mara;
    Person ioana;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
        ioana = person("ioana", "en");
    }

    String membershipOf(Person organiser, JsonNode game, Person who) throws Exception {
        JsonNode sheet = ok(detail(organiser, game));
        for (JsonNode r : sheet.get("requests")) {
            if (r.get("player").get("userId").asString().equals(who.id().toString())) {
                return r.get("membershipId").asString();
            }
        }
        for (JsonNode p : sheet.get("players")) {
            if (who.id().toString().equals(p.get("userId").asString())) {
                return p.get("membershipId").asString();
            }
        }
        throw new AssertionError(who + " is not in " + sheet);
    }

    // ---------------------------------------------------------------- asking from the public list

    @Test
    void askingFromThePublicListWaitsForTheOrganiser() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));

        JsonNode result = ok(ask(mara, game, "def"));
        assertThat(result.get("status").asString()).isEqualTo("requested");
        assertThat(result.get("positionId").asString()).isEqualTo("def");

        JsonNode sheet = ok(detail(andrei, game));
        assertThat(sheet.get("requests")).hasSize(1);
        JsonNode request = sheet.get("requests").get(0);
        assertThat(request.get("player").get("firstName").asString()).isEqualTo("Mara");
        assertThat(request.get("source").asString()).isEqualTo("public_list");
        assertThat(request.get("positionFull").asBoolean()).isFalse();
        assertThat(ok(detail(mara, game)).get("myStatus").asString()).isEqualTo("requested");

        assertThat(recorded.of(GameEvents.JoinRequested.class)).singleElement().satisfies(e -> {
            assertThat(e.userId()).isEqualTo(mara.id());
            assertThat(e.source()).isEqualTo(MembershipSource.public_list);
        });
    }

    @Test
    void onlyPublicPositionsWithAFreeSpotAndOnlyOnce() throws Exception {
        ObjectNode body = football(tomorrow, "19:00", true, "gk", "def");
        ((ArrayNode) body.get("namedPlayers"))
                .addObject()
                .put("positionId", "gk")
                .put("name", "Radu");
        JsonNode game = create(andrei, body);

        assertThat(ask(mara, game, "mid").statusCode()).isEqualTo(400);
        assertThat(ask(mara, game, null).statusCode()).isEqualTo(400);
        assertProblem(ask(mara, game, "gk"), 409, "position-full");
        ok(ask(mara, game, "def"));
        assertProblem(ask(mara, game, "def"), 409, "already-joined");
        assertProblem(ask(andrei, game, "def"), 409, "already-joined");

        JsonNode singles = create(andrei, singles(tomorrow, "10:00"));
        assertThat(ask(mara, singles, "def").statusCode()).isEqualTo(400);
        ok(ask(mara, singles, null));
    }

    @Test
    void privateGamesCannotBeAskedFor() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", false));
        assertProblem(ask(mara, game, "def"), 404, "game-not-found");
        assertProblem(detail(mara, game), 404, "game-not-found");
    }

    @Test
    void cancelledPastAndFindOneLaterGamesCannotBeAskedFor() throws Exception {
        JsonNode cancelled = create(andrei, football(tomorrow, "19:00", true, "def"));
        ok(call(andrei.token(), "POST", "/api/v1/games/" + cancelled.get("id").asString() + "/cancel", null));
        assertProblem(ask(mara, cancelled, "def"), 409, "game-cancelled");

        JsonNode past = create(andrei, football(tomorrow, "20:00", true, "def"));
        moveToThePast(past);
        assertProblem(ask(mara, past, "def"), 409, "game-past");

        ObjectNode later = singles(tomorrow, "10:00");
        later.putNull("day").putNull("startTime").put("court", "find_later");
        later.putArray("candidateDays").add(tomorrow.toString());
        later.putArray("timeWindowIds").add("evening");
        assertProblem(ask(mara, create(andrei, later), null), 409, "time-not-set");
    }

    @Test
    void aDeclinedOrRemovedPlayerCannotAskAgainButSomeoneWhoCancelledCan() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));

        ok(ask(mara, game, "def"));
        ok(act(andrei, game, membershipOf(andrei, game, mara), "decline"));
        assertProblem(ask(mara, game, "fwd"), 409, "request-declined");

        ok(ask(ioana, game, "def"));
        ok(leave(ioana, game));
        ok(ask(ioana, game, "fwd"));
    }

    // ---------------------------------------------------------------- the invite link (decision D2)

    @Test
    void withAnApprovalLinkFriendsAskForAnyFreeSpot() throws Exception {
        ObjectNode body = football(tomorrow, "19:00", false);
        body.put("linkJoin", "approval");
        JsonNode game = create(andrei, body);

        JsonNode result = ok(joinByLink(mara, game, "mid"));
        assertThat(result.get("status").asString()).isEqualTo("requested");
        JsonNode request = ok(detail(andrei, game)).get("requests").get(0);
        assertThat(request.get("source").asString()).isEqualTo("invite_link");
        assertThat(request.get("positionId").asString()).isEqualTo("mid");

        JsonNode after = ok(act(andrei, game, request.get("membershipId").asString(), "accept"));
        assertThat(after.get("requests")).isEmpty();
        assertThat(after.get("players").toString()).contains("Mara");
        assertThat(recorded.of(GameEvents.JoinRequested.class)).hasSize(1);
        assertThat(recorded.of(GameEvents.RequestAccepted.class)).hasSize(1);

        JsonNode instant = create(andrei, football(tomorrow, "20:00", false));
        assertThat(ok(joinByLink(ioana, instant, "mid")).get("status").asString())
                .isEqualTo("accepted");
        assertThat(recorded.of(GameEvents.PlayerJoined.class))
                .singleElement()
                .satisfies(e -> assertThat(e.userId()).isEqualTo(ioana.id()));
    }

    // ---------------------------------------------------------------- the player

    @Test
    void cancellingARequestAndLeavingOpenTheSpotAgain() throws Exception {
        JsonNode game = create(andrei, singles(tomorrow, "10:00"));

        ok(ask(mara, game, null));
        assertThat(leave(mara, game).statusCode()).isEqualTo(204);
        assertThat(ok(detail(mara, game)).get("myStatus").isNull()).isTrue();
        assertThat(recorded.of(GameEvents.RequestCancelled.class)).hasSize(1);

        ok(ask(ioana, game, null));
        ok(act(andrei, game, membershipOf(andrei, game, ioana), "accept"));
        assertThat(ok(detail(ioana, game)).get("spotsOpen").asInt()).isZero();
        assertThat(leave(ioana, game).statusCode()).isEqualTo(204);
        assertThat(ok(detail(ioana, game)).get("spotsOpen").asInt()).isEqualTo(1);
        assertThat(recorded.of(GameEvents.PlayerLeft.class))
                .singleElement()
                .satisfies(e -> assertThat(e.userId()).isEqualTo(ioana.id()));

        assertProblem(leave(ioana, game), 409, "nothing-to-cancel");
        assertProblem(leave(andrei, game), 409, "organiser-cannot-leave");
    }

    @Test
    void nobodyLeavesAPastOrCancelledGame() throws Exception {
        JsonNode game = create(andrei, singles(tomorrow, "10:00"));
        ok(ask(mara, game, null));
        ok(act(andrei, game, membershipOf(andrei, game, mara), "accept"));
        moveToThePast(game);
        assertProblem(leave(mara, game), 409, "game-past");
    }

    // ---------------------------------------------------------------- the organiser

    @Test
    void theOrganiserDeclinesAndRemoves() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));
        ok(ask(mara, game, "def"));
        ok(ask(ioana, game, "fwd"));

        JsonNode declined = ok(act(andrei, game, membershipOf(andrei, game, mara), "decline"));
        assertThat(declined.get("requests")).hasSize(1);
        assertThat(recorded.of(GameEvents.RequestDeclined.class))
                .singleElement()
                .satisfies(e -> {
                    assertThat(e.userId()).isEqualTo(mara.id());
                    assertThat(e.by()).isEqualTo(andrei.id());
                });

        String ioanaSpot = membershipOf(andrei, game, ioana);
        ok(act(andrei, game, ioanaSpot, "accept"));
        JsonNode removed = ok(act(andrei, game, ioanaSpot, "remove"));
        assertThat(removed.get("players").toString()).doesNotContain("Ioana");
        assertThat(ok(detail(ioana, game)).get("myStatus").isNull()).isTrue();
        assertThat(recorded.of(GameEvents.PlayerRemoved.class)).hasSize(1);

        // Both are told no here, and the link that lets others straight in asks the organiser for them (COURTAL-368).
        for (Person p : List.of(mara, ioana)) {
            assertThat(ok(detail(p, game)).get("turnedDown").asBoolean()).isTrue();
            assertProblem(ask(p, game, "def"), 409, "request-declined");
            assertThat(ok(joinByLink(p, game, "def")).get("status").asString()).isEqualTo("requested");
            assertThat(ok(detail(p, game)).get("turnedDown").asBoolean()).isFalse();
        }

        // Vlad, added by name, can be removed too.
        String vlad = null;
        for (JsonNode p : ok(detail(andrei, game)).get("players")) {
            if (p.get("guest").asBoolean()) {
                vlad = p.get("membershipId").asString();
            }
        }
        assertThat(ok(act(andrei, game, vlad, "remove")).get("players")).hasSize(1);
    }

    @Test
    void forbiddenMoves() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def"));
        ok(ask(mara, game, "def"));
        String request = membershipOf(andrei, game, mara);
        String organiserSpot = membershipOf(andrei, game, andrei);

        // A player cannot answer their own request, or anyone's.
        assertProblem(act(mara, game, request, "accept"), 404, "game-not-found");
        assertProblem(act(ioana, game, request, "decline"), 404, "game-not-found");
        // The organiser cannot be removed, and only waiting requests are answered.
        assertProblem(act(andrei, game, organiserSpot, "remove"), 409, "organiser-cannot-leave");
        assertProblem(act(andrei, game, request, "remove"), 409, "not-a-player");
        ok(act(andrei, game, request, "accept"));
        assertProblem(act(andrei, game, request, "accept"), 409, "not-a-request");
        assertProblem(act(andrei, game, request, "decline"), 409, "not-a-request");
        // A membership of another game.
        JsonNode other = create(andrei, football(tomorrow, "20:00", true, "def"));
        assertProblem(act(andrei, other, request, "remove"), 404, "member-not-found");
        assertThat(act(andrei, game, request, "promote").statusCode()).isEqualTo(400);
    }

    @Test
    void acceptingIntoAFullPositionFailsCleanly() throws Exception {
        ObjectNode body = football(tomorrow, "19:00", false);
        body.put("linkJoin", "approval");
        JsonNode game = create(andrei, body);
        // One goalkeeper spot left: Mara and Ioana both ask for it, Andrei accepts Mara.
        ok(joinByLink(mara, game, "gk"));
        ok(joinByLink(ioana, game, "gk"));
        ok(act(andrei, game, membershipOf(andrei, game, mara), "accept"));

        JsonNode waiting = ok(detail(andrei, game)).get("requests").get(0);
        assertThat(waiting.get("positionFull").asBoolean()).isTrue();
        assertProblem(act(andrei, game, waiting.get("membershipId").asString(), "accept"), 409, "position-full");
    }

    @Test
    void onlyOneOfTwoTakesTheLastSpot() throws Exception {
        for (int round = 0; round < 5; round++) {
            ObjectNode body = singles(tomorrow, "1" + round + ":00");
            JsonNode game = create(andrei, body);
            ok(ask(mara, game, null));
            ok(ask(ioana, game, null));
            String first = membershipOf(andrei, game, mara);
            String second = membershipOf(andrei, game, ioana);

            List<Integer> codes = race(
                    () -> act(andrei, game, first, "accept").statusCode(),
                    () -> act(andrei, game, second, "accept").statusCode());
            assertThat(codes).containsExactlyInAnyOrder(200, 409);
            assertThat(ok(detail(andrei, game)).get("players")).hasSize(2);
        }
    }

    @Test
    void anAcceptAndAnInstantJoinCannotBothTakeTheLastSpot() throws Exception {
        for (int round = 0; round < 5; round++) {
            ObjectNode body = singles(tomorrow, "1" + round + ":30");
            body.put("linkJoin", "instant");
            JsonNode game = create(andrei, body);
            ok(ask(mara, game, null));
            String request = membershipOf(andrei, game, mara);

            List<Integer> codes = race(
                    () -> act(andrei, game, request, "accept").statusCode(),
                    () -> joinByLink(ioana, game, null).statusCode());
            assertThat(codes).containsExactlyInAnyOrder(200, 409);
            assertThat(ok(detail(andrei, game)).get("players")).hasSize(2);
        }
    }

    @SafeVarargs
    private List<Integer> race(Callable<Integer>... calls) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(calls.length);
        try {
            CountDownLatch go = new CountDownLatch(1);
            List<Future<Integer>> futures = new ArrayList<>();
            for (Callable<Integer> c : calls) {
                futures.add(pool.submit(() -> {
                    go.await();
                    return c.call();
                }));
            }
            go.countDown();
            List<Integer> codes = new ArrayList<>();
            for (Future<Integer> f : futures) {
                codes.add(f.get());
            }
            return codes;
        } finally {
            pool.shutdown();
        }
    }

    // ---------------------------------------------------------------- what each person sees

    @Test
    void strangersSeeOnlyPublicPositionsAndNoOrganiserData() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def"));

        JsonNode stranger = ok(detail(mara, game));
        assertThat(stranger.get("openPositions")).hasSize(1);
        assertThat(stranger.get("openPositions").get(0).get("positionId").asString())
                .isEqualTo("def");
        assertThat(stranger.get("requests").isNull()).isTrue();
        assertThat(stranger.get("openToEveryone").isNull()).isTrue();
        assertThat(stranger.get("players").get(0).get("membershipId").isNull()).isTrue();
        assertThat(stranger.get("myStatus").isNull()).isTrue();
        assertThat(stranger.get("organiser").get("firstName").asString()).isEqualTo("Andrei");

        JsonNode organiser = ok(detail(andrei, game));
        assertThat(organiser.get("openPositions")).hasSize(4);
        assertThat(organiser.get("openToEveryone").asBoolean()).isTrue();
        assertThat(organiser.get("myStatus").asString()).isEqualTo("organiser");
        assertThat(organiser.get("players").get(0).get("membershipId").isNull()).isFalse();
        assertThat(organiser.toString()).doesNotContain("@example.com");
    }
}
