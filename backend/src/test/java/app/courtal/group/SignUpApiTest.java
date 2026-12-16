package app.courtal.group;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameSeries;
import app.courtal.game.GameTestSupport;
import app.courtal.game.SignUps;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-156: sign-up with deadlines for the games of a group (F3). Andrei organises; the others are members. The
 * clock is the real one: a game's sign-up times are moved in the database, as the other game tests move games, and
 * the job ({@link SignUps#advanceDue}) is run by the test.
 */
class SignUpApiTest extends GameTestSupport {

    @Autowired
    SignUps signUps;

    @Autowired
    GameSeries series;

    Person andrei;
    Person mara;
    Person ioana;
    Person radu;
    Person elena;
    Person dan;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "en");
        ioana = person("ioana", "ro");
        radu = person("radu", "en");
        elena = person("elena", "en");
        dan = person("dan", "en");
    }

    // ---------------------------------------------------------------- helpers

    static String id(JsonNode node) {
        return node.get("id").asString();
    }

    /** A group of Andrei's with these members, joined through its link; {@code signUp} may be null for the defaults. */
    JsonNode group(String sport, ObjectNode signUp, Person... members) throws Exception {
        ObjectNode body = json.createObjectNode()
                .put("name", "Joi seara")
                .put("sportId", sport)
                .put("cityId", "cluj")
                .put("linkJoin", "instant");
        if (signUp != null) {
            body.set("signUp", signUp);
        }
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

    /** Tennis doubles for the group: four spots, Andrei's among them, no positions. */
    ObjectNode doubles(JsonNode group, LocalDate day) {
        ObjectNode g = json.createObjectNode();
        g.put("sportId", "tennis")
                .put("formatId", "doubles")
                .put("positionsEnabled", false)
                .put("levelId", "beg");
        g.put("cityId", "cluj").put("venueId", "clujana").putNull("customVenueName");
        g.put("court", "have").put("day", day.toString()).put("startTime", "19:00");
        g.putArray("candidateDays");
        g.putArray("timeWindowIds");
        g.put("lengthMinutes", 60).put("repeat", "once").put("openToEveryone", false);
        g.putArray("publicPositionIds");
        g.put("linkJoin", "instant").putNull("organiserPositionId");
        g.putArray("namedPlayers");
        g.put("groupId", id(group));
        return g;
    }

    /** Moves the game's sign-up times to these intervals from now, with no step taken yet. */
    void times(JsonNode game, String opens, String closes, String late) {
        jdbc.update("""
                UPDATE games SET sign_up_opens_at = now() + CAST(? AS interval),
                                 sign_up_closes_at = now() + CAST(? AS interval),
                                 sign_up_late_after = now() + CAST(? AS interval),
                                 sign_up_opened_at = NULL, sign_up_decided_at = NULL
                WHERE id = ?::uuid
                """, opens, closes, late, id(game));
    }

    /** Sign-up opened a minute ago; it closes in an hour, cancelling is late in two. */
    void open(JsonNode game) {
        times(game, "-1 minute", "1 hour", "2 hours");
        assertThat(signUps.advanceDue()).isEqualTo(1);
    }

    /** Sign-up closes now: the list is decided. */
    void close(JsonNode game) {
        jdbc.update("UPDATE games SET sign_up_closes_at = now() - interval '1 second' WHERE id = ?::uuid", id(game));
        assertThat(signUps.advanceDue()).isEqualTo(1);
    }

    void lateNow(JsonNode game) {
        jdbc.update("UPDATE games SET sign_up_late_after = now() - interval '1 second' WHERE id = ?::uuid", id(game));
    }

    HttpResponse<String> signUp(Person who, JsonNode game, String positionId) throws Exception {
        ObjectNode body = json.createObjectNode();
        if (positionId == null) {
            body.putNull("positionId");
        } else {
            body.put("positionId", positionId);
        }
        return call(who.token(), "POST", "/api/v1/games/" + id(game) + "/sign-up", body);
    }

    HttpResponse<String> notThisWeek(Person who, JsonNode game) throws Exception {
        return call(who.token(), "POST", "/api/v1/games/" + id(game) + "/not-this-week", null);
    }

    JsonNode list(JsonNode game) throws Exception {
        return ok(call(andrei.token(), "GET", "/api/v1/games/" + id(game) + "/sign-ups", null));
    }

    String status(Person who, JsonNode game) throws Exception {
        JsonNode s = ok(detail(who, game)).get("myStatus");
        return s.isNull() ? null : s.asString();
    }

    static List<String> names(JsonNode entries) {
        List<String> found = new ArrayList<>();
        entries.forEach(e -> found.add(e.get("firstName").asString()));
        return found;
    }

    /** {@code type: text} of each notification this person has, newest first. */
    List<String> notifications(Person who) {
        return jdbc.queryForList(
                "SELECT type || ': ' || text FROM notifications WHERE user_id = ? ORDER BY updated_at DESC",
                String.class,
                who.id());
    }

    List<String> types(Person who) {
        return jdbc.queryForList(
                "SELECT type FROM notifications WHERE user_id = ? ORDER BY updated_at", String.class, who.id());
    }

    boolean inChat(Person who, JsonNode game) {
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM chat_members cm JOIN chats c ON c.id = cm.chat_id"
                        + " WHERE c.game_id = ?::uuid AND cm.user_id = ?",
                Integer.class,
                id(game),
                who.id());
        return n != null && n > 0;
    }

    JsonNode myGame(Person who, JsonNode game) throws Exception {
        for (JsonNode g : ok(call(who.token(), "GET", "/api/v1/me/games?role=joined", null))
                .get("items")) {
            if (id(g).equals(id(game))) {
                return g;
            }
        }
        return null;
    }

    // ---------------------------------------------------------------- the flow

    @Test
    void signUpOpensFillsFirstComeAndDecidesTheListAtClose() throws Exception {
        JsonNode group = group("tennis", null, mara, ioana, radu, elena, dan);
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)));

        // Before opensAt: 2 days before at 18:00.
        JsonNode sheet = ok(detail(mara, game));
        assertThat(sheet.get("signUp").get("state").asString()).isEqualTo("not_open");
        assertThat(sheet.get("myStatus").isNull()).isTrue();
        assertProblem(signUp(mara, game, null), 409, "sign-up-not-open");
        assertThat(myGame(mara, game)).as("listed once sign-up opens").isNull();
        assertThat(names(list(game).get("notAnswered"))).containsExactly("Mara", "Ioana", "Radu", "Elena", "Dan");

        open(game);
        assertThat(signUps.advanceDue()).as("each step once").isZero();
        assertThat(types(mara)).containsExactly("sign_up_open");
        assertThat(types(andrei)).as("the organiser has their spot").isEmpty();
        assertThat(notifications(mara).getFirst()).startsWith("sign_up_open: Sign-up is open for Tennis doubles on ");
        assertThat(notifications(ioana).getFirst()).startsWith("sign_up_open: S-a deschis înscrierea la Tenis dublu, ");
        JsonNode listed = myGame(mara, game);
        assertThat(listed.get("myStatus").isNull()).isTrue();
        assertThat(listed.get("signUpClosesAt").isNull()).isFalse();

        // First come: the three free spots go at once.
        JsonNode in = ok(signUp(mara, game, null));
        assertThat(in.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(in.get("signUp").get("state").asString()).isEqualTo("open");
        assertThat(in.get("signUp").get("myReason").isNull())
                .as("no reason before the list is decided")
                .isTrue();
        assertThat(inChat(mara, game)).isTrue();
        assertThat(ok(notThisWeek(ioana, game)).get("myStatus").asString()).isEqualTo("declined_week");
        assertThat(status(radu, ok(signUp(radu, game, null)))).isEqualTo("accepted");
        ok(signUp(elena, game, null));
        assertThat(ok(signUp(dan, game, null)).get("myStatus").asString())
                .as("no spot left: waiting for the list")
                .isEqualTo("signed_up");
        assertThat(inChat(dan, game)).isFalse();

        // Radu leaves before the list is decided: Dan, the first one waiting, gets his spot.
        ok(leave(radu, game));
        assertThat(status(radu, game)).isEqualTo("declined_week");
        assertThat(status(dan, game)).isEqualTo("accepted");
        assertThat(inChat(dan, game)).isTrue();
        assertThat(status(radu, ok(signUp(radu, game, null))))
                .as("signing up again is a new sign-up, at the end")
                .isEqualTo("signed_up");

        JsonNode provisional = list(game);
        assertThat(provisional.get("state").asString()).isEqualTo("open");
        assertThat(provisional.get("rule").asString()).isEqualTo("first_come");
        assertThat(names(provisional.get("playing"))).containsExactly("Andrei", "Mara", "Elena", "Dan");
        assertThat(provisional.get("playing").get(0).get("reason").asString()).isEqualTo("organiser");
        assertThat(names(provisional.get("reserves"))).containsExactly("Radu");
        assertThat(names(provisional.get("notThisWeek"))).containsExactly("Ioana");
        assertThat(provisional.get("notAnswered")).isEmpty();
        assertThat(provisional.get("left")).isEmpty();

        close(game);
        JsonNode decided = ok(detail(radu, game));
        assertThat(decided.get("myStatus").asString()).isEqualTo("reserve");
        assertThat(decided.get("myReservePlace").asInt()).isEqualTo(1);
        assertThat(decided.get("signUp").get("state").asString()).isEqualTo("decided");
        assertThat(decided.get("signUp").get("myReason").asString()).isEqualTo("sign_up_order");
        assertThat(myGame(radu, game).get("myReservePlace").asInt()).isEqualTo(1);
        assertThat(notifications(radu).getFirst())
                .startsWith("sign_up_result: You're a reserve, number 1, for Tennis doubles on ");
        assertThat(notifications(mara).getFirst()).startsWith("sign_up_result: You're in for Tennis doubles on ");
        assertThat(types(ioana)).as("only who signed up hears the result").containsExactly("sign_up_open");

        // After closesAt: the end of the reserves.
        JsonNode late = ok(signUp(ioana, game, null));
        assertThat(late.get("myStatus").asString()).isEqualTo("reserve");
        assertThat(late.get("myReservePlace").asInt()).isEqualTo(2);
        assertThat(late.get("signUp").get("myReason").asString()).isEqualTo("signed_up_after_close");

        // A late leave: Mara's attendance is a late cancel, and her spot stays free for a replacement.
        lateNow(game);
        ok(notThisWeek(mara, game));
        assertThat(status(mara, game)).isEqualTo("declined_week");
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM attendance_records WHERE user_id = ? AND attendance = 'late_cancel'",
                        Integer.class,
                        mara.id()))
                .isEqualTo(1);
        JsonNode after = list(game);
        assertThat(names(after.get("playing"))).containsExactly("Andrei", "Elena", "Dan");
        assertThat(names(after.get("reserves"))).containsExactly("Radu", "Ioana");
        assertThat(names(after.get("left"))).containsExactly("Mara");
        assertThat(after.get("left").get(0).get("lateCancel").asBoolean()).isTrue();
        assertThat(after.get("openPositions").get(0).get("open").asInt()).isEqualTo(1);
        assertThat(myGame(mara, game).get("myStatus").asString()).isEqualTo("declined_week");
    }

    @Test
    void onlyMembersSignUpAndOnlyForAGroupsGame() throws Exception {
        JsonNode group = group("tennis", null, mara);
        ObjectNode body = doubles(group, today.plusDays(5)).put("openToEveryone", true);
        JsonNode game = create(andrei, body);
        open(game);

        assertProblem(signUp(radu, game, null), 403, "not-a-member");
        assertProblem(notThisWeek(radu, game), 403, "not-a-member");
        assertProblem(joinByLink(mara, game, null), 409, "already-member");
        assertProblem(ask(mara, game, null), 409, "already-member");
        assertProblem(notThisWeek(andrei, game), 409, "organiser-cannot-leave");
        assertProblem(signUp(mara, game, "fwd"), 400, "validation");
        assertProblem(
                call(mara.token(), "GET", "/api/v1/games/" + id(game) + "/sign-ups", null), 404, "game-not-found");

        // Someone outside the group joins from the link and takes a free spot.
        ok(joinByLink(radu, game, null));
        JsonNode list = list(game);
        assertThat(list.get("playing").get(1).get("reason").asString()).isEqualTo("joined_from_link");
        assertThat(names(list.get("notAnswered"))).containsExactly("Mara");

        JsonNode other = create(andrei, doubles(group, today.plusDays(5)).putNull("groupId"));
        assertProblem(signUp(mara, other, null), 404, "game-not-found");
        assertProblem(signUp(andrei, other, null), 409, "not-a-group-game");
        assertProblem(
                call(andrei.token(), "GET", "/api/v1/games/" + id(other) + "/sign-ups", null), 409, "not-a-group-game");
    }

    @Test
    void withPositionsTheListIsDecidedPerPosition() throws Exception {
        JsonNode group = group("football", null, mara, ioana, radu);
        // Football 6v6: Andrei in goal and Vlad by name in defence; one goalkeeper spot is left.
        JsonNode game =
                create(andrei, football(today.plusDays(5), "19:00", false).put("groupId", id(group)));
        open(game);

        assertProblem(signUp(mara, game, null), 400, "validation");
        assertThat(ok(signUp(mara, game, "gk")).get("myStatus").asString()).isEqualTo("accepted");
        assertThat(ok(signUp(ioana, game, "gk")).get("myStatus").asString()).isEqualTo("signed_up");
        assertThat(ok(signUp(radu, game, "fwd")).get("myStatus").asString()).isEqualTo("accepted");

        close(game);
        JsonNode ioanas = ok(detail(ioana, game));
        assertThat(ioanas.get("myStatus").asString()).isEqualTo("reserve");
        assertThat(ioanas.get("myReservePlace").asInt()).isEqualTo(1);
        assertThat(ioanas.get("signUp").get("myPositionId").asString()).isEqualTo("gk");

        // Signing up again for another position with a free spot takes it.
        JsonNode moved = ok(signUp(ioana, game, "mid"));
        assertThat(moved.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(moved.get("signUp").get("myPositionId").asString()).isEqualTo("mid");
    }

    @Test
    void aGameCreatedAfterItsTimesTakesTheStepsAtOnce() throws Exception {
        // Sign-up opens and closes 2 days before, cancelling is late from the day before: all past for tomorrow.
        ObjectNode early = json.createObjectNode()
                .put("rule", "first_come")
                .put("lastAfterLateCancel", false)
                .put("waveMinutes", 60)
                .put("lastWave", "nobody");
        early.putObject("opensAt").put("daysBefore", 2).put("time", "00:00");
        early.putObject("closesAt").put("daysBefore", 2).put("time", "00:30");
        early.putObject("lateAfter").put("daysBefore", 1).put("time", "00:00");
        JsonNode group = group("tennis", early, mara, ioana);
        JsonNode game = create(andrei, doubles(group, tomorrow));

        assertThat(signUps.advanceDue())
                .as("already taken when the game was created")
                .isZero();
        JsonNode sheet = ok(detail(mara, game));
        assertThat(sheet.get("signUp").get("state").asString()).isEqualTo("decided");
        assertThat(types(mara)).containsExactly("sign_up_open");

        JsonNode in = ok(signUp(mara, game, null));
        assertThat(in.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(in.get("signUp").get("myReason").asString()).isEqualTo("signed_up_after_close");
    }

    @Test
    void aWeeklyGroupGameAcrossThreeWeeks() throws Exception {
        JsonNode group = group("tennis", null, mara, ioana, radu);
        LocalDate day = tomorrow;
        JsonNode game = create(andrei, doubles(group, day).put("repeat", "weekly"));

        for (int week = 0; week < 3; week++) {
            if (week > 0) {
                day = day.plusDays(7);
                assertThat(series.createDue(day.minusDays(3))).isEqualTo(1);
                String latest = ok(call(
                                andrei.token(),
                                "GET",
                                "/api/v1/series/" + game.get("series").get("id").asString(),
                                null))
                        .get("latestGameId")
                        .asString();
                game = ok(call(andrei.token(), "GET", "/api/v1/games/" + latest, null));
                JsonNode fresh = list(game);
                assertThat(names(fresh.get("playing")))
                        .as("week %d: nobody carried over, nobody to confirm", week)
                        .containsExactly("Andrei");
                assertThat(names(fresh.get("notAnswered"))).containsExactly("Mara", "Ioana", "Radu");
            }
            open(game);
            ok(signUp(mara, game, null));
            ok(notThisWeek(ioana, game));
            ok(signUp(radu, game, null));
            close(game);
            JsonNode decided = list(game);
            assertThat(decided.get("state").asString()).isEqualTo("decided");
            assertThat(names(decided.get("playing"))).containsExactly("Andrei", "Mara", "Radu");
            assertThat(names(decided.get("notThisWeek"))).containsExactly("Ioana");

            lateNow(game);
            ok(leave(radu, game));
            assertThat(list(game).get("left").get(0).get("lateCancel").asBoolean())
                    .isTrue();
        }
        assertThat(types(mara).stream().filter("sign_up_result"::equals).count())
                .isEqualTo(3);
        assertThat(types(mara)).doesNotContain("next_occurrence", "confirm_reminder");
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM attendance_records WHERE user_id = ? AND attendance = 'late_cancel'",
                        Integer.class,
                        radu.id()))
                .isEqualTo(3);
    }

    @Test
    void newSettingsApplyToGamesWhoseSignUpHasNotOpened() throws Exception {
        JsonNode group = group("tennis", null, mara);
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)));
        String before = list(game).get("closesAt").asString();

        ObjectNode settings = json.createObjectNode()
                .put("rule", "first_come")
                .put("lastAfterLateCancel", false)
                .put("waveMinutes", 60)
                .put("lastWave", "nobody");
        settings.putObject("opensAt").put("daysBefore", 2).put("time", "18:00");
        settings.putObject("closesAt").put("daysBefore", 1).put("time", "12:00");
        settings.putObject("lateAfter").put("daysBefore", 1).put("time", "22:00");
        ok(call(
                andrei.token(),
                "PATCH",
                "/api/v1/groups/" + id(group),
                json.createObjectNode().set("signUp", settings)));
        String after = list(game).get("closesAt").asString();
        assertThat(after).isNotEqualTo(before);
    }
}
