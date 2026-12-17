package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-189: a game outside a group with {@code lateCancelHours}. Andrei organises football, Mara and Ioana join by
 * the link, Radu is a stranger. Leaving less than that many hours before the start is a late cancel, which only the
 * organiser and the player themselves see (D29 Q7).
 */
class LateCancelHoursTest extends GameTestSupport {

    Person andrei;
    Person mara;
    Person ioana;
    Person radu;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
        ioana = person("ioana", "en");
        radu = person("radu", "en");
    }

    static String id(JsonNode node) {
        return node.get("id").asString();
    }

    JsonNode gameWithMaraAndIoana(Integer lateCancelHours) throws Exception {
        ObjectNode body = football(tomorrow, "20:00", true, "fwd");
        if (lateCancelHours != null) {
            body.put("lateCancelHours", lateCancelHours);
        }
        JsonNode game = create(andrei, body);
        ok(joinByLink(mara, game, "fwd"));
        ok(joinByLink(ioana, game, "fwd"));
        return game;
    }

    void startsIn(JsonNode game, String interval) {
        jdbc.update("UPDATE games SET starts_at = now() + CAST(? AS interval) WHERE id = ?::uuid", interval, id(game));
    }

    int lateCancels(Person who) {
        return jdbc.queryForObject(
                "SELECT count(*) FROM attendance_records WHERE user_id = ?::uuid AND attendance = 'late_cancel'",
                Integer.class,
                who.id().toString());
    }

    static List<String> players(JsonNode sheet) {
        List<String> names = new ArrayList<>();
        sheet.get("players")
                .forEach(p -> names.add(p.get("firstName").asString()
                        + (p.get("leftLate").isNull() ? "" : p.get("leftLate").asBoolean() ? " (late)" : "")));
        return names;
    }

    @Test
    void theLateTimeIsSavedShownAndChangedWithTheGame() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "20:00", true, "fwd").put("lateCancelHours", 12));
        assertThat(game.get("lateCancelHours").asInt()).isEqualTo(12);
        assertThat(ok(detail(andrei, game)).get("lateCancelHours").asInt()).isEqualTo(12);
        assertThat(ok(detail(radu, game)).get("lateCancelHours").asInt())
                .as("anyone who sees the game can be told leaving is late")
                .isEqualTo(12);

        JsonNode edited = ok(call(
                andrei.token(),
                "PUT",
                "/api/v1/games/" + id(game),
                football(tomorrow, "20:00", true, "fwd").put("lateCancelHours", 24)));
        assertThat(edited.get("lateCancelHours").asInt()).isEqualTo(24);
        JsonNode cleared =
                ok(call(andrei.token(), "PUT", "/api/v1/games/" + id(game), football(tomorrow, "20:00", true, "fwd")));
        assertThat(cleared.get("lateCancelHours").isNull())
                .as("editing replaces it")
                .isTrue();
        assertThat(ok(detail(andrei, game)).get("lateCancelHours").isNull()).isTrue();
    }

    @Test
    void onlyAGameWithADayAndTimeOutsideAGroupHasOne() throws Exception {
        ObjectNode later = football(tomorrow, "20:00", false);
        later.put("court", "find_later").putNull("day").putNull("startTime");
        later.putArray("candidateDays").add(tomorrow.toString());
        later.putArray("timeWindowIds").add("evening");
        later.put("lateCancelHours", 12);
        HttpResponse<String> r = call(andrei.token(), "POST", "/api/v1/games", later);
        assertProblem(r, 400, "validation");
        assertThat(r.body()).contains("lateCancelHours");

        ObjectNode odd = football(tomorrow, "20:00", false);
        odd.put("lateCancelHours", 5);
        assertThat(call(andrei.token(), "POST", "/api/v1/games", odd).statusCode())
                .as("only 2, 6, 12, 24 or 48")
                .isEqualTo(400);
    }

    @Test
    void leavingBeforeTheLateTimeIsNotLate() throws Exception {
        JsonNode game = gameWithMaraAndIoana(12);
        startsIn(game, "13 hours");
        ok(leave(mara, game));

        assertThat(lateCancels(mara)).isZero();
        assertThat(players(ok(detail(andrei, game)))).doesNotContain("Mara (late)", "Mara");
        assertThat(ok(detail(mara, game)).get("myLeftLate").asBoolean()).isFalse();
    }

    @Test
    void leavingAfterTheLateTimeIsALateCancelSeenOnlyByTheOrganiserAndThePlayer() throws Exception {
        JsonNode game = gameWithMaraAndIoana(12);
        startsIn(game, "11 hours");
        int openBefore = ok(detail(andrei, game)).get("spotsOpen").asInt();
        ok(leave(mara, game));
        assertThat(lateCancels(mara)).isEqualTo(1);

        JsonNode organisers = ok(detail(andrei, game));
        assertThat(players(organisers))
                .as("the late leaver after the players, holding no spot")
                .endsWith("Mara (late)")
                .contains("Ioana");
        assertThat(organisers.get("spotsOpen").asInt())
                .as("her spot is open again")
                .isEqualTo(openBefore + 1);
        assertThat(organisers.get("myLeftLate").asBoolean()).isFalse();

        JsonNode marasOwn = ok(detail(mara, game));
        assertThat(marasOwn.get("myLeftLate").asBoolean()).isTrue();
        assertThat(players(marasOwn)).doesNotContain("Mara", "Mara (late)");

        JsonNode ioanas = ok(detail(ioana, game));
        assertThat(ioanas.get("myLeftLate").asBoolean()).isFalse();
        assertThat(players(ioanas)).as("other players never see who left late").doesNotContain("Mara", "Mara (late)");
        ioanas.get("players")
                .forEach(p -> assertThat(p.get("leftLate").isNull()).isTrue());
        JsonNode raduSees = ok(detail(radu, game));
        assertThat(players(raduSees)).doesNotContain("Mara", "Mara (late)");
        assertThat(raduSees.get("myLeftLate").asBoolean()).isFalse();

        // Back in the game: not a late cancel after all.
        ok(joinByLink(mara, game, "fwd"));
        assertThat(lateCancels(mara)).isZero();
        assertThat(ok(detail(mara, game)).get("myLeftLate").asBoolean()).isFalse();
        assertThat(players(ok(detail(andrei, game))))
                .doesNotContain("Mara (late)")
                .contains("Mara");
    }

    @Test
    void theOrganiserCanExcuseALateLeaverAfterTheStart() throws Exception {
        JsonNode game = gameWithMaraAndIoana(2);
        startsIn(game, "1 hour");
        ok(leave(mara, game));
        assertThat(lateCancels(mara)).isEqualTo(1);

        moveToThePast(game);
        JsonNode split = ok(call(andrei.token(), "GET", "/api/v1/games/" + id(game) + "/cost-split", null));
        String marasSpot = null;
        for (JsonNode p : split.get("players")) {
            if ("Mara".equals(p.get("firstName").asString())) {
                assertThat(p.get("attendance").asString()).isEqualTo("late_cancel");
                marasSpot = p.get("membershipId").asString();
            }
        }
        assertThat(marasSpot).as("the late leaver is on the organiser's list").isNotNull();
        HttpResponse<String> excused = call(
                andrei.token(),
                "PUT",
                "/api/v1/games/" + id(game) + "/attendance/" + marasSpot,
                json.createObjectNode().put("attendance", "came"));
        ok(excused);
        assertThat(lateCancels(mara)).isZero();
        assertThat(ok(detail(mara, game)).get("myAttendance").asString()).isEqualTo("came");
        assertThat(ok(detail(mara, game)).get("myLeftLate").asBoolean()).isFalse();
    }

    @Test
    void editingTheLateTimeChangesWhatLateMeans() throws Exception {
        JsonNode game = gameWithMaraAndIoana(2);
        ok(call(
                andrei.token(),
                "PUT",
                "/api/v1/games/" + id(game),
                football(tomorrow, "20:00", true, "fwd").put("lateCancelHours", 48)));
        startsIn(game, "30 hours");
        ok(leave(ioana, game));
        assertThat(lateCancels(ioana)).as("late with 48 hours, not with 2").isEqualTo(1);

        JsonNode none = gameWithMaraAndIoana(null);
        startsIn(none, "1 hour");
        ok(leave(mara, none));
        assertThat(lateCancels(mara)).as("no late time, never late").isZero();
    }
}
