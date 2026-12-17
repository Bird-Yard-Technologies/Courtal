package app.courtal.match;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-191: the span of the players' levels on a game card, Find a match results closest level first, and the
 * requester's preferred position on a join request.
 */
class LevelSpanTest extends GameTestSupport {

    Person mara;
    Person andrei;
    Person radu;
    Person ioana;
    Person elena;
    Person dan;

    @BeforeEach
    void people() throws Exception {
        mara = person("mara", "en");
        andrei = person("andrei", "en");
        radu = person("radu", "en");
        ioana = person("ioana", "en");
        elena = person("elena", "en");
        dan = person("dan", "en");
    }

    void level(Person who, String sport, String level) {
        jdbc.update(
                "INSERT INTO player_levels (user_id, sport_id, survey_level, adjustment, level, answers, surveyed_at,"
                        + " updated_at) VALUES (?, ?, ?::numeric, 0, ?::numeric, '{}'::jsonb, now(), now())",
                who.id(),
                sport,
                level,
                level);
    }

    /** Tennis in Cluj-Napoca tomorrow, any time of day, within 5 km. */
    JsonNode requestTomorrow(Person who) throws Exception {
        ObjectNode r = json.createObjectNode();
        r.put("sportId", "tennis").put("cityId", "cluj").put("distanceKm", 5).putNull("near");
        r.putArray("days").add(tomorrow.toString());
        r.put("perDay", false);
        r.putArray("timeWindowIds").add("anytime");
        r.putArray("hoursByDay");
        var response = call(who.token(), "POST", "/api/v1/me/match-requests", r);
        assertThat(response.statusCode()).as(response.body()).isEqualTo(201);
        return json.readTree(response.body());
    }

    JsonNode matches(Person who, JsonNode request, String query) throws Exception {
        return ok(call(
                who.token(),
                "GET",
                "/api/v1/me/match-requests/" + request.get("id").asString() + "/matches" + query,
                null));
    }

    static List<String> ids(JsonNode page) {
        List<String> ids = new ArrayList<>();
        page.get("items").forEach(m -> ids.add(m.get("game").get("id").asString()));
        return ids;
    }

    static String id(JsonNode game) {
        return game.get("id").asString();
    }

    /** Tennis singles tomorrow at Clujana, open to everyone, one free spot. */
    JsonNode singlesAt(Person organiser, String time, String level) throws Exception {
        return create(organiser, singles(tomorrow, time).put("levelId", level));
    }

    /** Andrei's Intermediate doubles tomorrow at 18:00: Andrei, Vlad by name (a guest) and Radu. One spot left. */
    JsonNode doubles() throws Exception {
        ObjectNode g =
                singles(tomorrow, "18:00", "Vlad").put("formatId", "doubles").put("levelId", "int");
        g.put("linkJoin", "instant");
        JsonNode game = create(andrei, g);
        ok(joinByLink(radu, game, null));
        return game;
    }

    @Test
    void theSpanLeavesOutGuestsAndPlayersWithoutALevel() throws Exception {
        level(andrei, "tennis", "2.0");
        level(ioana, "football", "6.5"); // another sport's level never counts
        level(mara, "tennis", "3.0");
        // Andrei, Vlad by name (a guest) and Ioana, who has no tennis level. One spot left.
        ObjectNode g =
                singles(tomorrow, "18:00", "Vlad").put("formatId", "doubles").put("levelId", "int");
        JsonNode game = create(andrei, g.put("linkJoin", "instant"));
        ok(joinByLink(ioana, game, null));
        JsonNode nobody = singlesAt(elena, "20:00", "beg");
        JsonNode request = requestTomorrow(mara);

        JsonNode span = card(mara, request, game).get("playersLevel");
        assertThat(span.get("min").decimalValue()).isEqualByComparingTo("2.0");
        assertThat(span.get("max").decimalValue())
                .as("one level: the guest and Ioana are left out")
                .isEqualByComparingTo("2.0");
        assertThat(card(mara, request, nobody).get("playersLevel").isNull())
                .as("nobody in the game has a level")
                .isTrue();

        level(elena, "tennis", "1.5");
        JsonNode now = card(mara, request, nobody).get("playersLevel");
        assertThat(now.get("min").decimalValue()).isEqualByComparingTo("1.5");
        assertThat(now.get("max").decimalValue()).isEqualByComparingTo("1.5");
    }

    JsonNode card(Person who, JsonNode request, JsonNode game) throws Exception {
        for (JsonNode m : matches(who, request, "").get("items")) {
            if (m.get("game").get("id").asString().equals(id(game))) {
                return m.get("game");
            }
        }
        throw new AssertionError("not a match: " + id(game));
    }

    @Test
    void matchesComeClosestLevelFirstThenSoonestAndGamesWithoutASpanLast() throws Exception {
        level(andrei, "tennis", "2.0");
        level(radu, "tennis", "4.0");
        level(elena, "tennis", "1.0");
        level(mara, "tennis", "3.0");
        JsonNode noSpan = singlesAt(dan, "15:00", "beg"); // Dan has no level
        JsonNode far = singlesAt(elena, "16:00", "beg"); // 1.0: 2.0 from Mara's 3.0
        JsonNode close = doubles(); // 2.0 to 4.0, middle 3.0: the closest, although the latest
        JsonNode request = requestTomorrow(mara);

        assertThat(ids(matches(mara, request, ""))).containsExactly(id(close), id(far), id(noSpan));

        // Page by page, the same order.
        List<String> paged = new ArrayList<>();
        String query = "?limit=1";
        for (int i = 0; i < 4; i++) {
            JsonNode page = matches(mara, request, query);
            paged.addAll(ids(page));
            if (page.get("nextCursor").isNull()) {
                break;
            }
            query = "?limit=1&cursor=" + page.get("nextCursor").asString();
        }
        assertThat(paged).containsExactly(id(close), id(far), id(noSpan));

        // With no level of hers, every game is soonest first; which games match does not change.
        jdbc.update("DELETE FROM player_levels WHERE user_id = ?", mara.id());
        assertThat(ids(matches(mara, request, ""))).containsExactly(id(noSpan), id(far), id(close));
    }

    @Test
    void aJoinRequestCarriesThePreferredPositionForTheOrganiserOnly() throws Exception {
        jdbc.update(
                "INSERT INTO sport_profiles (id, user_id, sport_id, preferred_position_id)"
                        + " VALUES (gen_random_uuid(), ?, 'football', 'mid')",
                mara.id());
        JsonNode game = create(andrei, football(tomorrow, "20:00", true, "fwd"));
        ok(ask(mara, game, "fwd"));
        ok(ask(dan, game, "fwd"));

        JsonNode sheet = ok(detail(andrei, game));
        String maras = null;
        String dans = null;
        for (JsonNode r : sheet.get("requests")) {
            String name = r.get("player").get("firstName").asString();
            JsonNode preferred = r.get("player").get("preferredPositionId");
            if (name.equals("Mara")) {
                maras = preferred.isNull() ? null : preferred.asString();
                assertThat(r.get("positionId").asString())
                        .as("what she asked for")
                        .isEqualTo("fwd");
            } else if (name.equals("Dan")) {
                dans = preferred.isNull() ? "none" : preferred.asString();
            }
        }
        assertThat(maras).isEqualTo("mid");
        assertThat(dans).as("no preferred position chosen").isEqualTo("none");
        sheet.get("players")
                .forEach(p -> assertThat(p.get("preferredPositionId").isNull()).isTrue());
        assertThat(sheet.get("organiser").get("preferredPositionId").isNull()).isTrue();
    }
}
