package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** {@code GET /api/v1/me/played-with} over a few past games. */
class PlayedWithTest extends IntegrationTest {

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM games");
        jdbc.update("DELETE FROM users");
    }

    JsonNode signUp(String email) throws Exception {
        return json.readTree(send(HttpRequest.newBuilder(url("/api/v1/auth/sign-up"))
                        .header("Content-Type", "application/json")
                        .header("Courtal-Session", "body")
                        .POST(HttpRequest.BodyPublishers.ofString(
                                "{\"email\":\"" + email + "\",\"password\":\"a-long-enough-secret\"}"))
                        .build())
                .body());
    }

    UUID id(JsonNode session) {
        return UUID.fromString(session.get("user").get("id").asString());
    }

    /** A game that started {@code daysAgo} days ago (negative: in the future), with these players accepted. */
    void game(int daysAgo, String status, UUID organiser, List<UUID> players, String guest) {
        UUID gameId = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO games (id, organiser_id, sport_id, format_id, positions_enabled, level_id, city_id,"
                        + " venue_id, court, starts_at, length_minutes, link_join, invite_code, status)"
                        + " VALUES (?, ?, 'football', '6v6', false, 'int', 'cluj', 'faget', 'have', ?, 90, 'instant', ?, ?)",
                gameId,
                organiser,
                java.sql.Timestamp.from(Instant.now().minus(Duration.ofDays(daysAgo))),
                InviteCodes.next(),
                status);
        jdbc.update(
                "INSERT INTO memberships (id, game_id, user_id, role, status, source)"
                        + " VALUES (?, ?, ?, 'organiser', 'accepted', 'organiser')",
                UUID.randomUUID(),
                gameId,
                organiser);
        for (UUID p : players) {
            jdbc.update(
                    "INSERT INTO memberships (id, game_id, user_id, role, status, source)"
                            + " VALUES (?, ?, ?, 'player', 'accepted', 'invite_link')",
                    UUID.randomUUID(),
                    gameId,
                    p);
        }
        if (guest != null) {
            jdbc.update(
                    "INSERT INTO memberships (id, game_id, guest_name, role, status, source)"
                            + " VALUES (?, ?, ?, 'player', 'accepted', 'added_by_organiser')",
                    UUID.randomUUID(),
                    gameId,
                    guest);
        }
    }

    JsonNode playedWith(String token) throws Exception {
        var r = send(HttpRequest.newBuilder(url("/api/v1/me/played-with"))
                .header("Authorization", "Bearer " + token)
                .GET()
                .build());
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return json.readTree(r.body());
    }

    @Test
    void mostRecentFirstThenMostOftenWithoutGuestsOrStrangers() throws Exception {
        JsonNode me = signUp("andrei@example.com");
        UUID andrei = id(me);
        UUID ioana = id(signUp("ioana@example.com"));
        UUID vlad = id(signUp("vlad@example.com"));
        UUID mihai = id(signUp("mihai@example.com"));
        UUID stranger = id(signUp("stranger@example.com"));
        UUID future = id(signUp("future@example.com"));
        UUID cancelled = id(signUp("cancelled@example.com"));

        game(10, "finished", andrei, List.of(vlad, mihai), "Radu"); // Vlad and Mihai, 10 days ago
        game(3, "finished", andrei, List.of(vlad), null); // Vlad again, 3 days ago
        game(1, "scheduled", ioana, List.of(andrei), null); // yesterday, with Ioana as organiser
        game(-2, "scheduled", andrei, List.of(future), null); // not played yet
        game(5, "cancelled", andrei, List.of(cancelled), null); // never happened
        game(4, "finished", stranger, List.of(), null); // a game Andrei was not in

        JsonNode list = playedWith(me.get("accessToken").asString());

        assertThat(list.findValuesAsString("firstName")).containsExactly("ioana", "vlad", "mihai");
        assertThat(list.get(0).get("initial").asString()).isEqualTo("I");
        assertThat(list.get(0).get("userId").asString()).isEqualTo(ioana.toString());
        assertThat(list.toString()).doesNotContain("Radu").doesNotContain("@");
    }

    @Test
    void newUsersHaveNobodyAndTheListStopsAt12() throws Exception {
        JsonNode me = signUp("andrei@example.com");
        assertThat(playedWith(me.get("accessToken").asString())).isEmpty();

        UUID andrei = id(me);
        List<UUID> many = new java.util.ArrayList<>();
        for (int i = 0; i < 15; i++) {
            many.add(id(signUp("p" + i + "@example.com")));
        }
        game(2, "finished", andrei, many.subList(0, 11), null);
        game(1, "finished", andrei, many.subList(11, 15), null);

        assertThat(playedWith(me.get("accessToken").asString())).hasSize(12);
    }
}
