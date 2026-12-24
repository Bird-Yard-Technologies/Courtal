package app.courtal.group;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-155: attendance next to payments (F5). Andrei organises, Mara and Ioana play, and Radu is a stranger. Games
 * are created for tomorrow and then moved in time in the database, as the other game tests do.
 */
class AttendanceApiTest extends GameTestSupport {

    Person andrei;
    Person mara;
    Person ioana;
    Person radu;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
        ioana = person("ioana", "en");
        radu = person("radu", "ro");
    }

    // ---------------------------------------------------------------- helpers

    static String id(JsonNode node) {
        return node.get("id").asString();
    }

    /** A football group with the default sign-up settings: cancelling is late from the day before at 22:00. */
    JsonNode footballGroup(Person... members) throws Exception {
        ObjectNode body = json.createObjectNode()
                .put("name", "Fotbal joi")
                .put("sportId", "football")
                .put("cityId", "cluj")
                .put("linkJoin", "instant");
        HttpResponse<String> r = call(andrei.token(), "POST", "/api/v1/groups", body);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        JsonNode group = json.readTree(r.body());
        for (Person p : members) {
            ok(call(
                    p.token(),
                    "POST",
                    "/api/v1/group-invites/" + group.get("code").asString() + "/join",
                    null));
        }
        return group;
    }

    /**
     * Andrei's football game (Andrei in goal, Vlad by name in defence) with Mara and Ioana up front. In a group's game
     * they sign up (COURTAL-156), with sign-up open already.
     */
    JsonNode gameWithMaraAndIoana(ObjectNode body) throws Exception {
        JsonNode game = create(andrei, body);
        if (body.hasNonNull("groupId")) {
            jdbc.update("UPDATE games SET sign_up_opens_at = now() - interval '1 minute' WHERE id = ?::uuid", id(game));
            ok(signUp(mara, game, "fwd"));
            ok(signUp(ioana, game, "fwd"));
        } else {
            ok(joinByLink(mara, game, "fwd"));
            ok(joinByLink(ioana, game, "fwd"));
        }
        return game;
    }

    HttpResponse<String> signUp(Person who, JsonNode game, String positionId) throws Exception {
        return call(
                who.token(),
                "POST",
                "/api/v1/games/" + id(game) + "/sign-up",
                json.createObjectNode().put("positionId", positionId));
    }

    ObjectNode groupGame(JsonNode group, LocalDate day, boolean open) {
        ObjectNode body = open ? football(day, "19:00", true, "fwd") : football(day, "19:00", false);
        return body.put("groupId", id(group));
    }

    /** Moves the game; cancelling becomes late at the group's time before the new start. */
    void startsIn(JsonNode game, String interval) {
        jdbc.update(
                "UPDATE games SET starts_at = now() + CAST(? AS interval), sign_up_late_after = NULL WHERE id = ?::uuid",
                interval,
                id(game));
    }

    static String split(JsonNode game) {
        return "/api/v1/games/" + id(game) + "/cost-split";
    }

    HttpResponse<String> setAttendance(Person who, JsonNode game, String membershipId, String attendance)
            throws Exception {
        return call(
                who.token(),
                "PUT",
                "/api/v1/games/" + id(game) + "/attendance/" + membershipId,
                json.createObjectNode().put("attendance", attendance));
    }

    HttpResponse<String> setPaid(Person who, String gameId, String membershipId, boolean paid) throws Exception {
        return call(
                who.token(),
                "PUT",
                "/api/v1/games/" + gameId + "/cost-split/players/" + membershipId,
                json.createObjectNode().put("paid", paid));
    }

    void priceAndRequests(JsonNode game, int priceRon) throws Exception {
        ok(call(
                andrei.token(),
                "PUT",
                split(game),
                json.createObjectNode()
                        .put("priceRon", priceRon)
                        .put("method", "cash")
                        .putNull("paymentDetails")));
        ok(call(andrei.token(), "POST", "/api/v1/games/" + id(game) + "/payment-requests", null));
    }

    /** {@code "Name=attendance"} for each player on the list, in its order. */
    static List<String> attendance(JsonNode split) {
        List<String> found = new ArrayList<>();
        split.get("players")
                .forEach(p -> found.add(p.get("firstName").asString() + "="
                        + (p.get("attendance").isNull()
                                ? "null"
                                : p.get("attendance").asString())));
        return found;
    }

    static String membership(JsonNode split, String name) {
        for (JsonNode p : split.get("players")) {
            if (p.get("firstName").asString().equals(name)) {
                return p.get("membershipId").asString();
            }
        }
        throw new AssertionError(name + " not in " + split);
    }

    String myAttendance(Person who, JsonNode game) throws Exception {
        JsonNode mine = ok(detail(who, game)).get("myAttendance");
        return mine.isNull() ? null : mine.asString();
    }

    int records(String where, Object... args) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM attendance_records WHERE " + where, Integer.class, args);
        return n == null ? 0 : n;
    }

    // ---------------------------------------------------------------- the attendance list

    @Test
    void everyPlayerCameFromTheStartUntilTheOrganiserMarksANoShow() throws Exception {
        JsonNode game = gameWithMaraAndIoana(football(tomorrow, "19:00", false));

        JsonNode before = ok(call(andrei.token(), "GET", split(game), null));
        assertThat(attendance(before))
                .as("no attendance before the start")
                .containsExactly("Vlad=null", "Mara=null", "Ioana=null");
        assertThat(myAttendance(mara, game)).isNull();
        String marasSpot = membership(before, "Mara");
        assertProblem(setAttendance(andrei, game, marasSpot, "no_show"), 409, "attendance-not-open");

        moveToThePast(game);
        assertThat(attendance(ok(call(andrei.token(), "GET", split(game), null))))
                .as("everyone with a spot came by default")
                .containsExactly("Vlad=came", "Mara=came", "Ioana=came");
        assertThat(myAttendance(mara, game)).isEqualTo("came");
        assertThat(myAttendance(andrei, game))
                .as("the organiser is not a player")
                .isNull();

        JsonNode marked = ok(setAttendance(andrei, game, marasSpot, "no_show"));
        assertThat(attendance(marked)).containsExactly("Vlad=came", "Mara=no_show", "Ioana=came");
        assertThat(marked.get("filledSpots").asInt())
                .as("a no-show still has a spot")
                .isEqualTo(4);
        assertThat(myAttendance(mara, game)).isEqualTo("no_show");
        assertThat(myAttendance(ioana, game)).isEqualTo("came");

        // A friend added by name, without an account, can be marked too.
        JsonNode vlad = ok(setAttendance(andrei, game, membership(marked, "Vlad"), "no_show"));
        assertThat(attendance(vlad)).containsExactly("Vlad=no_show", "Mara=no_show", "Ioana=came");
        assertThat(attendance(ok(setAttendance(andrei, game, marasSpot, "came"))))
                .containsExactly("Vlad=no_show", "Mara=came", "Ioana=came");

        assertProblem(setAttendance(andrei, game, UUID.randomUUID().toString(), "no_show"), 404, "member-not-found");
        String organisersSpot = jdbc.queryForObject(
                "SELECT id::text FROM memberships WHERE game_id = ?::uuid AND role = 'organiser'",
                String.class,
                id(game));
        assertProblem(setAttendance(andrei, game, organisersSpot, "no_show"), 404, "member-not-found");
        assertProblem(
                call(
                        andrei.token(),
                        "PUT",
                        "/api/v1/games/" + id(game) + "/attendance/" + marasSpot,
                        json.createObjectNode().putNull("attendance")),
                400,
                "validation");
    }

    @Test
    void theOrganiserMarksAttendanceUntil30DaysAfterTheStart() throws Exception {
        JsonNode game = gameWithMaraAndIoana(football(tomorrow, "19:00", false));
        String marasSpot = membership(ok(call(andrei.token(), "GET", split(game), null)), "Mara");

        startsIn(game, "-29 days");
        ok(setAttendance(andrei, game, marasSpot, "no_show"));

        startsIn(game, "-31 days");
        assertProblem(setAttendance(andrei, game, marasSpot, "came"), 409, "attendance-not-open");
        assertThat(attendance(ok(call(andrei.token(), "GET", split(game), null))))
                .as("the list still shows it")
                .containsExactly("Vlad=came", "Mara=no_show", "Ioana=came");

        JsonNode cancelled = gameWithMaraAndIoana(football(tomorrow, "20:00", false));
        String hers = membership(ok(call(andrei.token(), "GET", split(cancelled), null)), "Mara");
        ok(call(andrei.token(), "POST", "/api/v1/games/" + id(cancelled) + "/cancel", null));
        moveToThePast(cancelled);
        assertProblem(setAttendance(andrei, cancelled, hers, "no_show"), 409, "attendance-not-open");
    }

    @Test
    void onlyTheOrganiserSeesAndSetsAttendance() throws Exception {
        JsonNode game = gameWithMaraAndIoana(football(tomorrow, "19:00", false));
        moveToThePast(game);
        String marasSpot = membership(ok(call(andrei.token(), "GET", split(game), null)), "Mara");
        ok(setAttendance(andrei, game, marasSpot, "no_show"));

        for (Person other : List.of(mara, ioana, radu)) {
            assertProblem(call(other.token(), "GET", split(game), null), 404, "game-not-found");
            assertProblem(setAttendance(other, game, marasSpot, "came"), 404, "game-not-found");
        }
        assertThat(myAttendance(mara, game)).isEqualTo("no_show");

        // Ioana's game sheet carries only her own attendance, never Mara's.
        JsonNode hers = ok(detail(ioana, game));
        assertThat(hers.get("myAttendance").asString()).isEqualTo("came");
        assertThat(hers.toString()).doesNotContain("no_show");
        hers.get("players").forEach(p -> assertThat(p.has("attendance")).isFalse());
        assertThat(records("membership_id = ?::uuid", marasSpot)).isEqualTo(1);
    }

    // ---------------------------------------------------------------- late cancels

    @Test
    void leavingAGroupGameAfterLateAfterIsALateCancel() throws Exception {
        JsonNode group = footballGroup(mara, ioana, radu);
        JsonNode game = gameWithMaraAndIoana(groupGame(group, tomorrow, true));
        priceAndRequests(game, 100); // Andrei, Vlad, Mara and Ioana: 25 RON each
        startsIn(game, "1 hour"); // cancelling became late the day before at 22:00

        ok(leave(mara, game));
        assertThat(records(
                        "user_id = ?::uuid AND attendance = 'late_cancel'",
                        mara.id().toString()))
                .isEqualTo(1);
        JsonNode beforeStart = ok(call(andrei.token(), "GET", split(game), null));
        assertThat(attendance(beforeStart))
                .as("late leavers are listed from the start")
                .containsExactly("Vlad=null", "Ioana=null");
        assertThat(beforeStart.get("filledSpots").asInt()).isEqualTo(3);
        assertThat(myAttendance(mara, game)).isNull();

        // Leaving late and coming back is not a late cancel.
        ok(signUp(radu, game, "def"));
        ok(leave(radu, game));
        assertThat(records("user_id = ?::uuid", radu.id().toString())).isEqualTo(1);
        ok(signUp(radu, game, "def"));
        assertThat(records("user_id = ?::uuid", radu.id().toString())).isZero();

        ok(call(andrei.token(), "POST", "/api/v1/games/" + id(game) + "/payment-reminders", null));
        assertThat(jdbc.queryForObject(
                        "SELECT reminded_at IS NULL FROM payment_requests WHERE user_id = ?::uuid",
                        Boolean.class,
                        mara.id()))
                .as("no reminder for a late leaver")
                .isTrue();

        moveToThePast(game);
        JsonNode after = ok(call(andrei.token(), "GET", split(game), null));
        assertThat(attendance(after))
                .as("the late leaver last")
                .containsExactly("Vlad=came", "Ioana=came", "Radu=came", "Mara=late_cancel");
        assertThat(after.get("filledSpots").asInt())
                .as("Andrei, Vlad, Ioana and Radu: the late leaver is out of the split")
                .isEqualTo(4);
        JsonNode maraOnTheList = after.get("players").get(3);
        assertThat(maraOnTheList.get("requested").asBoolean()).isTrue();
        assertThat(maraOnTheList.get("paid").asBoolean()).isFalse();
        assertThat(myAttendance(mara, game)).isEqualTo("late_cancel");

        // Her request can still be marked Paid, and the organiser can excuse her.
        String marasSpot = maraOnTheList.get("membershipId").asString();
        JsonNode paid = ok(setPaid(andrei, id(game), marasSpot, true));
        assertThat(paid.get("players").get(3).get("paid").asBoolean()).isTrue();
        assertThat(attendance(ok(setAttendance(andrei, game, marasSpot, "came"))))
                .containsExactly("Vlad=came", "Ioana=came", "Radu=came", "Mara=came");
        assertThat(myAttendance(mara, game)).isEqualTo("came");
    }

    @Test
    void leavingEarlyOrOutsideAGroupIsNoLateCancel() throws Exception {
        JsonNode group = footballGroup(mara, ioana);
        JsonNode early = gameWithMaraAndIoana(groupGame(group, tomorrow, false));
        startsIn(early, "3 days"); // cancelling becomes late in 2 days at the earliest
        ok(leave(mara, early));

        JsonNode noGroup = gameWithMaraAndIoana(football(tomorrow, "20:00", false));
        startsIn(noGroup, "1 hour");
        ok(leave(ioana, noGroup));

        assertThat(records("true")).isZero();
        moveToThePast(early);
        moveToThePast(noGroup);
        assertThat(attendance(ok(call(andrei.token(), "GET", split(early), null))))
                .containsExactly("Vlad=came", "Ioana=came");
        assertThat(attendance(ok(call(andrei.token(), "GET", split(noGroup), null))))
                .containsExactly("Vlad=came", "Mara=came");
    }

    // ---------------------------------------------------------------- unpaid across a group

    @Test
    void whatEachMemberHasNotPaidAcrossTheGroupsGames() throws Exception {
        JsonNode group = footballGroup(mara, ioana);
        String unpaid = "/api/v1/groups/" + id(group) + "/unpaid";
        JsonNode nothing = ok(call(andrei.token(), "GET", unpaid, null));
        assertThat(nothing.get("totalRon").asInt()).isZero();
        assertThat(nothing.get("members")).isEmpty();

        JsonNode first = gameWithMaraAndIoana(groupGame(group, tomorrow, false));
        JsonNode second = gameWithMaraAndIoana(groupGame(group, tomorrow.plusDays(1), false));
        JsonNode third = gameWithMaraAndIoana(groupGame(group, tomorrow.plusDays(2), false));
        priceAndRequests(first, 100); // 4 players: 25 RON
        priceAndRequests(second, 120); // 30 RON
        priceAndRequests(third, 80); // 20 RON
        String marasSecond = membership(ok(call(andrei.token(), "GET", split(second), null)), "Mara");
        ok(setPaid(andrei, id(second), marasSecond, true));

        // A game outside the group does not count.
        JsonNode other = gameWithMaraAndIoana(football(tomorrow, "21:00", false));
        priceAndRequests(other, 400);

        JsonNode list = ok(call(andrei.token(), "GET", unpaid, null));
        assertThat(list.get("totalRon").asInt()).isEqualTo(120);
        JsonNode members = list.get("members");
        assertThat(members).hasSize(2);

        JsonNode ioanas = members.get(0);
        assertThat(ioanas.get("firstName").asString()).as("largest total first").isEqualTo("Ioana");
        assertThat(ioanas.get("initial").asString()).isEqualTo("I");
        assertThat(ioanas.get("userId").asString()).isEqualTo(ioana.id().toString());
        assertThat(ioanas.get("totalRon").asInt()).isEqualTo(75);
        List<String> games = new ArrayList<>();
        ioanas.get("games")
                .forEach(g -> games.add(
                        g.get("gameId").asString() + " " + g.get("amountRon").asInt()));
        assertThat(games)
                .as("oldest game first")
                .containsExactly(id(first) + " 25", id(second) + " 30", id(third) + " 20");
        JsonNode firstOfIoana = ioanas.get("games").get(0);
        assertThat(firstOfIoana.get("title").asString()).isEqualTo("Football 6v6");
        assertThat(firstOfIoana.get("startsAt").isNull()).isFalse();
        assertThat(firstOfIoana.get("requestedAt").isNull()).isFalse();

        JsonNode maras = members.get(1);
        assertThat(maras.get("firstName").asString()).isEqualTo("Mara");
        assertThat(maras.get("totalRon").asInt())
                .as("Paid leaves out the second game")
                .isEqualTo(45);
        List<String> hers = new ArrayList<>();
        maras.get("games").forEach(g -> hers.add(g.get("gameId").asString()));
        assertThat(hers).containsExactly(id(first), id(third));

        String groupMemberId = null;
        for (JsonNode m : ok(call(andrei.token(), "GET", "/api/v1/groups/" + id(group) + "/members", null))
                .get("members")) {
            if (m.get("userId").asString().equals(mara.id().toString())) {
                groupMemberId = m.get("memberId").asString();
            }
        }
        assertThat(maras.get("memberId").asString()).isEqualTo(groupMemberId);

        // Marking Paid from the list uses the game and membership it gives.
        ok(setPaid(
                andrei,
                firstOfIoana.get("gameId").asString(),
                firstOfIoana.get("membershipId").asString(),
                true));
        JsonNode again = ok(call(andrei.token(), "GET", unpaid, null));
        assertThat(again.get("totalRon").asInt()).isEqualTo(95);
        assertThat(again.get("members").get(0).get("totalRon").asInt()).isEqualTo(50);

        assertProblem(call(mara.token(), "GET", unpaid, null), 403, "forbidden");
        assertProblem(call(radu.token(), "GET", unpaid, null), 404, "group-not-found");
    }

    // ---------------------------------------------------------------- deleting an account

    @Test
    void deletingAnAccountDeletesItsAttendanceRecords() throws Exception {
        JsonNode game = gameWithMaraAndIoana(football(tomorrow, "19:00", false));
        moveToThePast(game);
        JsonNode list = ok(call(andrei.token(), "GET", split(game), null));
        ok(setAttendance(andrei, game, membership(list, "Mara"), "no_show"));
        ok(setAttendance(andrei, game, membership(list, "Ioana"), "no_show"));
        assertThat(records("user_id = ?::uuid", mara.id().toString())).isEqualTo(1);

        assertThat(call(mara.token(), "DELETE", "/api/v1/me?confirm=true", null).statusCode())
                .isEqualTo(204);

        assertThat(records("game_id = ?::uuid", id(game)))
                .as("only Ioana's is left")
                .isEqualTo(1);
        assertThat(records("membership_id = ?::uuid", membership(list, "Mara"))).isZero();
        assertThat(attendance(ok(call(andrei.token(), "GET", split(game), null))))
                .containsExactly("Vlad=came", "Former player=came", "Ioana=no_show");
    }
}
