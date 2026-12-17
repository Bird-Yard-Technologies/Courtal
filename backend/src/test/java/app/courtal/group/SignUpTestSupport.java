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
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Helpers for the sign-up tests of COURTAL-156 to 158. COURTAL-156: sign-up with deadlines for the games of a group (F3). Andrei organises; the others are members. The
 * clock is the real one: a game's sign-up times are moved in the database, as the other game tests move games, and
 * the job ({@link SignUps#advanceDue}) is run by the test.
 */
abstract class SignUpTestSupport extends GameTestSupport {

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

    // ---------------------------------------------------------------- the rule for who plays (COURTAL-157)

    ObjectNode settings(String rule, Integer subgroups, boolean lastAfterLateCancel) {
        ObjectNode s = json.createObjectNode()
                .put("rule", rule)
                .put("lastAfterLateCancel", lastAfterLateCancel)
                .put("waveMinutes", 60)
                .put("lastWave", "nobody");
        if (subgroups != null) {
            s.put("subgroupCount", subgroups);
        }
        s.putObject("opensAt").put("daysBefore", 2).put("time", "18:00");
        s.putObject("closesAt").put("daysBefore", 1).put("time", "20:00");
        s.putObject("lateAfter").put("daysBefore", 1).put("time", "22:00");
        return s;
    }

    /** Puts each person in a priority subgroup: {@code mara, "a", radu, "b"}. */
    void subgroups(JsonNode group, Object... personAndSubgroup) throws Exception {
        JsonNode members = ok(call(andrei.token(), "GET", "/api/v1/groups/" + id(group) + "/members", null))
                .get("members");
        ObjectNode body = json.createObjectNode();
        var list = body.putArray("members");
        for (int i = 0; i < personAndSubgroup.length; i += 2) {
            Person p = (Person) personAndSubgroup[i];
            for (JsonNode m : members) {
                if (m.get("userId").asString().equals(p.id().toString())) {
                    list.addObject()
                            .put("memberId", m.get("memberId").asString())
                            .put("subgroup", (String) personAndSubgroup[i + 1]);
                }
            }
        }
        ok(call(andrei.token(), "PUT", "/api/v1/groups/" + id(group) + "/subgroups", body));
    }

    HttpResponse<String> move(Person who, JsonNode game, String membershipId, String to) throws Exception {
        return call(
                who.token(),
                "POST",
                "/api/v1/games/" + id(game) + "/sign-ups/" + membershipId + "/move",
                json.createObjectNode().put("to", to));
    }

    static String membership(JsonNode list, String name) {
        for (String part : new String[] {"playing", "reserves"}) {
            for (JsonNode e : list.get(part)) {
                if (e.get("firstName").asString().equals(name)) {
                    return e.get("membershipId").asString();
                }
            }
        }
        throw new AssertionError(name + " not in " + list);
    }

    /** {@code "Name reason"} for each place in this part of the list. */
    static List<String> reasons(JsonNode entries) {
        List<String> found = new ArrayList<>();
        entries.forEach(e ->
                found.add(e.get("firstName").asString() + " " + e.get("reason").asString()));
        return found;
    }

    JsonNode nextWeek(JsonNode first, LocalDate day) throws Exception {
        assertThat(series.createDue(day.minusDays(3))).isEqualTo(1);
        String latest = ok(call(
                        andrei.token(),
                        "GET",
                        "/api/v1/series/" + first.get("series").get("id").asString(),
                        null))
                .get("latestGameId")
                .asString();
        return ok(call(andrei.token(), "GET", "/api/v1/games/" + latest, null));
    }
}
