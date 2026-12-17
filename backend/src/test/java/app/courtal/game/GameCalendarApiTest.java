package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** COURTAL-202: the calendar file of a game for its organiser and the players with a spot. */
class GameCalendarApiTest extends GameTestSupport {

    HttpResponse<String> calendar(Person who, JsonNode game) throws Exception {
        return call(who.token(), "GET", "/api/v1/games/" + game.get("id").asString() + "/calendar.ics", null);
    }

    @Test
    void theOrganiserAndAPlayerGetTheSameEventInTheirLanguage() throws Exception {
        Person andrei = person("andrei", "ro");
        Person mara = person("mara", "en");
        JsonNode game = create(andrei, football(tomorrow, "19:00", false));
        ok(joinByLink(mara, game, "mid"));

        HttpResponse<String> organiser = calendar(andrei, game);
        assertThat(organiser.statusCode()).as(organiser.body()).isEqualTo(200);
        assertThat(organiser.headers().firstValue("Content-Type"))
                .hasValueSatisfying(ct -> assertThat(ct).startsWith("text/calendar"));
        assertThat(organiser.headers().firstValue("Content-Disposition"))
                .hasValue("attachment; filename=\"courtal-" + game.get("code").asString() + ".ics\"");
        assertThat(organiser.body().replace("\r\n ", ""))
                .contains("UID:" + game.get("id").asString() + "@courtal.app")
                .contains("SUMMARY:Fotbal 6v6")
                .contains("LOCATION:Făget Sport Arena\\, Cluj-Napoca")
                .contains("DTSTART;TZID=Europe/Bucharest:" + tomorrow.toString().replace("-", "") + "T190000")
                .contains("STATUS:CONFIRMED");

        HttpResponse<String> player = calendar(mara, game);
        assertThat(player.statusCode()).as(player.body()).isEqualTo(200);
        assertThat(player.body())
                .isEqualTo(organiser.body().replace("SUMMARY:Fotbal 6v6", "SUMMARY:Football 6v6"))
                // Nobody else's name or address is in the file.
                .doesNotContain("Andrei", "@example.com");
    }

    @Test
    void aCancelledGameMarksTheEventCancelled() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "en");
        JsonNode game = create(andrei, football(tomorrow, "19:00", false));
        ok(joinByLink(mara, game, "mid"));
        ok(call(andrei.token(), "POST", "/api/v1/games/" + game.get("id").asString() + "/cancel", null));

        assertThat(calendar(mara, game).body()).contains("STATUS:CANCELLED").contains("SEQUENCE:1");
    }

    @Test
    void withoutASpotTheGameDoesNotExist() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "en");
        Person vlad = person("vlad", "en");
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "mid"));

        // A stranger, though the game is open to everyone; someone waiting for an answer; someone who left.
        assertProblem(calendar(vlad, game), 404, "game-not-found");
        ok(ask(vlad, game, "mid"));
        assertProblem(calendar(vlad, game), 404, "game-not-found");
        ok(joinByLink(mara, game, "fwd"));
        assertThat(calendar(mara, game).statusCode()).isEqualTo(200);
        ok(leave(mara, game));
        assertProblem(calendar(mara, game), 404, "game-not-found");

        assertProblem(
                call(andrei.token(), "GET", "/api/v1/games/" + UUID.randomUUID() + "/calendar.ics", null),
                404,
                "game-not-found");
        assertThat(get("/api/v1/games/" + game.get("id").asString() + "/calendar.ics")
                        .statusCode())
                .isEqualTo(401);
    }

    @Test
    void aGameWithoutATimeHasNoFileYet() throws Exception {
        Person andrei = person("andrei", "en");
        ObjectNode later = football(tomorrow, "19:00", false)
                .put("court", "find_later")
                .putNull("day")
                .putNull("startTime");
        later.putArray("candidateDays").add(tomorrow.toString());
        later.putArray("timeWindowIds").add("evening");

        assertProblem(calendar(andrei, create(andrei, later)), 409, "time-not-set");
    }
}
