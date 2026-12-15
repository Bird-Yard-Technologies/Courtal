package app.courtal.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.game.GameTestSupport;
import java.lang.reflect.Type;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.broker.SimpleBrokerMessageHandler;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import tools.jackson.databind.JsonNode;

/** The live connection of {@code api/CHAT.md}: signing in, who may subscribe, delivery, leaving and closing. */
class LiveChatTest extends GameTestSupport {

    @Autowired
    SimpleBrokerMessageHandler broker;

    @Autowired
    ChatCloser closer;

    private final List<StompSession> sessions = new ArrayList<>();
    private ThreadPoolTaskScheduler heartbeats;

    @AfterEach
    void disconnect() {
        sessions.stream().filter(StompSession::isConnected).forEach(StompSession::disconnect);
        sessions.clear();
        if (heartbeats != null) {
            heartbeats.shutdown();
        }
    }

    @Test
    void everyMemberGetsEachMessageLive() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode chat = chatWith(andrei, mara);

        Client his = connect(bearer(andrei), new WebSocketHttpHeaders());
        Client hers = connect(bearer(mara), new WebSocketHttpHeaders());
        assertThat(his.connected.get(5, TimeUnit.SECONDS).getHeartbeat())
                .as("the server offers a heartbeat every 10 seconds")
                .containsExactly(10_000, 10_000);
        BlockingQueue<Frame> toHim = his.subscribe(topic(chat));
        BlockingQueue<Frame> toHer = hers.subscribe(topic(chat));
        awaitSubscribers(topic(chat), 2);

        JsonNode sent = ok(say(mara, chat, "Ajung la 18:20."));

        for (BlockingQueue<Frame> queue : List.of(toHim, toHer)) {
            Frame frame = queue.poll(15, TimeUnit.SECONDS);
            assertThat(frame).as("everyone, the sender too").isNotNull();
            assertThat(frame.contentType()).isEqualTo("application/json");
            assertThat(frame.body().get("type").asString()).isEqualTo("message");
            assertThat(frame.body().get("chatId").asString())
                    .isEqualTo(chat.get("id").asString());
            assertThat(frame.body().get("message").get("id").asString())
                    .isEqualTo(sent.get("id").asString());
            assertThat(frame.body().get("message").get("text").asString()).isEqualTo("Ajung la 18:20.");
            assertThat(frame.body()
                            .get("message")
                            .get("sender")
                            .get("firstName")
                            .asString())
                    .isEqualTo("Mara");
            assertThat(frame.body().get("message").get("systemKey").isNull()).isTrue();
        }
    }

    @Test
    void outsidersAndSignedOutClientsAreRefused() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ion = person("ion", "en");
        JsonNode chat = chatWith(andrei, mara);

        Client stranger = connect(bearer(ion), new WebSocketHttpHeaders());
        stranger.subscribe(topic(chat));
        assertThat(stranger.refusal()).isIn("chat-not-found", CLOSED);

        Client wrongTopic = connect(bearer(andrei), new WebSocketHttpHeaders());
        wrongTopic.subscribe("/topic/everything");
        assertThat(wrongTopic.refusal()).isIn("chat-not-found", CLOSED);

        Client sender = connect(bearer(andrei), new WebSocketHttpHeaders());
        sender.session().send("/topic/chats/" + chat.get("id").asString(), "Salut".getBytes(StandardCharsets.UTF_8));
        assertThat(sender.refusal()).as("messages go over REST").isIn("send-over-rest", CLOSED);
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM chat_messages WHERE kind = 'text' AND text = 'Salut'", Integer.class))
                .isZero();

        StompHeaders badToken = new StompHeaders();
        badToken.add("Authorization", "Bearer not-a-token");
        assertRefused(badToken, new WebSocketHttpHeaders());
        assertRefused(new StompHeaders(), new WebSocketHttpHeaders());
        assertThat(subscribers(topic(chat))).isZero();
    }

    @Test
    void theWebsiteSignsInWithItsCookieAndTheCsrfToken() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode chat = chatWith(andrei, mara);
        WebSocketHttpHeaders cookies = new WebSocketHttpHeaders();
        cookies.add("Cookie", "courtal_session=" + andrei.token() + "; XSRF-TOKEN=a-csrf-token");

        StompHeaders withToken = new StompHeaders();
        withToken.add("X-XSRF-TOKEN", "a-csrf-token");
        Client website = connect(withToken, cookies);
        BlockingQueue<Frame> frames = website.subscribe(topic(chat));
        awaitSubscribers(topic(chat), 1);
        ok(say(mara, chat, "Salut"));
        assertThat(frames.poll(15, TimeUnit.SECONDS)).isNotNull();

        StompHeaders wrongToken = new StompHeaders();
        wrongToken.add("X-XSRF-TOKEN", "another-token");
        assertRefused(wrongToken, cookies);
        assertRefused(new StompHeaders(), cookies);
    }

    @Test
    void leavingTheGameEndsTheSubscription() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode chat = chatWith(andrei, mara);
        BlockingQueue<Frame> toHim =
                connect(bearer(andrei), new WebSocketHttpHeaders()).subscribe(topic(chat));
        BlockingQueue<Frame> toHer =
                connect(bearer(mara), new WebSocketHttpHeaders()).subscribe(topic(chat));
        awaitSubscribers(topic(chat), 2);

        ok(leave(mara, gameOf(chat)));
        awaitSubscribers(topic(chat), 1);
        ok(say(andrei, chat, "Who else can come?"));

        // He gets "Mara left" and his own message, each once.
        JsonNode left = null;
        JsonNode text = null;
        for (int i = 0; i < 2; i++) {
            Frame frame = toHim.poll(15, TimeUnit.SECONDS);
            assertThat(frame).isNotNull();
            assertThat(frame.body().get("type").asString()).isEqualTo("message");
            JsonNode message = frame.body().get("message");
            if (message.get("kind").asString().equals("system")) {
                left = message;
            } else {
                text = message;
            }
        }
        assertThat(left).as("the chat says she left").isNotNull();
        assertThat(left.get("systemKey").asString()).isEqualTo("player_left");
        assertThat(left.get("about").get("firstName").asString()).isEqualTo("Mara");
        assertThat(left.get("about").get("userId").asString())
                .isEqualTo(mara.id().toString());
        assertThat(text).isNotNull();
        assertThat(text.get("text").asString()).isEqualTo("Who else can come?");
        assertThat(text.has("about")).as("left out on other messages").isFalse();
        assertThat(toHer.poll(500, TimeUnit.MILLISECONDS))
                .as("her subscription ended before the message went out")
                .isNull();
    }

    @Test
    void closingTellsConnectedMembers() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        JsonNode chat = chatWith(andrei, mara);
        BlockingQueue<Frame> toHim =
                connect(bearer(andrei), new WebSocketHttpHeaders()).subscribe(topic(chat));
        awaitSubscribers(topic(chat), 1);

        moveToThePast(gameOf(chat));
        closer.closeDue();

        Frame closed = toHim.poll(15, TimeUnit.SECONDS);
        assertThat(closed).isNotNull();
        assertThat(closed.body().get("type").asString()).isEqualTo("closed");
        assertThat(closed.body().get("chatId").asString())
                .isEqualTo(chat.get("id").asString());
        assertThat(closed.body().get("message").isNull()).isTrue();
    }

    // ---------------------------------------------------------------- helpers

    record Frame(String contentType, JsonNode body) {}

    /** One STOMP connection: what it receives and the ERROR frames' {@code message} headers. */
    static final String CLOSED = "closed by the server";

    final class Client extends StompSessionHandlerAdapter {
        final CompletableFuture<StompHeaders> connected = new CompletableFuture<>();
        final BlockingQueue<String> errors = new LinkedBlockingQueue<>();
        StompSession session;

        StompSession session() {
            return session;
        }

        @Override
        public void afterConnected(StompSession session, StompHeaders headers) {
            connected.complete(headers);
        }

        @Override
        public Type getPayloadType(StompHeaders headers) {
            return byte[].class;
        }

        @Override
        public void handleFrame(StompHeaders headers, Object payload) {
            errors.add(String.valueOf(headers.getFirst("message")));
        }

        /**
         * The server sends the ERROR frame and closes at once. Under load the close can win and the frame is dropped
         * from the send buffer (seen in CI), so a refusal shows either as its code or as the server closing.
         */
        @Override
        public void handleTransportError(StompSession session, Throwable exception) {
            errors.add(CLOSED);
        }

        /** The refusal's code, or {@link #CLOSED} when only the close arrived. */
        String refusal() throws InterruptedException {
            String first = errors.poll(15, TimeUnit.SECONDS);
            if (CLOSED.equals(first)) {
                // The frame may still follow the close notice.
                String code = errors.poll(1, TimeUnit.SECONDS);
                return code == null || CLOSED.equals(code) ? CLOSED : code;
            }
            return first;
        }

        BlockingQueue<Frame> subscribe(String destination) {
            BlockingQueue<Frame> frames = new LinkedBlockingQueue<>();
            session.subscribe(destination, new StompFrameHandler() {
                @Override
                public Type getPayloadType(StompHeaders headers) {
                    return byte[].class;
                }

                @Override
                public void handleFrame(StompHeaders headers, Object payload) {
                    frames.add(new Frame(String.valueOf(headers.getContentType()), json.readTree((byte[]) payload)));
                }
            });
            return frames;
        }
    }

    Client connect(StompHeaders connectHeaders, WebSocketHttpHeaders handshake) throws Exception {
        Client client = new Client();
        client.session = stomp().connectAsync("ws://localhost:" + port + "/ws", handshake, connectHeaders, client)
                .get(5, TimeUnit.SECONDS);
        sessions.add(client.session);
        return client;
    }

    void assertRefused(StompHeaders connectHeaders, WebSocketHttpHeaders handshake) throws Exception {
        Client client = new Client();
        assertThatThrownBy(() -> {
                    StompSession s = stomp().connectAsync(
                                    "ws://localhost:" + port + "/ws", handshake, connectHeaders, client)
                            .get(5, TimeUnit.SECONDS);
                    sessions.add(s);
                    client.connected.get(2, TimeUnit.SECONDS);
                })
                .isNotNull();
        assertThat(client.refusal()).isIn("unauthorized", CLOSED);
    }

    WebSocketStompClient stomp() {
        if (heartbeats == null) {
            heartbeats = new ThreadPoolTaskScheduler();
            heartbeats.initialize();
        }
        WebSocketStompClient client = new WebSocketStompClient(new StandardWebSocketClient());
        client.setTaskScheduler(heartbeats);
        client.setDefaultHeartbeat(new long[] {10_000, 10_000});
        return client;
    }

    static StompHeaders bearer(Person who) {
        StompHeaders h = new StompHeaders();
        h.add("Authorization", "Bearer " + who.token());
        return h;
    }

    static String topic(JsonNode chat) {
        return "/topic/chats/" + chat.get("id").asString();
    }

    int subscribers(String destination) {
        SimpMessageHeaderAccessor h = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
        h.setDestination(destination);
        return broker
                .getSubscriptionRegistry()
                .findSubscriptions(MessageBuilder.createMessage(new byte[0], h.getMessageHeaders()))
                .values()
                .stream()
                .mapToInt(List::size)
                .sum();
    }

    void awaitSubscribers(String destination, int count) throws InterruptedException {
        await(() -> subscribers(destination) == count, "subscribers to " + destination + " = " + count);
    }

    static void await(BooleanSupplier condition, String what) throws InterruptedException {
        long until = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (!condition.getAsBoolean()) {
            if (System.nanoTime() > until) {
                throw new AssertionError("Timed out waiting for " + what);
            }
            Thread.sleep(20);
        }
    }

    /** A tennis singles game by {@code organiser} with {@code player} accepted, and its chat. */
    JsonNode chatWith(Person organiser, Person player) throws Exception {
        JsonNode game = create(organiser, singles(tomorrow, "18:00"));
        ok(ask(player, game, null));
        String request = ok(detail(organiser, game))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
        ok(act(organiser, game, request, "accept"));
        return ok(
                call(organiser.token(), "GET", "/api/v1/games/" + game.get("id").asString() + "/chat", null));
    }

    JsonNode gameOf(JsonNode chat) {
        return json.createObjectNode().put("id", chat.get("gameId").asString());
    }

    java.net.http.HttpResponse<String> say(Person who, JsonNode chat, String text) throws Exception {
        return call(
                who.token(),
                "POST",
                "/api/v1/chats/" + chat.get("id").asString() + "/messages",
                json.createObjectNode().put("text", text));
    }
}
