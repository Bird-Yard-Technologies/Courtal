package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** The waiting list of a full game outside a group (COURTAL-424). */
class WaitingListTest extends GameTestSupport {

    @Test
    void whoWaitsIsOfferedTheSpotThatOpens() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ioana = person("ioana", "ro");
        Person dan = person("dan", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00").put("linkJoin", "instant"));

        assertProblem(waitByLink(ioana, game), 409, "spot-free");
        ok(joinByLink(mara, game, null));
        assertProblem(waitByLink(mara, game), 409, "already-joined");

        assertThat(ok(waitByLink(ioana, game)).get("place").asInt()).isEqualTo(1);
        assertThat(ok(waitByLink(dan, game)).get("place").asInt()).isEqualTo(2);
        assertThat(ok(waitByLink(ioana, game)).get("place").asInt())
                .as("asking twice keeps the place")
                .isEqualTo(1);

        JsonNode hers = ok(detail(ioana, game));
        assertThat(hers.get("myStatus").asString()).isEqualTo("reserve");
        assertThat(hers.get("myReservePlace").asInt()).isEqualTo(1);
        assertThat(hers.path("waiting").isEmpty())
                .as("only the organiser sees who waits")
                .isTrue();
        JsonNode his = ok(detail(andrei, game));
        assertThat(his.get("waiting").valueStream().map(JsonNode::asString)).containsExactly("Ioana", "Dan");
        assertThat(his.get("spotsOpen").asInt()).isZero();

        ok(leave(mara, game));
        assertThat(offers(mara, game)).as("she left").isEmpty();
        ok(leave(dan, game));
        assertThat(ok(detail(ioana, game)).get("mySpotOffers")).hasSize(1);

        ok(take(ioana, game));
        assertThat(ok(detail(ioana, game)).get("myStatus").asString()).isEqualTo("accepted");
        assertThat(ok(detail(andrei, game)).path("waiting").isEmpty()).isTrue();
        assertThat(recorded.of(GameEvents.SpotOffered.class)).hasSize(1);
    }

    @Test
    void twoAtOnceGetOneSpot() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        List<Person> both = List.of(person("ioana", "ro"), person("dan", "ro"));
        JsonNode game = create(andrei, singles(tomorrow, "18:00").put("linkJoin", "instant"));
        ok(joinByLink(mara, game, null));
        for (Person p : both) {
            ok(waitByLink(p, game));
        }
        assertThat(invite(both.get(0), game).get("spotOffered").asBoolean()).isFalse();
        ok(leave(mara, game));
        assertThat(invite(both.get(0), game).get("spotOffered").asBoolean()).isTrue();
        assertThat(invite(mara, game).get("spotOffered").asBoolean()).isFalse();

        List<Callable<Integer>> tries = both.stream()
                .<Callable<Integer>>map(p -> {
                    String offer = offers(p, game).get(0).get("id").asString();
                    return () -> take(p, game, offer).statusCode();
                })
                .toList();
        ExecutorService pool = Executors.newFixedThreadPool(2);
        int in = 0;
        for (Future<Integer> f : pool.invokeAll(tries)) {
            in += f.get() < 300 ? 1 : 0;
        }
        pool.shutdown();
        assertThat(in).isEqualTo(1);
        assertThat(ok(detail(andrei, game)).get("players")).hasSize(2);
        assertThat(ok(detail(andrei, game)).get("waiting"))
                .as("the other still waits")
                .hasSize(1);
    }

    @Test
    void theOrganiserWhoAcceptsPlayersIsAsked() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ioana = person("ioana", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00"));
        ok(ask(mara, game, null));
        ok(act(andrei, game, request(andrei, game), "accept"));
        ok(call(
                ioana.token(),
                "POST",
                "/api/v1/games/" + game.get("id").asString() + "/waiting-list",
                json.createObjectNode()));
        ok(leave(mara, game));
        assertThat(offers(ioana, game).get(0).get("asksOrganiser").asBoolean()).isTrue();
        assertThat(texts(ioana, "spot_offer"))
                .singleElement()
                .satisfies(text -> assertThat(text).endsWith("Deschide meciul ca să îl ceri."));

        ok(take(ioana, game));
        assertThat(ok(detail(ioana, game)).get("myStatus").asString()).isEqualTo("requested");
        assertThat(offers(ioana, game)).isEmpty();
        ok(act(andrei, game, request(andrei, game), "accept"));
        assertThat(ok(detail(ioana, game)).get("myStatus").asString()).isEqualTo("accepted");
    }

    /** COURTAL-428: "we will tell you" is kept, and the organiser hears who came. */
    @Test
    void whoWaitsHearsThatASpotOpened() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ioana = person("ioana", "ro");
        Person dan = person("dan", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00").put("linkJoin", "instant"));
        ok(joinByLink(mara, game, null));
        ok(waitByLink(ioana, game));
        ok(waitByLink(dan, game));
        assertThat(texts(ioana, "spot_offer")).isEmpty();

        ok(leave(mara, game));
        assertThat(texts(ioana, "spot_offer"))
                .singleElement()
                .satisfies(text -> assertThat(text)
                        .startsWith("S-a eliberat un loc la ")
                        .endsWith(", la 18:00. Primul care îl ia joacă."));
        assertThat(texts(dan, "spot_offer")).hasSize(1);
        assertThat(texts(mara, "spot_offer")).isEmpty();

        String offer = offers(ioana, game).get(0).get("id").asString();
        ok(take(ioana, game, offer));
        assertThat(ok(take(ioana, game, offer)).get("myStatus").asString())
                .as("the answer was lost, and she taps again")
                .isEqualTo("accepted");
        assertThat(texts(dan, "spot_filled")).hasSize(1);
        assertThat(texts(andrei, "spot_filled"))
                .singleElement()
                .satisfies(text -> assertThat(text).contains("Ioana"));
        assertProblem(take(dan, game, offer), 409, "offer-taken");
    }

    @Test
    void anOfferEndsWhenTheOrganiserFillsTheSpotAndStartsWhenTheyFreeOne() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ioana = person("ioana", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00").put("linkJoin", "instant"));
        String path = "/api/v1/games/" + game.get("id").asString();
        ok(joinByLink(mara, game, null));
        ok(waitByLink(ioana, game));
        ok(leave(mara, game));
        assertThat(offers(ioana, game)).hasSize(1);

        ok(call(andrei.token(), "PUT", path, singles(tomorrow, "18:00", "Gigi").put("linkJoin", "instant")));
        assertThat(offers(ioana, game)).isEmpty();
        assertThat(invite(ioana, game).get("spotOffered").asBoolean()).isFalse();
        assertThat(invite(ioana, game).get("myWaitingPlace").asInt()).isEqualTo(1);

        ok(call(andrei.token(), "PUT", path, singles(tomorrow, "18:00").put("linkJoin", "instant")));
        assertThat(offers(ioana, game)).hasSize(1);
    }

    /** COURTAL-430: singles becomes doubles, so two spots open for the two who wait. */
    @Test
    void twoSpotsAtOnceAreOneMessageAndNobodyWhoIsInHearsTheyWereTaken() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ioana = person("ioana", "ro");
        Person dan = person("dan", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00").put("linkJoin", "instant"));
        ok(joinByLink(mara, game, null));
        ok(waitByLink(ioana, game));
        ok(waitByLink(dan, game));

        ok(call(
                andrei.token(),
                "PUT",
                "/api/v1/games/" + game.get("id").asString(),
                singles(tomorrow, "18:00").put("formatId", "doubles").put("linkJoin", "instant")));
        assertThat(texts(ioana, "spot_offer")).hasSize(1);
        assertThat(texts(dan, "spot_offer")).hasSize(1);

        for (Person p : List.of(ioana, dan)) {
            ok(take(p, game, offers(p, game).get(0).get("id").asString()));
            assertThat(ok(detail(p, game)).get("myStatus").asString()).isEqualTo("accepted");
        }
        assertThat(texts(ioana, "spot_filled")).isEmpty();
        assertThat(texts(dan, "spot_filled")).isEmpty();
    }

    @Test
    void somebodyTakenOutDoesNotWait() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ioana = person("ioana", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00").put("linkJoin", "instant"));
        ok(joinByLink(mara, game, null));
        String spot = ok(detail(andrei, game))
                .get("players")
                .valueStream()
                .filter(p -> "Mara".equals(p.get("firstName").asString()))
                .findFirst()
                .orElseThrow()
                .get("membershipId")
                .asString();
        ok(act(andrei, game, spot, "remove"));
        ok(joinByLink(ioana, game, null));
        assertProblem(waitByLink(mara, game), 409, "request-declined");
    }

    private List<String> texts(Person who, String type) throws Exception {
        return ok(call(who.token(), "GET", "/api/v1/me/notifications", null))
                .get("items")
                .valueStream()
                .filter(n -> type.equals(n.get("type").asString()))
                .map(n -> n.get("text").asString())
                .toList();
    }

    private String request(Person organiser, JsonNode game) throws Exception {
        return ok(detail(organiser, game))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
    }

    private HttpResponse<String> waitByLink(Person p, JsonNode game) throws Exception {
        return call(
                p.token(),
                "POST",
                "/api/v1/invites/" + game.get("code").asString() + "/waiting-list",
                json.createObjectNode());
    }

    private JsonNode offers(Person p, JsonNode game) {
        try {
            JsonNode mine = ok(call(p.token(), "GET", "/api/v1/me/spot-offers", null));
            return mine.isArray() ? mine : mine.get("items");
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private HttpResponse<String> take(Person p, JsonNode game) throws Exception {
        return take(p, game, offers(p, game).get(0).get("id").asString());
    }

    private HttpResponse<String> take(Person p, JsonNode game, String offer) throws Exception {
        return call(
                p.token(),
                "POST",
                "/api/v1/games/" + game.get("id").asString() + "/spot-offers/" + offer + "/take",
                null);
    }

    private JsonNode invite(Person who, JsonNode game) throws Exception {
        return ok(call(
                who.token(), "GET", "/api/v1/public/invites/" + game.get("code").asString(), null));
    }
}
