package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Split the cost (decision D9): the rounding, Paid toggles, requests and reminders only to unpaid players. */
class CostSplitApiTest extends GameTestSupport {

    @Test
    void sharesRoundUpToTheWholeRon() throws Exception {
        assertThat(CostSplits.share(200, 7)).isEqualTo(29);
        assertThat(CostSplits.share(200, 8)).isEqualTo(25);
        assertThat(CostSplits.share(1, 12)).isEqualTo(1);

        Person andrei = person("andrei", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false)); // Andrei and Vlad
        for (int i = 1; i <= 5; i++) {
            jdbc.update(
                    "INSERT INTO memberships (id, game_id, guest_name, role, status, source)"
                            + " VALUES (gen_random_uuid(), ?::uuid, ?, 'player', 'accepted', 'added_by_organiser')",
                    id(game),
                    "Friend " + i);
        }
        JsonNode split = ok(setSplit(andrei, game, 200, "cash", null));
        assertThat(split.get("filledSpots").asInt()).isEqualTo(7);
        assertThat(split.get("shareRon").asInt()).as("200 RON for 7 players").isEqualTo(29);
        assertThat(split.get("players")).as("everyone but the organiser").hasSize(6);
    }

    @Test
    void requestsAndRemindersGoOnlyToUnpaidPlayersWithAnAccount() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        ok(joinByLink(mara, game, "mid"));
        ok(joinByLink(ion, game, "mid"));

        JsonNode fresh = ok(call(andrei.token(), "GET", path(game), null));
        assertThat(fresh.get("priceRon").isNull()).isTrue();
        assertThat(fresh.get("shareRon").isNull()).isTrue();
        assertProblem(call(andrei.token(), "POST", requests(game), null), 409, "price-not-set");
        assertProblem(call(andrei.token(), "POST", reminders(game), null), 409, "requests-not-sent");

        String revolut = "https://revolut.me/andreipop";
        JsonNode split = ok(setSplit(andrei, game, 100, "revolut", revolut));
        assertThat(split.get("filledSpots").asInt()).isEqualTo(4);
        assertThat(split.get("shareRon").asInt()).isEqualTo(25);
        assertThat(split.get("method").asString()).isEqualTo("revolut");

        JsonNode sent = ok(call(andrei.token(), "POST", requests(game), null));
        assertThat(sent.get("requestsSentAt").isNull()).isFalse();
        assertThat(names(sent, "requested")).containsExactlyInAnyOrder("Mara", "Ion");
        assertThat(notes(mara, "payment_request"))
                .singleElement()
                .satisfies(n ->
                        assertThat(n.get("text").asString()).isEqualTo("Andrei ți-a cerut 25 RON pentru Fotbal 6v6"));
        assertThat(notes(ion, "payment_request"))
                .singleElement()
                .satisfies(n -> assertThat(n.get("text").asString())
                        .isEqualTo("Andrei asked you to pay 25 RON for Football 6v6"));
        assertThat(notes(andrei, "payment_request")).isEmpty();
        assertProblem(call(andrei.token(), "POST", requests(game), null), 409, "requests-already-sent");

        JsonNode hers = ok(call(mara.token(), "GET", myPayment(game), null));
        assertThat(hers.get("amountRon").asInt()).isEqualTo(25);
        assertThat(hers.get("paymentDetails").asString()).isEqualTo(revolut);
        assertThat(hers.get("organiserFirstName").asString()).isEqualTo("Andrei");
        assertThat(hers.get("title").asString()).isEqualTo("Fotbal 6v6");
        assertThat(hers.get("paid").asBoolean()).isFalse();
        assertProblem(call(andrei.token(), "GET", myPayment(game), null), 404, "payment-not-found");
        assertThat(ok(detail(mara, game)).toString())
                .as("payment details never in the public views")
                .doesNotContain(revolut);
        assertThat(ok(call(mara.token(), "GET", "/api/v1/games/" + id(game) + "/chat", null))
                        .toString())
                .doesNotContain(revolut);

        String marasSpot = membership(sent, "Mara");
        JsonNode marked = ok(call(
                andrei.token(),
                "PUT",
                path(game) + "/players/" + marasSpot,
                json.createObjectNode().put("paid", true)));
        assertThat(names(marked, "paid")).containsExactly("Mara");
        assertThat(ok(call(mara.token(), "GET", myPayment(game), null))
                        .get("paid")
                        .asBoolean())
                .isTrue();

        ok(call(andrei.token(), "POST", reminders(game), null));
        assertThat(notes(ion, "payment_reminder"))
                .singleElement()
                .satisfies(n ->
                        assertThat(n.get("text").asString()).isEqualTo("You still owe Andrei 25 RON for Football 6v6"));
        assertThat(notes(mara, "payment_reminder")).as("she paid").isEmpty();

        JsonNode chat = ok(call(andrei.token(), "GET", "/api/v1/games/" + id(game) + "/chat", null));
        List<String> keys = new ArrayList<>();
        ok(call(andrei.token(), "GET", "/api/v1/chats/" + chat.get("id").asString() + "/messages", null))
                .get("items")
                .forEach(m -> keys.add(
                        m.get("systemKey").isNull()
                                ? "text"
                                : m.get("systemKey").asString()));
        assertThat(keys)
                .containsExactly(
                        "payment_reminder", "payment_requested", "player_joined", "player_joined", "chat_opened");
    }

    @Test
    void aReminderAsksPeopleWhoJoinedAfterTheRequestsForTheCurrentShare() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        ok(joinByLink(mara, game, "mid"));
        ok(setSplit(andrei, game, 90, "cash", null));
        ok(call(andrei.token(), "POST", requests(game), null)); // 3 spots: 30 RON

        ok(joinByLink(ion, game, "mid"));
        ok(call(andrei.token(), "POST", reminders(game), null)); // 4 spots: 23 RON

        assertThat(notes(ion, "payment_request")).as("his first request").hasSize(1);
        assertThat(notes(ion, "payment_reminder")).isEmpty();
        assertThat(ok(call(ion.token(), "GET", myPayment(game), null))
                        .get("amountRon")
                        .asInt())
                .isEqualTo(23);
        assertThat(ok(call(mara.token(), "GET", myPayment(game), null))
                        .get("amountRon")
                        .asInt())
                .as("the reminder carries the current share")
                .isEqualTo(23);
        assertThat(ok(call(mara.token(), "GET", myPayment(game), null))
                        .get("paymentDetails")
                        .isNull())
                .isTrue();
    }

    @Test
    void onlyTheOrganiserAndOnlyWhileTheGameIsOn() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        ok(joinByLink(mara, game, "mid"));

        assertProblem(call(mara.token(), "GET", path(game), null), 404, "game-not-found");
        assertProblem(setSplit(mara, game, 100, "cash", null), 404, "game-not-found");
        assertProblem(call(mara.token(), "POST", requests(game), null), 404, "game-not-found");
        assertProblem(call(mara.token(), "GET", myPayment(game), null), 404, "payment-not-found");

        assertProblem(setSplit(andrei, game, 0, "cash", null), 400, "validation");
        // An unknown enum value in a JSON body makes the body unreadable, as everywhere in the API.
        assertProblem(setSplit(andrei, game, 100, "bitcoin", null), 400, "bad-request");
        assertProblem(
                call(
                        andrei.token(),
                        "PUT",
                        path(game) + "/players/" + java.util.UUID.randomUUID(),
                        json.createObjectNode().put("paid", true)),
                404,
                "member-not-found");

        ok(call(andrei.token(), "POST", "/api/v1/games/" + id(game) + "/cancel", null));
        assertProblem(setSplit(andrei, game, 100, "cash", null), 409, "game-cancelled");
    }

    // ---------------------------------------------------------------- helpers

    java.net.http.HttpResponse<String> setSplit(Person who, JsonNode game, int price, String method, String details)
            throws Exception {
        ObjectNode body = json.createObjectNode().put("priceRon", price).put("method", method);
        if (details == null) {
            body.putNull("paymentDetails");
        } else {
            body.put("paymentDetails", details);
        }
        return call(who.token(), "PUT", path(game), body);
    }

    List<JsonNode> notes(Person who, String type) throws Exception {
        List<JsonNode> found = new ArrayList<>();
        ok(call(who.token(), "GET", "/api/v1/me/notifications", null))
                .get("items")
                .forEach(n -> {
                    if (n.get("type").asString().equals(type)) {
                        found.add(n);
                    }
                });
        return found;
    }

    static List<String> names(JsonNode split, String flag) {
        List<String> names = new ArrayList<>();
        split.get("players").forEach(p -> {
            if (p.get(flag).asBoolean()) {
                names.add(p.get("firstName").asString());
            }
        });
        return names;
    }

    static String membership(JsonNode split, String name) {
        for (JsonNode p : split.get("players")) {
            if (p.get("firstName").asString().equals(name)) {
                return p.get("membershipId").asString();
            }
        }
        throw new AssertionError(name + " not in " + split);
    }

    static String id(JsonNode game) {
        return game.get("id").asString();
    }

    static String path(JsonNode game) {
        return "/api/v1/games/" + id(game) + "/cost-split";
    }

    static String requests(JsonNode game) {
        return "/api/v1/games/" + id(game) + "/payment-requests";
    }

    static String reminders(JsonNode game) {
        return "/api/v1/games/" + id(game) + "/payment-reminders";
    }

    static String myPayment(JsonNode game) {
        return "/api/v1/games/" + id(game) + "/my-payment";
    }
}
