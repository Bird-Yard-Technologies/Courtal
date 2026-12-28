package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.notification.NotificationTexts;
import app.courtal.notification.NotificationType;
import app.courtal.notification.Notifications;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Each game event notifies the right people, in their language, never the person who caused it. */
class NotificationsApiTest extends GameTestSupport {

    @Autowired
    Notifications notifications;

    Person andrei;
    Person mara;
    Person ioana;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
        ioana = person("ioana", "en");
    }

    JsonNode inbox(Person who) throws Exception {
        return ok(call(who.token(), "GET", "/api/v1/me/notifications", null));
    }

    List<String> texts(Person who) throws Exception {
        List<String> texts = new ArrayList<>();
        inbox(who)
                .get("items")
                .forEach(n -> texts.add(
                        n.get("type").asString() + ": " + n.get("text").asString()));
        return texts;
    }

    String membershipOf(JsonNode game, Person who) throws Exception {
        JsonNode sheet = ok(detail(andrei, game));
        for (JsonNode r : sheet.get("requests")) {
            if (r.get("player").get("userId").asString().equals(who.id().toString())) {
                return r.get("membershipId").asString();
            }
        }
        throw new AssertionError(who + " has no request");
    }

    @Test
    void aJoinRequestTellsTheOrganiserAndBurstsAreGrouped() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));
        ok(ask(mara, game, "def"));

        JsonNode page = inbox(andrei);
        assertThat(page.get("unreadCount").asInt()).isEqualTo(1);
        JsonNode first = page.get("items").get(0);
        assertThat(first.get("type").asString()).isEqualTo("join_request");
        assertThat(first.get("text").asString()).isEqualTo("Mara asked to join Football 6v6");
        assertThat(first.get("gameId").asString()).isEqualTo(game.get("id").asString());
        assertThat(first.get("chatId").isNull()).isTrue();
        assertThat(first.get("count").asInt()).isEqualTo(1);
        assertThat(first.get("read").asBoolean()).isFalse();
        assertThat(texts(mara)).isEmpty();

        ok(ask(ioana, game, "fwd"));
        page = inbox(andrei);
        assertThat(page.get("items")).hasSize(1);
        assertThat(page.get("items").get(0).get("text").asString()).isEqualTo("2 people asked to join Football 6v6");
        assertThat(page.get("items").get(0).get("count").asInt()).isEqualTo(2);

        // Once read, the next request starts a new notification.
        ok(call(andrei.token(), "POST", "/api/v1/me/notifications/read", json.createObjectNode()));
        ok(ask(person("radu", "en"), game, "def"));
        page = inbox(andrei);
        assertThat(page.get("unreadCount").asInt()).isEqualTo(1);
        assertThat(page.get("items")).hasSize(2);
        assertThat(page.get("items").get(0).get("text").asString()).isEqualTo("Radu asked to join Football 6v6");
        assertThat(page.get("items").get(1).get("read").asBoolean()).isTrue();
    }

    @Test
    void anApprovalLinkAsksTheOrganiserAndAnInstantJoinTellsThem() throws Exception {
        ObjectNode body = football(tomorrow, "19:00", false);
        body.put("linkJoin", "approval");
        ok(joinByLink(mara, create(andrei, body), "mid"));
        assertThat(texts(andrei)).containsExactly("join_request: Mara asked to join Football 6v6");

        JsonNode instant = create(andrei, football(tomorrow, "20:00", false));
        ok(joinByLink(ioana, instant, "mid"));
        JsonNode joined = inbox(andrei).get("items").get(0);
        assertThat(joined.get("type").asString()).isEqualTo("player_joined");
        assertThat(joined.get("text").asString()).isEqualTo("Ioana joined Football 6v6");
        assertThat(joined.get("gameId").asString()).isEqualTo(instant.get("id").asString());
        assertThat(joined.get("chatId").isNull()).isTrue();
        assertThat(texts(ioana)).as("nobody hears about their own join").isEmpty();

        // A burst from the same link is one notification.
        ok(joinByLink(person("radu", "en"), instant, "fwd"));
        assertThat(texts(andrei))
                .containsExactly(
                        "player_joined: 2 players joined Football 6v6",
                        "join_request: Mara asked to join Football 6v6");
        assertThat(inbox(andrei).get("items").get(0).get("count").asInt()).isEqualTo(2);
    }

    @Test
    void anInstantJoinTellsAnOrganiserInTheirLanguage() throws Exception {
        ok(joinByLink(andrei, create(mara, football(tomorrow, "19:00", false)), "fwd"));
        assertThat(texts(mara)).containsExactly("player_joined: Andrei a intrat în Fotbal 6v6");
    }

    @Test
    void theAnswerTellsThePersonWhoAskedInTheirLanguage() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));
        ok(ask(mara, game, "def"));
        ok(ask(ioana, game, "fwd"));
        ok(act(andrei, game, membershipOf(game, mara), "accept"));
        ok(act(andrei, game, membershipOf(game, ioana), "decline"));

        assertThat(texts(mara)).containsExactly("request_accepted: Andrei te-a acceptat în Fotbal 6v6");
        assertThat(texts(ioana)).containsExactly("request_declined: Andrei declined your request for Football 6v6");
        assertThat(texts(andrei)).containsExactly("join_request: 2 people asked to join Football 6v6");
    }

    @Test
    void changesAndCancellingTellEveryoneInTheGameButTheOrganiser() throws Exception {
        ObjectNode body = football(tomorrow, "19:00", true, "fwd");
        JsonNode game = create(andrei, body);
        ok(joinByLink(mara, game, "mid"));
        ok(ask(ioana, game, "fwd"));
        ok(call(andrei.token(), "POST", "/api/v1/me/notifications/read", json.createObjectNode()));

        body.put("startTime", "20:00");
        ok(call(andrei.token(), "PUT", "/api/v1/games/" + game.get("id").asString(), body));
        body.put("startTime", "20:30");
        ok(call(andrei.token(), "PUT", "/api/v1/games/" + game.get("id").asString(), body));
        String day = tomorrow.format(DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("ro")));
        assertThat(texts(mara))
                .containsExactly("game_changed: Andrei a schimbat Fotbal 6v6 (ora): " + day + ", la 20:30, "
                        + venueName(game) + ".");
        assertThat(inbox(mara).get("items").get(0).get("count").asInt()).isEqualTo(2);
        assertThat(texts(ioana))
                .containsExactly("game_changed: Andrei changed Football 6v6 (time): "
                        + tomorrow.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH)) + " at 20:30, "
                        + venueName(game) + ".");
        body.put("notes", "Aduceți apă").put("lengthMinutes", 60);
        ok(call(andrei.token(), "PUT", "/api/v1/games/" + game.get("id").asString(), body));
        assertThat(texts(mara).getFirst())
                .as("also what she has not seen yet (COURTAL-403)")
                .startsWith("game_changed: Andrei a schimbat Fotbal 6v6 (ora, durata, nota): " + day + ", la 20:30, ");
        // Seen once the game is open, from the app or from the link in the email (COURTAL-364).
        ok(detail(mara, game));
        ok(call(
                ioana.token(),
                "GET",
                "/api/v1/public/invites/" + game.get("code").asString(),
                null));
        assertThat(inbox(mara).get("unreadCount").asInt()).isZero();
        assertThat(inbox(ioana).get("unreadCount").asInt()).isZero();

        ok(call(andrei.token(), "POST", "/api/v1/games/" + game.get("id").asString() + "/cancel", null));
        assertThat(texts(mara))
                .first()
                .isEqualTo(
                        "game_cancelled: Andrei a anulat Fotbal 6v6: " + day + ", la 20:30, " + venueName(game) + ".");
        assertThat(texts(ioana))
                .first()
                .isEqualTo("game_cancelled: Andrei cancelled Football 6v6: "
                        + tomorrow.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH)) + " at 20:30, "
                        + venueName(game) + ".");
        assertThat(inbox(andrei).get("unreadCount").asInt()).isZero();
    }

    /** Nobody else could change or cancel the game, and its link would still offer a spot (COURTAL-363). */
    @Test
    void deletingTheAccountCancelsTheGamesItOrganisesAndTellsThePlayers() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "fwd").put("repeat", "weekly"));
        ok(joinByLink(mara, game, "mid"));
        ok(ask(ioana, game, "fwd"));
        JsonNode played = create(andrei, football(tomorrow, "10:00", false));
        moveToThePast(played);
        JsonNode maras = create(mara, football(tomorrow, "21:00", false));

        assertThat(call(andrei.token(), "DELETE", "/api/v1/me?confirm=true", null)
                        .statusCode())
                .isEqualTo(204);

        assertThat(texts(mara).getFirst())
                .startsWith("game_cancelled: Organizatorul a anulat Fotbal 6v6: ")
                .endsWith(", la 19:00, " + venueName(game) + ".");
        assertThat(texts(ioana).getFirst())
                .startsWith("game_cancelled: The organiser cancelled Football 6v6: ")
                .endsWith(" at 19:00, " + venueName(game) + ".");
        assertThat(status(game)).isEqualTo("cancelled");
        assertThat(status(played)).isNotEqualTo("cancelled");
        assertThat(status(maras)).isEqualTo("scheduled");
        assertThat(jdbc.queryForObject(
                        "SELECT s.status FROM game_series s JOIN games g ON g.series_id = s.id WHERE g.id = ?::uuid",
                        String.class,
                        game.get("id").asString()))
                .isEqualTo("ended");
    }

    /** COURTAL-415. */
    @Test
    void deletingTheAccountLeavesTheGamesOfOthers() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "fwd"));
        ok(joinByLink(mara, game, "mid"));
        JsonNode asked = create(andrei, football(tomorrow, "21:00", true, "fwd"));
        ok(ask(mara, asked, "fwd"));
        JsonNode played = create(andrei, football(tomorrow, "10:00", false));
        ok(joinByLink(mara, played, "mid"));
        moveToThePast(played);

        assertThat(call(mara.token(), "DELETE", "/api/v1/me?confirm=true", null).statusCode())
                .isEqualTo(204);

        assertThat(texts(andrei))
                .anySatisfy(
                        text -> assertThat(text)
                                .startsWith(
                                        "player_left: A player deleted their account and left Football 6v6. A midfielder spot"));
        assertThat(statuses(game)).containsExactly("left");
        assertThat(statuses(asked)).containsExactly("left");
        assertThat(statuses(played)).containsExactly("accepted");
    }

    /** The statuses of the former players of a game. */
    private List<String> statuses(JsonNode game) {
        return jdbc.queryForList(
                "SELECT status FROM memberships WHERE game_id = ?::uuid AND former_player",
                String.class,
                game.get("id").asString());
    }

    /** COURTAL-420. */
    @Test
    void theSameNewGameSentAgainStaysOne() throws Exception {
        String key = java.util.UUID.randomUUID().toString();
        JsonNode first = create(andrei, football(tomorrow, "18:00", false).put("requestKey", key));
        JsonNode again = create(andrei, football(tomorrow, "18:00", false).put("requestKey", key));
        assertThat(again.get("id")).isEqualTo(first.get("id"));
        JsonNode other = create(mara, football(tomorrow, "18:00", false).put("requestKey", key));
        assertThat(other.get("id")).as("a key is one person's").isNotEqualTo(first.get("id"));
        JsonNode second = create(andrei, football(tomorrow, "18:00", false));
        assertThat(second.get("id")).as("without a key").isNotEqualTo(first.get("id"));
    }

    /** COURTAL-419. */
    @Test
    void aGameThatHasStartedKeepsItsHourWhileItsNotesChange() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        var yesterday = tomorrow.minusDays(2);
        jdbc.update(
                "UPDATE games SET starts_at = ? WHERE id = ?::uuid",
                java.sql.Timestamp.from(
                        yesterday.atTime(18, 0).atZone(GameService.CLUJ).toInstant()),
                game.get("id").asString());
        String path = "/api/v1/games/" + game.get("id").asString();
        ok(call(andrei.token(), "PUT", path, football(yesterday, "18:00", false).put("notes", "Terenul 2")));
        assertThat(call(andrei.token(), "PUT", path, football(yesterday, "17:00", false))
                        .statusCode())
                .as("another hour that has passed")
                .isEqualTo(400);
    }

    @Test
    void onlyPeopleTheOrganiserPlayedWithCanBeAddedAndTheyAreTold() throws Exception {
        ObjectNode body = football(tomorrow, "19:00", false);
        body.withArray("namedPlayers")
                .addObject()
                .put("positionId", "mid")
                .put("userId", mara.id().toString());
        assertThat(call(andrei.token(), "POST", "/api/v1/games", body).statusCode())
                .as("a stranger")
                .isEqualTo(400);

        JsonNode played = create(andrei, football(tomorrow, "10:00", false));
        ok(joinByLink(mara, played, "mid"));
        moveToThePast(played);
        JsonNode game = create(andrei, body);
        assertThat(texts(mara))
                .first()
                .asString()
                .startsWith("added_to_game: Andrei te-a adăugat în Fotbal 6v6: ")
                .endsWith(", la 19:00, " + venueName(game) + ".");

        // An edit tells only who is new, and who was taken out.
        String path = "/api/v1/games/" + game.get("id").asString();
        int before = texts(mara).size();
        body.put("notes", "Aduceți o minge.");
        ok(call(andrei.token(), "PUT", path, body));
        assertThat(texts(mara)).hasSize(before + 1).first().asString().startsWith("game_changed: ");
        body.withArray("namedPlayers").remove(1);
        ok(call(andrei.token(), "PUT", path, body));
        assertThat(texts(mara).getFirst()).startsWith("removed_from_game: Andrei te-a scos din Fotbal 6v6: ");

        // Put back by an edit, and out by herself.
        body.withArray("namedPlayers")
                .addObject()
                .put("positionId", "mid")
                .put("userId", mara.id().toString());
        ok(call(andrei.token(), "PUT", path, body));
        assertThat(call(mara.token(), "DELETE", path + "/my-spot", null).statusCode())
                .isEqualTo(204);

        body.withArray("namedPlayers").remove(1);
        ok(call(andrei.token(), "PUT", path, body));
        jdbc.update(
                "INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, now())", mara.id(), andrei.id());
        body.withArray("namedPlayers")
                .addObject()
                .put("positionId", "mid")
                .put("userId", mara.id().toString());
        assertThat(call(andrei.token(), "PUT", path, body).statusCode())
                .as("she blocked the organiser")
                .isEqualTo(400);
    }

    private static String venueName(JsonNode game) {
        return game.get("venue").get("name").asString();
    }

    private String status(JsonNode game) {
        return jdbc.queryForObject(
                "SELECT status FROM games WHERE id = ?::uuid",
                String.class,
                game.get("id").asString());
    }

    /** The Leave dialog promises "{name} gets a message and your spot opens up." */
    @Test
    void leavingTellsTheOrganiserWhichSpotOpened() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", false));
        ok(joinByLink(mara, game, "mid"));
        ok(joinByLink(ioana, game, "def"));
        read(andrei);

        ok(leave(ioana, game));
        JsonNode left = inbox(andrei).get("items").get(0);
        assertThat(left.get("type").asString()).isEqualTo("player_left");
        assertThat(left.get("text").asString()).isEqualTo("Ioana left Football 6v6. A defender spot is open.");
        assertThat(left.get("gameId").asString()).isEqualTo(game.get("id").asString());
        assertThat(left.get("chatId").isNull()).isTrue();
        assertThat(left.get("count").asInt()).isEqualTo(1);
        assertThat(left.get("read").asBoolean()).isFalse();
        assertThat(texts(ioana)).as("nobody hears about their own leaving").isEmpty();
        assertThat(texts(mara)).isEmpty();

        // A second dropout while the first is unread is grouped into it.
        ok(leave(mara, game));
        JsonNode page = inbox(andrei);
        assertThat(page.get("unreadCount").asInt()).isEqualTo(1);
        assertThat(page.get("items").get(0).get("text").asString())
                .isEqualTo("2 players left Football 6v6. 2 spots are open.");
        assertThat(page.get("items").get(0).get("count").asInt()).isEqualTo(2);
        assertThat(texts(mara)).isEmpty();
    }

    @Test
    void leavingTellsAnOrganiserInTheirLanguageAndWithoutPositions() throws Exception {
        JsonNode football = create(mara, football(tomorrow, "19:00", false));
        ok(joinByLink(andrei, football, "def"));
        ok(joinByLink(ioana, football, "mid"));
        read(mara);
        ok(leave(andrei, football));
        assertThat(texts(mara))
                .first()
                .isEqualTo("player_left: Andrei a ieșit din Fotbal 6v6. S-a eliberat un loc de fundaș.");
        ok(leave(ioana, football));
        assertThat(texts(mara))
                .first()
                .isEqualTo("player_left: 2 jucători au ieșit din Fotbal 6v6. S-au eliberat 2 locuri.");

        JsonNode singles = create(andrei, singles(tomorrow, "10:00"));
        ok(ask(ioana, singles, null));
        ok(act(andrei, singles, membershipOf(singles, ioana), "accept"));
        read(andrei);
        ok(leave(ioana, singles));
        assertThat(texts(andrei)).first().isEqualTo("player_left: Ioana left Tennis singles. A spot is open.");

        JsonNode tenis = create(mara, singles(tomorrow, "11:00"));
        ok(ask(andrei, tenis, null));
        String request = ok(detail(mara, tenis))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
        ok(act(mara, tenis, request, "accept"));
        read(mara);
        ok(leave(andrei, tenis));
        assertThat(texts(mara)).first().isEqualTo("player_left: Andrei a ieșit din Tenis simplu. S-a eliberat un loc.");
    }

    @Test
    void removalTellsThePlayerAndIsNotALeave() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", false));
        ok(joinByLink(mara, game, "mid"));
        ok(joinByLink(ioana, game, "fwd"));
        read(andrei);

        ok(act(andrei, game, spotOf(game, mara), "remove"));
        ok(act(andrei, game, spotOf(game, ioana), "remove"));
        String vlad = null;
        for (JsonNode p : ok(detail(andrei, game)).get("players")) {
            if (p.get("guest").asBoolean()) {
                vlad = p.get("membershipId").asString();
            }
        }
        ok(act(andrei, game, vlad, "remove"));

        JsonNode removed = inbox(mara).get("items").get(0);
        assertThat(removed.get("type").asString()).isEqualTo("removed_from_game");
        assertThat(removed.get("text").asString())
                .startsWith("Andrei te-a scos din Fotbal 6v6: ")
                .endsWith(", la 19:00, Făget Sport Arena.");
        assertThat(removed.get("gameId").isNull())
                .as("the game is no longer hers to open")
                .isTrue();
        assertThat(removed.get("chatId").isNull()).isTrue();
        assertThat(texts(mara)).hasSize(1);
        assertThat(texts(ioana))
                .hasSize(1)
                .first()
                .asString()
                .startsWith("removed_from_game: Andrei removed you from Football 6v6: ")
                .endsWith(" at 19:00, Făget Sport Arena.");
        assertThat(inbox(andrei).get("unreadCount").asInt())
                .as("the organiser gets no player_left for his own removals")
                .isZero();
    }

    @Test
    void cancellingARequestTellsNobody() throws Exception {
        JsonNode open = create(andrei, football(tomorrow, "20:00", true, "def"));
        ok(ask(mara, open, "def"));
        ok(leave(mara, open));

        assertThat(texts(mara)).isEmpty();
        assertThat(texts(andrei)).containsExactly("join_request: Mara asked to join Football 6v6");
    }

    void read(Person who) throws Exception {
        ok(call(who.token(), "POST", "/api/v1/me/notifications/read", json.createObjectNode()));
    }

    /** The accepted player's spot, from the organiser's game sheet. */
    String spotOf(JsonNode game, Person who) throws Exception {
        for (JsonNode p : ok(detail(andrei, game)).get("players")) {
            if (who.id().toString().equals(p.get("userId").asString())) {
                return p.get("membershipId").asString();
            }
        }
        throw new AssertionError(who + " is not in the game");
    }

    @Test
    void markingReadByIdIgnoresOtherPeoplesNotifications() throws Exception {
        JsonNode one = create(andrei, football(tomorrow, "19:00", true, "def"));
        JsonNode two = create(andrei, football(tomorrow, "20:00", true, "def"));
        ok(ask(mara, one, "def"));
        ok(ask(mara, two, "def"));
        JsonNode items = inbox(andrei).get("items");
        assertThat(items).hasSize(2);

        ObjectNode body = json.createObjectNode();
        body.putArray("ids").add(items.get(0).get("id").asString());
        ok(call(mara.token(), "POST", "/api/v1/me/notifications/read", body));
        assertThat(inbox(andrei).get("unreadCount").asInt()).isEqualTo(2);
        ok(call(andrei.token(), "POST", "/api/v1/me/notifications/read", body));
        assertThat(inbox(andrei).get("unreadCount").asInt()).isEqualTo(1);

        JsonNode page = ok(call(andrei.token(), "GET", "/api/v1/me/notifications?limit=1", null));
        assertThat(page.get("items")).hasSize(1);
        JsonNode rest = ok(call(
                andrei.token(),
                "GET",
                "/api/v1/me/notifications?limit=1&cursor="
                        + page.get("nextCursor").asString(),
                null));
        assertThat(rest.get("items")).hasSize(1);
        assertThat(rest.get("nextCursor").isNull()).isTrue();
        assertThat(rest.get("items").get(0).get("id").asString())
                .isNotEqualTo(page.get("items").get(0).get("id").asString());

        assertThat(get("/api/v1/me/notifications").statusCode()).isEqualTo(401);
    }

    @Test
    void chatMessagesAreGroupedPerChat() throws Exception {
        UUID chat = UUID.randomUUID();
        for (int i = 0; i < 3; i++) {
            notifications.notify(
                    andrei.id(),
                    NotificationType.chat_message,
                    null,
                    chat,
                    chat.toString(),
                    (lang, n) -> NotificationTexts.chatMessage(lang, n, "Football 6v6"));
        }
        for (int i = 0; i < 20; i++) {
            notifications.notify(
                    mara.id(),
                    NotificationType.chat_message,
                    null,
                    chat,
                    chat.toString(),
                    (lang, n) -> NotificationTexts.chatMessage(lang, n, "Fotbal 6v6"));
        }
        assertThat(texts(andrei)).containsExactly("chat_message: 3 new messages in Football 6v6");
        assertThat(inbox(andrei).get("items").get(0).get("chatId").asString()).isEqualTo(chat.toString());
        assertThat(texts(mara)).containsExactly("chat_message: 20 de mesaje noi în Fotbal 6v6");
        // A person who no longer exists is skipped.
        notifications.notify(
                UUID.randomUUID(),
                NotificationType.chat_message,
                null,
                chat,
                chat.toString(),
                (lang, n) -> NotificationTexts.chatMessage(lang, n, "Football 6v6"));
    }
}
