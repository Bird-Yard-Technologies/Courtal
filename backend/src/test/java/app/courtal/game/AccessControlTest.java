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
 * COURTAL-103: every endpoint checks who is calling. A stranger, and a player who is not the organiser, try to read or
 * change someone else's game, roster, payments, series, chat and profile. Each attempt must fail without leaking the
 * game, and must change nothing.
 */
class AccessControlTest extends GameTestSupport {

    Person andrei; // organiser
    Person mara; // a player in Andrei's game
    Person mallory; // not in the game

    JsonNode game;
    String gameId;
    String chatId;
    String maraMembership;

    @BeforeEach
    void privateGameWithAPlayer() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "en");
        mallory = person("mallory", "en");
        game = create(andrei, football(tomorrow, "19:00", false).put("repeat", "weekly"));
        gameId = game.get("id").asString();
        ok(joinByLink(mara, game, "mid"));
        chatId = ok(call(andrei.token(), "GET", "/api/v1/games/" + gameId + "/chat", null))
                .get("id")
                .asString();
        maraMembership = jdbc.queryForObject(
                "SELECT id::text FROM memberships WHERE game_id = ?::uuid AND user_id = ?",
                String.class,
                gameId,
                mara.id());
        ObjectNode price = json.createObjectNode().put("priceRon", 200).put("method", "cash");
        ok(call(andrei.token(), "PUT", "/api/v1/games/" + gameId + "/cost-split", price));
    }

    /** What only the organiser may do. */
    List<String[]> organiserOnly() {
        String g = "/api/v1/games/" + gameId;
        String series = "/api/v1/series/" + game.get("series").get("id").asString();
        return List.of(
                new String[] {"GET", g},
                new String[] {"PUT", g},
                new String[] {"POST", g + "/cancel"},
                new String[] {"GET", g + "/invite-message?language=en"},
                new String[] {"GET", g + "/cost-split"},
                new String[] {"PUT", g + "/cost-split"},
                new String[] {"PUT", g + "/cost-split/players/" + maraMembership},
                new String[] {"POST", g + "/payment-requests"},
                new String[] {"POST", g + "/payment-reminders"},
                new String[] {"POST", g + "/members/" + maraMembership + "/remove"},
                new String[] {"GET", series},
                new String[] {"PUT", series});
    }

    Object bodyFor(String method, String path) {
        if (path.endsWith("/cost-split")) {
            return json.createObjectNode().put("priceRon", 1).put("method", "cash");
        }
        if (path.contains("/cost-split/players/")) {
            return json.createObjectNode().put("paid", true);
        }
        if (path.startsWith("/api/v1/series/")) {
            return json.createObjectNode().put("status", "ended").putNull("endsOn");
        }
        if (method.equals("PUT") && path.startsWith("/api/v1/games/")) {
            return football(tomorrow, "08:00", true, "def").put("repeat", "weekly");
        }
        return method.equals("GET") ? null : json.createObjectNode();
    }

    @Test
    void organiserOnlyEndpointsRefuseEveryoneElse() throws Exception {
        List<String> leaks = new ArrayList<>();
        for (Person who : List.of(mallory, mara)) {
            for (String[] e : organiserOnly()) {
                HttpResponse<String> r = call(who.token(), e[0], e[1], bodyFor(e[0], e[1]));
                if (r.statusCode() != 404 || r.body().contains("Football")) {
                    leaks.add(who + " " + e[0] + " " + e[1] + " -> " + r.statusCode() + " " + r.body());
                }
            }
        }
        assertThat(leaks).isEmpty();

        // Nothing changed.
        JsonNode after = ok(call(andrei.token(), "GET", "/api/v1/games/" + gameId, null));
        assertThat(after.get("status").asString()).isEqualTo("scheduled");
        assertThat(after.get("startsAt").asString())
                .isEqualTo(game.get("startsAt").asString());
        assertThat(after.get("series").get("status").asString()).isEqualTo("active");
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/games/" + gameId + "/cost-split", null))
                        .toString())
                .contains("200");
        assertThat(jdbc.queryForObject(
                        "SELECT status FROM memberships WHERE id = ?::uuid", String.class, maraMembership))
                .isEqualTo("accepted");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM payment_requests", Integer.class))
                .isZero();
    }

    @Test
    void aPrivateGameDoesNotExistForAStranger() throws Exception {
        String g = "/api/v1/games/" + gameId;
        for (String[] e : List.of(
                new String[] {"GET", g + "/detail"},
                new String[] {"POST", g + "/join-requests"},
                new String[] {"DELETE", g + "/my-spot"},
                new String[] {"POST", g + "/my-spot/confirm"},
                new String[] {"GET", g + "/my-payment"})) {
            HttpResponse<String> r =
                    call(mallory.token(), e[0], e[1], e[0].equals("POST") ? json.createObjectNode() : null);
            assertThat(r.statusCode()).as(e[0] + " " + e[1] + ": " + r.body()).isEqualTo(404);
            assertThat(r.body()).doesNotContain("Football").doesNotContain("Mara");
        }
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM memberships WHERE game_id = ?::uuid AND user_id = ?",
                        Integer.class,
                        gameId,
                        mallory.id()))
                .isZero();
    }

    @Test
    void aChatIsOnlyForItsMembers() throws Exception {
        String c = "/api/v1/chats/" + chatId;
        for (String[] e : List.of(
                new String[] {"GET", "/api/v1/games/" + gameId + "/chat"},
                new String[] {"GET", c},
                new String[] {"GET", c + "/messages"},
                new String[] {"POST", c + "/messages"},
                new String[] {"POST", c + "/read"})) {
            Object body = e[1].endsWith("/messages") && e[0].equals("POST")
                    ? json.createObjectNode().put("text", "hello")
                    : e[0].equals("POST") ? json.createObjectNode() : null;
            HttpResponse<String> r = call(mallory.token(), e[0], e[1], body);
            assertThat(r.statusCode()).as(e[0] + " " + e[1] + ": " + r.body()).isEqualTo(404);
            assertThat(r.body()).doesNotContain("Football");
        }
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM chat_messages WHERE chat_id = ?::uuid AND kind = 'text'",
                        Integer.class,
                        chatId))
                .isZero();
        // The chats inbox lists only my own chats.
        assertThat(ok(call(mallory.token(), "GET", "/api/v1/chats", null)).toString())
                .doesNotContain(chatId);
    }

    @Test
    void myListsAndProfileAreMyOwn() throws Exception {
        // Andrei has a notification (Mara wrote in the chat); Mallory cannot mark it read, nor see it.
        ok(call(
                mara.token(),
                "POST",
                "/api/v1/chats/" + chatId + "/messages",
                json.createObjectNode().put("text", "Hi")));
        String andreisNotification = jdbc.queryForObject(
                "SELECT id::text FROM notifications WHERE user_id = ? LIMIT 1", String.class, andrei.id());
        ObjectNode read = json.createObjectNode();
        read.putArray("ids").add(andreisNotification);
        assertThat(call(mallory.token(), "POST", "/api/v1/me/notifications/read", read)
                        .statusCode())
                .isEqualTo(204);
        assertThat(jdbc.queryForObject(
                        "SELECT read_at IS NULL FROM notifications WHERE id = ?::uuid",
                        Boolean.class,
                        andreisNotification))
                .isTrue();
        assertThat(ok(call(mallory.token(), "GET", "/api/v1/me/notifications", null))
                        .toString())
                .doesNotContain(andreisNotification);

        // My games, stats, badges and history are mine only.
        for (String path : List.of(
                "/api/v1/me/games?role=joined",
                "/api/v1/me/games?role=organised",
                "/api/v1/me/history",
                "/api/v1/me/played-with")) {
            assertThat(ok(call(mallory.token(), "GET", path, null)).toString())
                    .as(path)
                    .doesNotContain(gameId)
                    .doesNotContain("Football 6v6");
        }

        // Changing my profile changes mine, never Andrei's.
        ok(call(mallory.token(), "PATCH", "/api/v1/me", json.createObjectNode().put("firstName", "Andrea")));
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/me", null))
                        .get("firstName")
                        .asString())
                .isEqualTo("Andrei");

        // Bug reports are for the team only.
        assertProblem(call(mallory.token(), "GET", "/api/v1/bug-reports", null), 403, "forbidden");
    }

    @Test
    void everyPrivateEndpointNeedsASignedInUser() throws Exception {
        List<String> open = new ArrayList<>();
        String g = "/api/v1/games/" + gameId;
        for (String[] e : List.of(
                new String[] {"GET", "/api/v1/me"},
                new String[] {"PATCH", "/api/v1/me"},
                new String[] {"DELETE", "/api/v1/me"},
                new String[] {"POST", "/api/v1/games"},
                new String[] {"GET", g},
                new String[] {"GET", g + "/detail"},
                new String[] {"GET", "/api/v1/open-games?cityId=cluj"},
                new String[] {"GET", "/api/v1/me/games"},
                new String[] {"GET", "/api/v1/me/notifications"},
                new String[] {"GET", "/api/v1/me/notification-settings"},
                new String[] {"GET", "/api/v1/chats"},
                new String[] {"GET", "/api/v1/chats/" + chatId + "/messages"},
                new String[] {"GET", "/api/v1/venues?cityId=cluj"},
                new String[] {"GET", "/api/v1/players/" + andrei.id()},
                new String[] {
                    "GET", "/api/v1/series/" + game.get("series").get("id").asString()
                },
                new String[] {"GET", g + "/cost-split"},
                new String[] {"GET", "/api/v1/bug-reports"},
                new String[] {"POST", "/api/v1/invites/" + game.get("code").asString() + "/join"})) {
            HttpResponse<String> r = call(null, e[0], e[1], e[0].equals("GET") ? null : json.createObjectNode());
            // 401 (no session) or 403 (the CSRF check, for a browser without a session): never the data.
            if (r.statusCode() != 401 && r.statusCode() != 403) {
                open.add(e[0] + " " + e[1] + " -> " + r.statusCode());
            }
        }
        assertThat(open).isEmpty();
    }
}
