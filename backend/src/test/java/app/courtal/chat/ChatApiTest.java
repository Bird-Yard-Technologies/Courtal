package app.courtal.chat;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** The group chat over REST: lifecycle, membership, messages, unread counts and decision D6. */
class ChatApiTest extends GameTestSupport {

    @Autowired
    ChatCloser closer;

    @Test
    void aGameOpensItsChatWithTheSystemMessage() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));

        JsonNode chat = ok(gameChat(andrei, game));
        assertThat(chat.get("gameId").asString()).isEqualTo(game.get("id").asString());
        assertThat(chat.get("title").asString()).isEqualTo(game.get("title").asString());
        assertThat(chat.get("sportId").asString()).isEqualTo("football");
        assertThat(chat.get("playerCount").asInt())
                .as("Andrei and Vlad, added by name")
                .isEqualTo(2);
        assertThat(chat.get("organiser").asBoolean()).isTrue();
        assertThat(chat.get("readOnly").asBoolean()).isFalse();
        assertThat(chat.get("closesAt").asString()).isEqualTo(game.get("endsAt").asString());
        assertThat(chat.get("unread").asBoolean()).isFalse();

        JsonNode messages = ok(messages(andrei, chat, null));
        assertThat(messages.get("items")).singleElement().satisfies(m -> {
            assertThat(m.get("kind").asString()).isEqualTo("system");
            assertThat(m.get("systemKey").asString()).isEqualTo("chat_opened");
            assertThat(m.get("sender").isNull()).isTrue();
            assertThat(m.get("text").isNull()).isTrue();
        });
        assertThat(ok(getChat(andrei, chat)).get("id").asString())
                .isEqualTo(chat.get("id").asString());

        JsonNode inbox = ok(call(andrei.token(), "GET", "/api/v1/chats", null));
        assertThat(inbox.get("unreadCount").asInt()).isZero();
        assertThat(inbox.get("items")).singleElement().satisfies(row -> {
            assertThat(row.get("id").asString()).isEqualTo(chat.get("id").asString());
            assertThat(row.get("lastMessage").get("systemKey").asString()).isEqualTo("chat_opened");
            assertThat(row.get("readOnly").asBoolean()).isFalse();
        });
    }

    @Test
    void onlyTheOrganiserAndAcceptedPlayersAreIn() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person stranger = person("ion", "en");
        JsonNode game = create(andrei, singles(tomorrow, "18:00"));
        JsonNode chat = ok(gameChat(andrei, game));

        ok(ask(mara, game, null));
        assertProblem(gameChat(mara, game), 404, "chat-not-found");

        String request = ok(detail(andrei, game))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
        ok(act(andrei, game, request, "accept"));
        JsonNode hers = ok(gameChat(mara, game));
        assertThat(hers.get("organiser").asBoolean()).isFalse();
        assertThat(hers.get("title").asString())
                .as("in her language")
                .isNotEqualTo(chat.get("title").asString());
        assertThat(hers.get("playerCount").asInt()).isEqualTo(2);

        for (Person outsider : List.of(stranger)) {
            assertProblem(getChat(outsider, chat), 404, "chat-not-found");
            assertProblem(gameChat(outsider, game), 404, "chat-not-found");
            assertProblem(messages(outsider, chat, null), 404, "chat-not-found");
            assertProblem(say(outsider, chat, "Salut"), 404, "chat-not-found");
            assertProblem(markRead(outsider, chat), 404, "chat-not-found");
        }

        ok(leave(mara, game));
        assertProblem(getChat(mara, chat), 404, "chat-not-found");
        assertProblem(say(mara, chat, "Pa"), 404, "chat-not-found");
        assertThat(ok(call(mara.token(), "GET", "/api/v1/chats", null)).get("items"))
                .isEmpty();
    }

    @Test
    void messagesAreTrimmedPlainTextWithTheFirstNameOnly() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00"));
        join(andrei, mara, game);
        JsonNode chat = ok(gameChat(andrei, game));

        HttpResponse<String> sent = say(mara, chat, "  <b>Ajung</b> la 18:20.\r\nPe curând  ");
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(201);
        JsonNode message = json.readTree(sent.body());
        assertThat(message.get("kind").asString()).isEqualTo("text");
        assertThat(message.get("systemKey").isNull()).isTrue();
        assertThat(message.get("text").asString()).isEqualTo("<b>Ajung</b> la 18:20.\nPe curând");
        assertThat(message.get("sender").get("userId").asString())
                .isEqualTo(mara.id().toString());
        assertThat(message.get("sender").get("firstName").asString()).isEqualTo("Mara");
        assertThat(message.get("sender").get("initial").asString()).isEqualTo("M");
        assertThat(message.get("sender").has("lastName")).isFalse();

        JsonNode newest = ok(messages(andrei, chat, null)).get("items").get(0);
        assertThat(newest.get("id").asString()).isEqualTo(message.get("id").asString());
        assertThat(newest.get("text").asString()).isEqualTo(message.get("text").asString());

        assertProblem(say(mara, chat, "   \n  "), 400, "validation");
        assertProblem(say(mara, chat, "x".repeat(1001)), 400, "validation");
    }

    @Test
    void unreadCountsFollowEachMembersLastRead() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00"));
        join(andrei, mara, game);
        JsonNode chat = ok(gameChat(andrei, game));

        ok(say(mara, chat, "Eu aduc mingea."));
        ok(say(mara, chat, "Și apă."));

        assertThat(ok(gameChat(andrei, game)).get("unread").asBoolean()).isTrue();
        JsonNode inbox = ok(call(andrei.token(), "GET", "/api/v1/chats", null));
        assertThat(inbox.get("unreadCount").asInt()).isEqualTo(1);
        assertThat(inbox.get("items").get(0).get("unread").asBoolean()).isTrue();
        assertThat(inbox.get("items").get(0).get("lastMessage").get("text").asString())
                .isEqualTo("Și apă.");
        assertThat(ok(gameChat(mara, game)).get("unread").asBoolean())
                .as("your own messages are never unread")
                .isFalse();

        assertThat(chatNotifications(andrei)).singleElement().satisfies(n -> {
            assertThat(n.get("type").asString()).isEqualTo("chat_message");
            assertThat(n.get("chatId").asString()).isEqualTo(chat.get("id").asString());
            assertThat(n.get("count").asInt()).isEqualTo(2);
            assertThat(n.get("text").asString())
                    .isEqualTo("2 new messages in " + chat.get("title").asString());
        });

        HttpResponse<String> read = markRead(andrei, chat);
        assertThat(read.statusCode()).isEqualTo(204);
        assertThat(ok(gameChat(andrei, game)).get("unread").asBoolean()).isFalse();
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/chats", null))
                        .get("unreadCount")
                        .asInt())
                .isZero();
        assertThat(chatNotifications(andrei))
                .as("opening the chat reads its notifications")
                .allSatisfy(n -> assertThat(n.get("read").asBoolean()).isTrue());
        assertThat(chatNotifications(mara))
                .as("nobody hears about their own messages")
                .isEmpty();
    }

    /** This person's "new message" notifications. */
    List<JsonNode> chatNotifications(Person who) throws Exception {
        List<JsonNode> found = new ArrayList<>();
        ok(call(who.token(), "GET", "/api/v1/me/notifications", null))
                .get("items")
                .forEach(n -> {
                    if (n.get("type").asString().equals("chat_message")) {
                        found.add(n);
                    }
                });
        return found;
    }

    @Test
    void theChatSaysWhoJoinedAndWhoLeft() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ioana = person("ioana", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", true, "def"));
        JsonNode chat = ok(gameChat(andrei, game));

        // From the instant link, and by being accepted.
        ok(joinByLink(mara, game, "mid"));
        assertThat(ok(gameChat(mara, game)).get("unread").asBoolean())
                .as("her own joining is not news to her")
                .isFalse();
        ok(ask(ioana, game, "def"));
        String request = ok(detail(andrei, game))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
        ok(act(andrei, game, request, "accept"));

        // Mara leaves, and the organiser removes Ioana: both read as "left".
        ok(leave(mara, game));
        ok(act(andrei, game, request, "remove"));
        // Vlad, added by name, has no account to name: his removal posts nothing.
        String vlad = null;
        for (JsonNode p : ok(detail(andrei, game)).get("players")) {
            if (p.get("guest").asBoolean()) {
                vlad = p.get("membershipId").asString();
            }
        }
        ok(act(andrei, game, vlad, "remove"));

        JsonNode items = ok(messages(andrei, chat, null)).get("items");
        List<String> said = new ArrayList<>();
        items.forEach(m -> said.add(m.get("systemKey").asString()
                + (m.has("about") ? " " + m.get("about").get("firstName").asString() : "")));
        assertThat(said)
                .containsExactly(
                        "player_left Ioana",
                        "player_left Mara",
                        "player_joined Ioana",
                        "player_joined Mara",
                        "chat_opened");
        JsonNode left = items.get(1);
        assertThat(left.get("kind").asString()).isEqualTo("system");
        assertThat(left.get("sender").isNull()).isTrue();
        assertThat(left.get("text").isNull()).isTrue();
        assertThat(left.get("about").get("userId").asString())
                .isEqualTo(mara.id().toString());
        assertThat(left.get("about").get("initial").asString()).isEqualTo("M");
        assertThat(left.get("about").has("lastName")).isFalse();
        assertThat(items.get(0).get("about").get("userId").asString())
                .isEqualTo(ioana.id().toString());
        assertThat(items.get(4).has("about")).as("left out on other messages").isFalse();

        JsonNode inbox = ok(call(andrei.token(), "GET", "/api/v1/chats", null));
        assertThat(inbox.get("items")
                        .get(0)
                        .get("lastMessage")
                        .get("about")
                        .get("firstName")
                        .asString())
                .isEqualTo("Ioana");

        // After Mara deletes her account, the message still reads, as a former player.
        assertThat(call(mara.token(), "DELETE", "/api/v1/me?confirm=true", null).statusCode())
                .isEqualTo(204);
        JsonNode former = ok(messages(andrei, chat, null)).get("items").get(1).get("about");
        assertThat(former.get("userId").isNull()).isTrue();
        assertThat(former.get("firstName").asString()).isEqualTo("Former player");
        assertThat(ok(messages(andrei, chat, null))
                        .get("items")
                        .get(3)
                        .get("about")
                        .get("userId")
                        .isNull())
                .isTrue();
    }

    @Test
    void historyPagesNewestFirst() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        JsonNode chat = ok(gameChat(andrei, game));
        for (int i = 1; i <= 24; i++) {
            ok(say(andrei, chat, "Message " + i));
        }

        JsonNode first = ok(messages(andrei, chat, "?limit=20"));
        assertThat(first.get("items")).hasSize(20);
        assertThat(first.get("items").get(0).get("text").asString()).isEqualTo("Message 24");
        String cursor = first.get("nextCursor").asString();
        JsonNode second = ok(messages(andrei, chat, "?limit=20&cursor=" + cursor));
        assertThat(second.get("items")).hasSize(5);
        assertThat(second.get("items").get(3).get("text").asString()).isEqualTo("Message 1");
        assertThat(second.get("items").get(4).get("systemKey").asString()).isEqualTo("chat_opened");
        assertThat(second.get("nextCursor").isNull()).isTrue();

        List<String> ids = new ArrayList<>();
        first.get("items").forEach(m -> ids.add(m.get("id").asString()));
        second.get("items").forEach(m -> ids.add(m.get("id").asString()));
        assertThat(ids).doesNotHaveDuplicates().hasSize(25);

        assertProblem(messages(andrei, chat, "?cursor=not-a-cursor"), 400, "validation");
    }

    @Test
    void theChatClosesWhenTheGameEndsAndIsDeletedAYearLater() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode game = create(andrei, singles(tomorrow, "18:00"));
        join(andrei, mara, game);
        JsonNode chat = ok(gameChat(andrei, game));
        ok(say(mara, chat, "Ne vedem mâine."));

        moveToThePast(game);
        assertThat(ok(gameChat(andrei, game)).get("readOnly").asBoolean())
                .as("read-only from the end time, even before the job runs")
                .isTrue();
        assertProblem(say(mara, chat, "Prea târziu"), 409, "chat-closed");

        assertThat(closer.closeDue())
                .containsExactly(java.util.UUID.fromString(chat.get("id").asString()));
        assertThat(closer.closeDue()).as("closed once").isEmpty();
        JsonNode closed = ok(gameChat(mara, game));
        assertThat(closed.get("readOnly").asBoolean()).isTrue();
        Instant end = Instant.parse(closed.get("closesAt").asString());
        assertThat(end).isBefore(Instant.now());
        assertThat(ok(messages(mara, chat, null)).get("items"))
                .as("chat opened, Mara joined, her message")
                .hasSize(3);
        assertThat(markRead(mara, chat).statusCode()).isEqualTo(204);
        assertThat(ok(call(mara.token(), "GET", "/api/v1/chats", null))
                        .get("items")
                        .get(0)
                        .get("readOnly")
                        .asBoolean())
                .isTrue();

        jdbc.update(
                "UPDATE chats SET closed_at = ? WHERE id = ?::uuid",
                java.sql.Timestamp.from(Instant.now().minus(364, ChronoUnit.DAYS)),
                chat.get("id").asString());
        assertThat(closer.deleteExpired()).as("kept for a year").isZero();
        jdbc.update(
                "UPDATE chats SET closed_at = ? WHERE id = ?::uuid",
                java.sql.Timestamp.from(Instant.now().minus(367, ChronoUnit.DAYS)),
                chat.get("id").asString());
        assertThat(closer.deleteExpired()).isEqualTo(1);
        assertProblem(getChat(mara, chat), 404, "chat-not-found");
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM chat_messages WHERE chat_id = ?::uuid",
                        Integer.class,
                        chat.get("id").asString()))
                .isZero();
    }

    @Test
    void cancellingTheGameClosesTheChat() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        JsonNode chat = ok(gameChat(andrei, game));

        ok(call(andrei.token(), "POST", "/api/v1/games/" + game.get("id").asString() + "/cancel", null));

        assertThat(ok(getChat(andrei, chat)).get("readOnly").asBoolean()).isTrue();
        assertThat(jdbc.queryForObject(
                        "SELECT closed_at IS NOT NULL FROM chats WHERE id = ?::uuid",
                        Boolean.class,
                        chat.get("id").asString()))
                .isTrue();
        assertProblem(say(andrei, chat, "Anyone?"), 409, "chat-closed");
    }

    /** COURTAL-420. */
    @Test
    void theSameMessageSentAgainStaysOne() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode chat = ok(gameChat(andrei, create(andrei, football(tomorrow, "18:00", false))));
        String path = "/api/v1/chats/" + chat.get("id").asString() + "/messages";
        var body = json.createObjectNode()
                .put("text", "Ne vedem la teren")
                .put("requestKey", UUID.randomUUID().toString());
        JsonNode first = ok(call(andrei.token(), "POST", path, body));
        JsonNode again = ok(call(andrei.token(), "POST", path, body));
        assertThat(again).isEqualTo(first);
        ok(call(
                andrei.token(),
                "POST",
                path,
                body.deepCopy().put("requestKey", UUID.randomUUID().toString())));
        assertThat(ok(messages(andrei, chat, null)).get("items").findValuesAsString("text"))
                .filteredOn("Ne vedem la teren"::equals)
                .as("the first one once, and the same words said again")
                .hasSize(2);
    }

    @Test
    void sendingIsRateLimited() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode game = create(andrei, football(tomorrow, "18:00", false));
        JsonNode chat = ok(gameChat(andrei, game));
        for (int i = 0; i < 30; i++) {
            ok(say(andrei, chat, "Spam " + i));
        }
        HttpResponse<String> blocked = say(andrei, chat, "One more");
        assertProblem(blocked, 429, "too-many-requests");
        assertThat(blocked.headers().firstValue("Retry-After")).isPresent();
    }

    @Test
    void cleaningKeepsLineBreaksAndDropsControlCharacters() {
        assertThat(Chats.clean("  a\u0000b\u0007\tc\r\nd  ")).isEqualTo("ab\tc\nd");
        assertThat(Chats.clean(null)).isEmpty();
    }

    // ---------------------------------------------------------------- helpers

    void join(Person organiser, Person player, JsonNode game) throws Exception {
        ok(ask(player, game, null));
        String request = ok(detail(organiser, game))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
        ok(act(organiser, game, request, "accept"));
    }

    HttpResponse<String> gameChat(Person who, JsonNode game) throws Exception {
        return call(who.token(), "GET", "/api/v1/games/" + game.get("id").asString() + "/chat", null);
    }

    HttpResponse<String> getChat(Person who, JsonNode chat) throws Exception {
        return call(who.token(), "GET", "/api/v1/chats/" + chat.get("id").asString(), null);
    }

    HttpResponse<String> messages(Person who, JsonNode chat, String query) throws Exception {
        return call(
                who.token(),
                "GET",
                "/api/v1/chats/" + chat.get("id").asString() + "/messages" + (query == null ? "" : query),
                null);
    }

    HttpResponse<String> say(Person who, JsonNode chat, String text) throws Exception {
        return call(
                who.token(),
                "POST",
                "/api/v1/chats/" + chat.get("id").asString() + "/messages",
                json.createObjectNode().put("text", text));
    }

    HttpResponse<String> markRead(Person who, JsonNode chat) throws Exception {
        return call(who.token(), "POST", "/api/v1/chats/" + chat.get("id").asString() + "/read", null);
    }
}
