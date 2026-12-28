package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** COURTAL-213: saving and editing notes for players, refusing contact details in them, and who sees them. */
class NotesApiTest extends GameTestSupport {

    static final String NOTES = "No slide tackles.\nBring a light and a dark shirt.";

    @Autowired
    GameSeries series;

    Person andrei;
    Person mara;
    Person vlad;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
        vlad = person("vlad", "en");
    }

    static String path(JsonNode game) {
        return "/api/v1/games/" + game.get("id").asString();
    }

    ObjectNode privateGame(String notes) {
        return football(tomorrow, "19:00", false).put("notes", notes);
    }

    JsonNode invite(JsonNode game) throws Exception {
        HttpResponse<String> r = send(HttpRequest.newBuilder(
                        url("/api/v1/public/invites/" + game.get("code").asString()))
                .GET()
                .build());
        return ok(r);
    }

    void assertNotesRefused(HttpResponse<String> r) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(400);
        assertThat(json.readTree(r.body()).get("errors").get(0).get("field").asString())
                .as(r.body())
                .isEqualTo("notes");
    }

    @Test
    void notesAreSavedEditedAndCleared() throws Exception {
        JsonNode game = create(andrei, privateGame("  " + NOTES + "  "));
        assertThat(game.get("notes").asString()).isEqualTo(NOTES);
        assertThat(ok(call(andrei.token(), "GET", path(game), null))
                        .get("notes")
                        .asString())
                .isEqualTo(NOTES);

        JsonNode edited = ok(call(andrei.token(), "PUT", path(game), privateGame("To 11, winners stay.")));
        assertThat(edited.get("notes").asString()).isEqualTo("To 11, winners stay.");

        // Like every other field, what is not sent is gone.
        JsonNode cleared = ok(call(andrei.token(), "PUT", path(game), football(tomorrow, "19:00", false)));
        assertThat(cleared.get("notes").isNull()).isTrue();
        assertThat(create(andrei, privateGame("   ")).get("notes").isNull()).isTrue();
    }

    @Test
    void contactDetailsAndLongNotesAreRefused() throws Exception {
        for (String notes : new String[] {
            "Call me on 0722 123 456", "andrei@example.com", "Join the group: wa.me/40722123456", "x".repeat(201)
        }) {
            assertNotesRefused(call(andrei.token(), "POST", "/api/v1/games", privateGame(notes)));
        }
        JsonNode game = create(andrei, privateGame(NOTES));
        assertNotesRefused(call(andrei.token(), "PUT", path(game), privateGame("Sună la 0722.123.456")));
        assertThat(ok(call(andrei.token(), "GET", path(game), null))
                        .get("notes")
                        .asString())
                .as("the notes before stay")
                .isEqualTo(NOTES);
        assertThat(create(andrei, privateGame("y".repeat(200))).get("notes").asString())
                .hasSize(200);
    }

    /** Open games show the place to everyone, so a typed one follows the same rule (COURTAL-367). */
    @Test
    void contactDetailsInATypedPlaceAreRefused() throws Exception {
        for (String place :
                new String[] {"Teren, sună la 0722 123 456", "Teren andrei@example.com", "Vezi wa.me/40722123456"}) {
            HttpResponse<String> refused = call(andrei.token(), "POST", "/api/v1/games", at(place));
            assertThat(refused.statusCode()).as(refused.body()).isEqualTo(400);
            assertThat(json.readTree(refused.body())
                            .get("errors")
                            .get(0)
                            .get("field")
                            .asString())
                    .isEqualTo("customVenueName");
        }
        for (String place : new String[] {"Str. Fabricii 105, 400632 Cluj-Napoca", "Sala Școlii nr. 7, etaj 2"}) {
            create(andrei, at(place));
        }
    }

    private ObjectNode at(String place) {
        return football(tomorrow, "19:00", true, "mid").putNull("venueId").put("customVenueName", place);
    }

    @Test
    void peopleSeeNotesWhereTheySeeTheGameAndNowhereElse() throws Exception {
        JsonNode secret = create(andrei, privateGame(NOTES));
        JsonNode open = create(andrei, football(tomorrow, "21:00", true, "mid").put("notes", "To 11, winners stay."));
        ok(joinByLink(mara, secret, "mid"));

        assertThat(ok(detail(andrei, secret)).get("notes").asString()).isEqualTo(NOTES);
        assertThat(ok(detail(mara, secret)).get("notes").asString()).isEqualTo(NOTES);
        assertThat(invite(secret).get("notes").asString()).isEqualTo(NOTES);

        // A stranger: not the private game, and the open one on its sheet.
        assertProblem(detail(vlad, secret), 404, "game-not-found");
        assertThat(ok(detail(vlad, open)).get("notes").asString()).isEqualTo("To 11, winners stay.");
        assertThat(ok(call(vlad.token(), "GET", "/api/v1/open-games?cityId=cluj", null))
                        .toString())
                .contains(open.get("id").asString())
                .doesNotContain("slide tackles", secret.get("id").asString());
    }

    @Test
    void theNextGameOfASeriesHasTheSameNotes() throws Exception {
        create(andrei, privateGame(NOTES).put("repeat", "weekly"));

        assertThat(series.createDue(tomorrow.plusDays(7).minusDays(3))).isEqualTo(1);

        assertThat(jdbc.queryForList("SELECT notes FROM games", String.class)).containsExactly(NOTES, NOTES);
    }
}
