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
        // In the game, without a request: nothing, and no error (COURTAL-321). A stranger learns nothing.
        assertThat(call(andrei.token(), "GET", myPayment(game), null).statusCode())
                .isEqualTo(204);
        assertProblem(call(person("vlad", "ro").token(), "GET", myPayment(game), null), 404, "payment-not-found");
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
    void aCorrectedPriceReachesWhoeverHasNotPaid() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        ok(joinByLink(mara, game, "mid"));
        ok(joinByLink(ion, game, "def"));
        ok(setSplit(andrei, game, 8550, "cash", null));
        JsonNode sent = ok(call(andrei.token(), "POST", requests(game), null));
        ok(call(
                andrei.token(),
                "PUT",
                path(game) + "/players/" + membership(sent, "Ion"),
                json.createObjectNode().put("paid", true)));

        ok(setSplit(andrei, game, 86, "transfer", "RO49AAAA1B31007593840000"));
        JsonNode hers = ok(call(mara.token(), "GET", myPayment(game), null));
        assertThat(hers.get("amountRon").asInt()).isEqualTo(22);
        assertThat(hers.get("method").asString()).isEqualTo("transfer");
        JsonNode his = ok(call(ion.token(), "GET", myPayment(game), null));
        assertThat(his.get("paidRon").asInt()).as("what he paid stays").isEqualTo(2138);
        assertThat(his.get("differenceRon").asInt()).isEqualTo(2138 - 22);
        assertThat(notes(mara, "payment_request")).as("nobody is asked twice").hasSize(1);
        assertThat(notes(mara, "payment_reminder")).isEmpty();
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
        assertThat(notes(ion, "payment_request"))
                .as("asked as he joins (COURTAL-402)")
                .hasSize(1);
        assertThat(notes(mara, "payment_request")).as("she was asked already").hasSize(1);
        assertThat(ok(call(ion.token(), "GET", myPayment(game), null))
                        .get("amountRon")
                        .asInt())
                .isEqualTo(23);
        ok(call(andrei.token(), "POST", reminders(game), null)); // 4 spots: 23 RON

        assertThat(notes(ion, "payment_request")).as("his first request").hasSize(1);
        assertThat(notes(ion, "payment_reminder")).hasSize(1);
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
        assertThat(call(mara.token(), "GET", myPayment(game), null).statusCode())
                .isEqualTo(204);

        assertProblem(setSplit(andrei, game, 0, "cash", null), 400, "validation");
        // An unknown enum value in a JSON body makes the body unreadable, as everywhere in the API.
        assertProblem(setSplit(andrei, game, 100, "bitcoin", null), 400, "validation");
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

    /** Andrei's game with Mara, Ion and Vlad (by name), that Mara left after its late time; it has started. */
    JsonNode gameMaraLeftLate(Person andrei, Person mara, Person ion) throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "18:00", false).put("lateCancelHours", 12));
        ok(joinByLink(mara, game, "mid"));
        ok(joinByLink(ion, game, "mid"));
        startsIn(game, "3 hours");
        ok(leave(mara, game));
        startsIn(game, "-1 hours"); // still being played, so nothing finishes it meanwhile
        return game;
    }

    @Test
    void theOrganiserMayKeepALateLeaverInTheSplit() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        JsonNode game = gameMaraLeftLate(andrei, mara, ion);

        // Off by default: she is listed, and the others carry her part.
        JsonNode split = ok(setSplit(andrei, game, 100, "cash", null));
        assertThat(split.get("filledSpots").asInt()).isEqualTo(3);
        assertThat(split.get("shareRon").asInt()).isEqualTo(34);
        assertThat(names(split, "lateLeaver")).containsExactly("Mara");
        assertThat(names(split, "inSplit")).containsExactlyInAnyOrder("Vlad", "Ion");
        ok(call(andrei.token(), "POST", requests(game), null));
        assertThat(notes(mara, "payment_request")).isEmpty();

        JsonNode with = ok(include(andrei, game, membership(split, "Mara"), true));
        assertThat(with.get("filledSpots").asInt()).isEqualTo(4);
        assertThat(with.get("shareRon").asInt()).isEqualTo(25);
        assertThat(names(with, "inSplit")).containsExactlyInAnyOrder("Vlad", "Ion", "Mara");
        assertThat(names(with, "lateLeaver")).containsExactly("Mara");

        // Requests were out already: hers goes with the reminder, and Ion's is for the new share.
        ok(call(andrei.token(), "POST", reminders(game), null));
        assertThat(notes(mara, "payment_request")).hasSize(1);
        assertThat(ok(call(mara.token(), "GET", myPayment(game), null))
                        .get("amountRon")
                        .asInt())
                .isEqualTo(25);
        assertThat(ok(call(ion.token(), "GET", myPayment(game), null))
                        .get("amountRon")
                        .asInt())
                .isEqualTo(25);

        // Excused later, she still left late: the choice stays the organiser's.
        ok(call(
                andrei.token(),
                "PUT",
                "/api/v1/games/" + id(game) + "/attendance/" + membership(split, "Mara"),
                json.createObjectNode().put("attendance", "came")));
        assertThat(names(ok(call(andrei.token(), "GET", path(game), null)), "inSplit"))
                .contains("Mara");

        JsonNode without = ok(include(andrei, game, membership(split, "Mara"), false));
        assertThat(without.get("shareRon").asInt()).isEqualTo(34);
        ok(call(andrei.token(), "POST", reminders(game), null));
        assertThat(notes(mara, "payment_reminder")).as("left out again").isEmpty();
        // His two unread reminders are one notification, with the share as it is now.
        assertThat(notes(ion, "payment_reminder"))
                .singleElement()
                .satisfies(n ->
                        assertThat(n.get("text").asString()).isEqualTo("You still owe Andrei 34 RON for Football 6v6"));
    }

    @Test
    void anIncludedLateLeaverGetsTheFirstRequestLikeAPlayerAndCanBeMarkedPaid() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        JsonNode game = gameMaraLeftLate(andrei, mara, ion);
        JsonNode split = ok(setSplit(andrei, game, 100, "cash", null));
        String maras = membership(split, "Mara");
        ok(include(andrei, game, maras, true));

        JsonNode sent = ok(call(andrei.token(), "POST", requests(game), null));
        assertThat(names(sent, "requested")).containsExactlyInAnyOrder("Ion", "Mara");
        ok(call(
                andrei.token(),
                "PUT",
                path(game) + "/players/" + maras,
                json.createObjectNode().put("paid", true)));
        ok(call(andrei.token(), "POST", reminders(game), null));
        assertThat(notes(mara, "payment_reminder")).as("she paid").isEmpty();
    }

    @Test
    void onlySomeoneWhoLeftLateCanBeIncluded() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false).put("lateCancelHours", 2));
        ok(joinByLink(mara, game, "mid"));
        ok(joinByLink(ion, game, "mid"));
        JsonNode split = ok(setSplit(andrei, game, 100, "cash", null));
        startsIn(game, "5 hours");
        ok(leave(mara, game)); // before the late time
        startsIn(game, "-1 hours");

        assertProblem(include(andrei, game, membership(split, "Mara"), true), 404, "member-not-found");
        assertProblem(include(andrei, game, membership(split, "Ion"), true), 409, "not-a-late-leaver");
        assertProblem(include(ion, game, membership(split, "Ion"), true), 404, "game-not-found");
        assertProblem(include(andrei, game, java.util.UUID.randomUUID().toString(), true), 404, "member-not-found");
        assertThat(ok(call(andrei.token(), "GET", path(game), null))
                        .get("shareRon")
                        .asInt())
                .isEqualTo(34);
    }

    @Test
    void aLateLeaverWhoComesBackStartsAgainAsAPlayer() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        JsonNode game = gameMaraLeftLate(andrei, mara, ion);
        ok(include(andrei, game, membership(ok(setSplit(andrei, game, 100, "cash", null)), "Mara"), true));
        startsIn(game, "1 hours");
        ok(joinByLink(mara, game, "mid"));

        JsonNode split = ok(call(andrei.token(), "GET", path(game), null));
        assertThat(split.get("filledSpots").asInt()).as("counted once").isEqualTo(4);
        assertThat(split.get("players")).hasSize(3);
        assertThat(names(split, "lateLeaver")).isEmpty();
    }

    @Test
    void whatAPlayerPaidStaysWhenTheOthersComeAndGo() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        ok(joinByLink(mara, game, "mid"));
        int before =
                ok(setSplit(andrei, game, 300, "cash", null)).get("shareRon").asInt();
        JsonNode sent = ok(call(andrei.token(), "POST", requests(game), null));
        ok(paid(andrei, game, membership(sent, "Mara"), true));

        ok(joinByLink(ion, game, "mid"));
        JsonNode split = ok(call(andrei.token(), "GET", path(game), null));
        int now = split.get("shareRon").asInt();
        assertThat(now).isLessThan(before);
        assertThat(player(split, "Mara").get("paidRon").asInt()).isEqualTo(before);
        assertThat(player(split, "Mara").get("differenceRon").asInt()).isEqualTo(before - now);
        JsonNode hers = ok(call(mara.token(), "GET", myPayment(game), null));
        assertThat(hers.get("amountRon").asInt()).as("both see the same share").isEqualTo(now);
        assertThat(hers.get("differenceRon").asInt()).isEqualTo(before - now);
        // Marked again: the difference is settled.
        split = ok(paid(andrei, game, membership(split, "Mara"), true));
        assertThat(player(split, "Mara").get("differenceRon").asInt()).isZero();

        // She leaves: her money is still there to give back, and she is not in the split.
        String hersBefore = membership(split, "Mara");
        assertThat(call(mara.token(), "DELETE", "/api/v1/games/" + id(game) + "/my-spot", null)
                        .statusCode())
                .isEqualTo(204);
        split = ok(call(andrei.token(), "GET", path(game), null));
        assertThat(split.get("shareRon").asInt()).isEqualTo(before);
        assertThat(player(split, "Mara").get("left").asBoolean()).isTrue();
        assertThat(player(split, "Mara").get("inSplit").asBoolean()).isFalse();
        assertThat(player(split, "Mara").get("differenceRon").asInt()).isEqualTo(now);

        // Back in: what she paid counts, once.
        ok(joinByLink(mara, game, "mid"));
        split = ok(call(andrei.token(), "GET", path(game), null));
        assertThat(split.get("players")).hasSize(sent.get("players").size() + 1);
        assertThat(membership(split, "Mara")).isNotEqualTo(hersBefore);
        assertThat(player(split, "Mara").get("paidRon").asInt()).isEqualTo(now);
        assertThat(ok(call(mara.token(), "GET", myPayment(game), null))
                        .get("paid")
                        .asBoolean())
                .isTrue();

        // Gone again, and the money given back: she is off the list.
        call(mara.token(), "DELETE", "/api/v1/games/" + id(game) + "/my-spot", null);
        split = ok(call(andrei.token(), "GET", path(game), null));
        split = ok(paid(andrei, game, membership(split, "Mara"), false));
        assertThat(names(split, "left")).isEmpty();
        assertThat(split.get("players")).hasSize(sent.get("players").size());
    }

    /** COURTAL-416. */
    @Test
    void whoPaidStaysOnTheListOfACancelledGame() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        ok(joinByLink(mara, game, "mid"));
        ok(joinByLink(ion, game, "mid"));
        int share =
                ok(setSplit(andrei, game, 200, "cash", null)).get("shareRon").asInt();
        JsonNode sent = ok(call(andrei.token(), "POST", requests(game), null));
        ok(paid(andrei, game, membership(sent, "Mara"), true));

        ok(call(andrei.token(), "POST", "/api/v1/games/" + id(game) + "/cancel", null));

        assertThat(notes(mara, "game_cancelled"))
                .singleElement()
                .satisfies(n -> assertThat(n.get("text").asString())
                        .endsWith(" Ai plătit " + share + " RON. Vorbește cu Andrei despre bani."));
        assertThat(notes(ion, "game_cancelled"))
                .singleElement()
                .satisfies(n -> assertThat(n.get("text").asString()).doesNotContain("RON"));
        JsonNode split = ok(call(andrei.token(), "GET", path(game), null));
        assertThat(split.get("players")).as("only who paid").hasSize(1);
        assertThat(player(split, "Mara").get("differenceRon").asInt())
                .as("all of it is to give back")
                .isEqualTo(share);
        assertThat(ok(call(mara.token(), "GET", myPayment(game), null))
                        .get("differenceRon")
                        .asInt())
                .isEqualTo(share);

        String organised = "/api/v1/me/games?role=organised";
        assertThat(ok(call(andrei.token(), "GET", organised, null)).get("items"))
                .as("the organiser still finds the game")
                .singleElement()
                .satisfies(g -> assertThat(g.get("status").asString()).isEqualTo("cancelled"));
        assertThat(ok(call(andrei.token(), "GET", organised + "&when=past", null))
                        .get("items"))
                .isEmpty();

        split = ok(paid(andrei, game, membership(split, "Mara"), false));
        assertThat(split.get("players")).as("given back").isEmpty();
        assertThat(ok(call(andrei.token(), "GET", organised, null)).get("items"))
                .isEmpty();
    }

    /** COURTAL-416. */
    @Test
    void aReminderReachesWhoPaidLessThanTheShareNow() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        ok(joinByLink(mara, game, "mid"));
        int before =
                ok(setSplit(andrei, game, 90, "cash", null)).get("shareRon").asInt();
        JsonNode sent = ok(call(andrei.token(), "POST", requests(game), null));
        ok(paid(andrei, game, membership(sent, "Mara"), true));
        ok(call(andrei.token(), "POST", reminders(game), null));
        assertThat(notes(mara, "payment_reminder")).as("she owes nothing").isEmpty();

        int now = ok(setSplit(andrei, game, 180, "cash", null)).get("shareRon").asInt();
        ok(call(andrei.token(), "POST", reminders(game), null));
        assertThat(notes(mara, "payment_reminder"))
                .singleElement()
                .satisfies(n -> assertThat(n.get("text").asString())
                        .isEqualTo("Mai ai de plătit " + (now - before) + " RON lui Andrei pentru Fotbal 6v6"));
    }

    @Test
    void editingTheGameKeepsThePaidMarksOfTheFriendsAddedByName() throws Exception {
        Person andrei = person("andrei", "en");
        var body = football(tomorrow, "18:00", false);
        JsonNode game = create(andrei, body);
        JsonNode split = ok(setSplit(andrei, game, 100, "cash", null));
        JsonNode friend = split.get("players").get(0);
        assertThat(friend.get("userId").isNull()).isTrue();
        ok(paid(andrei, game, friend.get("membershipId").asString(), true));

        ok(call(andrei.token(), "PUT", "/api/v1/games/" + id(game), body.put("notes", "Bring water")));
        JsonNode after = ok(call(andrei.token(), "GET", path(game), null));
        assertThat(after.get("players")).hasSize(split.get("players").size());
        assertThat(names(after, "paid")).containsExactly(friend.get("firstName").asString());
        assertThat(names(after, "left")).isEmpty();
    }

    // ---------------------------------------------------------------- helpers

    java.net.http.HttpResponse<String> paid(Person who, JsonNode game, String membershipId, boolean paid)
            throws Exception {
        return call(
                who.token(),
                "PUT",
                path(game) + "/players/" + membershipId,
                json.createObjectNode().put("paid", paid));
    }

    static JsonNode player(JsonNode split, String name) {
        for (JsonNode one : split.get("players")) {
            if (one.get("firstName").asString().equals(name)) {
                return one;
            }
        }
        throw new AssertionError(name + " is not on the list");
    }

    void startsIn(JsonNode game, String interval) {
        jdbc.update("UPDATE games SET starts_at = now() + CAST(? AS interval) WHERE id = ?::uuid", interval, id(game));
    }

    java.net.http.HttpResponse<String> include(Person who, JsonNode game, String membershipId, boolean inSplit)
            throws Exception {
        return call(
                who.token(),
                "PUT",
                path(game) + "/late-leavers/" + membershipId,
                json.createObjectNode().put("inSplit", inSplit));
    }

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
