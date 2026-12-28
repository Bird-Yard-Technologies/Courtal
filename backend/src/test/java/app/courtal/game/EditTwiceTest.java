package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Two edits of one game that started from the same form (COURTAL-401). */
class EditTwiceTest extends GameTestSupport {

    private final LocalDate day = LocalDate.now(GameService.CLUJ).plusDays(3);

    @Test
    void anEditFromAnOlderFormDoesNotUndoANewerOne() throws Exception {
        Person ana = person("ana.twice@example.com");
        JsonNode game = create(ana, football(day, "10:00", false));
        String path = "/api/v1/games/" + game.get("id").asString();
        String opened = game.get("revision").asString();

        // Somebody joins: the form holds nothing of that, so it is still good.
        assertThat(joinByLink(person("dan.twice@example.com"), game, "mid").statusCode())
                .isEqualTo(200);
        assertThat(ok(call(ana.token(), "GET", path, null)).get("revision").asString())
                .isEqualTo(opened);

        ObjectNode onThePhone = football(day, "18:00", false).put("basedOn", opened);
        onThePhone.put("venueId", "gheorgheni");
        JsonNode changed = ok(call(ana.token(), "PUT", path, onThePhone));
        assertThat(changed.get("revision").asString()).isNotEqualTo(opened);

        ObjectNode onTheLaptop =
                football(day, "10:00", false).put("basedOn", opened).put("notes", "Aduceți mingi.");
        HttpResponse<String> refused = call(ana.token(), "PUT", path, onTheLaptop);
        assertProblem(refused, 409, "game-changed");
        JsonNode now = ok(call(ana.token(), "GET", path, null));
        assertThat(now.get("venue").get("id").asString()).isEqualTo("gheorgheni");
        assertThat(now.get("notes").isNull()).isTrue();

        // From the game as it is now it is saved, and so is an edit that does not say what it started from.
        onThePhone
                .put("basedOn", now.get("revision").asString())
                .put("notes", "Aduceți mingi.");
        JsonNode both = ok(call(ana.token(), "PUT", path, onThePhone));
        assertThat(both.get("startsAt").asString()).isEqualTo(now.get("startsAt").asString());
        assertThat(both.get("notes").asString()).isEqualTo("Aduceți mingi.");
        onThePhone.remove("basedOn");
        JsonNode again = ok(call(ana.token(), "PUT", path, onThePhone));
        assertThat(again.get("revision").asString())
                .as("nothing changed, though the friend was put in again")
                .isEqualTo(both.get("revision").asString());
    }
}
