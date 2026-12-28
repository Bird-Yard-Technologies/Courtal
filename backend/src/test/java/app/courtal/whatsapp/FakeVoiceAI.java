package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** OpenAI's Realtime API for tests, over real HTTP and WebSocket: the test plays the player and the model. */
final class FakeVoiceAI implements AutoCloseable {

    record Request(String line, Map<String, String> headers, String body) {}

    final List<Request> requests = new CopyOnWriteArrayList<>();
    final List<String> hungUp = new CopyOnWriteArrayList<>();
    /** Answers calls with an error, as when the key is wrong. */
    volatile boolean refuses;

    private static final HttpClient HTTP = HttpClient.newHttpClient();

    private final JsonMapper json = JsonMapper.builder().build();
    private final ServerSocket server;
    private final AtomicInteger calls = new AtomicInteger();
    private final BlockingQueue<JsonNode> received = new LinkedBlockingQueue<>();
    private volatile Socket joined;

    /** The text model is asked: the test, or the real one, answers. */
    record Thought(JsonNode request, CompletableFuture<String> reply) {}

    private final BlockingQueue<Thought> thoughts = new LinkedBlockingQueue<>();
    private Thought asked;
    private JsonNode told;
    /** With a key, the real text model answers. */
    volatile String realKey;

    FakeVoiceAI() {
        try {
            server = new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        Thread.ofVirtual().start(() -> {
            while (!server.isClosed()) {
                try {
                    Socket s = server.accept();
                    Thread.ofVirtual().start(() -> serve(s));
                } catch (IOException e) {
                    return;
                }
            }
        });
    }

    String url() {
        return "http://localhost:" + server.getLocalPort() + "/v1";
    }

    void forget() {
        requests.clear();
        hungUp.clear();
        received.clear();
        thoughts.clear();
        asked = null;
        told = null;
        refuses = false;
    }

    private void serve(Socket s) {
        try {
            DataInputStream in = new DataInputStream(new BufferedInputStream(s.getInputStream()));
            while (true) {
                String line = line(in);
                if (line == null || line.isEmpty()) {
                    return;
                }
                Map<String, String> headers = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
                for (String h = line(in); h != null && !h.isEmpty(); h = line(in)) {
                    headers.put(
                            h.substring(0, h.indexOf(':')),
                            h.substring(h.indexOf(':') + 1).strip());
                }
                byte[] body = in.readNBytes(Integer.parseInt(headers.getOrDefault("Content-Length", "0")));
                requests.add(new Request(line, headers, new String(body, StandardCharsets.UTF_8)));
                OutputStream out = s.getOutputStream();
                if (headers.getOrDefault("Upgrade", "").toLowerCase(Locale.ROOT).equals("websocket")) {
                    join(s, in, out, headers.get("Sec-WebSocket-Key"));
                    return;
                }
                if (line.contains("/chat/completions ")) {
                    respond(out, "200 OK", "Content-Type: application/json\r\n", think(body));
                } else if (line.contains("/hangup ")) {
                    hungUp.add(line.replaceAll(".*/calls/(.*)/hangup .*", "$1"));
                    respond(out, "200 OK", "", "");
                } else if (refuses) {
                    respond(
                            out,
                            "401 Unauthorized",
                            "",
                            "{\"error\":{\"type\":\"invalid_request_error\",\"code\":\"invalid_api_key\"}}");
                } else {
                    respond(
                            out,
                            "201 Created",
                            "Location: /v1/realtime/calls/rtc_test" + calls.incrementAndGet() + "\r\n",
                            "v=0 the answer");
                }
            }
        } catch (IOException e) {
            // The other side is gone.
        }
    }

    private String think(byte[] body) {
        if (realKey == null) {
            Thought t = new Thought(json.readTree(body), new CompletableFuture<>());
            thoughts.add(t);
            return t.reply().join();
        }
        try {
            HttpResponse<String> r = HTTP.send(
                    HttpRequest.newBuilder(URI.create("https://api.openai.com/v1/chat/completions"))
                            .header("Authorization", "Bearer " + realKey)
                            .header("Content-Type", "application/json")
                            .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                            .build(),
                    HttpResponse.BodyHandlers.ofString());
            assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
            for (JsonNode c : json.readTree(r.body())
                    .path("choices")
                    .path(0)
                    .path("message")
                    .path("tool_calls")) {
                System.out.println("        [" + c.path("function").path("name").asString("") + " "
                        + c.path("function").path("arguments").asString("") + "]");
            }
            return r.body();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    private static void respond(OutputStream out, String status, String headers, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        out.write(("HTTP/1.1 " + status + "\r\n" + headers + "Content-Length: " + bytes.length + "\r\n\r\n")
                .getBytes(StandardCharsets.UTF_8));
        out.write(bytes);
        out.flush();
    }

    private static String line(DataInputStream in) throws IOException {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        for (int c = in.read(); c != '\n'; c = in.read()) {
            if (c < 0) {
                return null;
            }
            if (c != '\r') {
                line.write(c);
            }
        }
        return line.toString(StandardCharsets.UTF_8);
    }

    private void join(Socket s, DataInputStream in, OutputStream out, String key) throws IOException {
        try {
            String accept = Base64.getEncoder()
                    .encodeToString(MessageDigest.getInstance("SHA-1")
                            .digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.UTF_8)));
            out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                            + "Sec-WebSocket-Accept: " + accept + "\r\n\r\n")
                    .getBytes(StandardCharsets.UTF_8));
            out.flush();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
        joined = s;
        ByteArrayOutputStream text = new ByteArrayOutputStream();
        while (true) {
            int first = in.readUnsignedByte();
            int length = in.readUnsignedByte() & 0x7f;
            if (length == 126) {
                length = in.readUnsignedShort();
            } else if (length == 127) {
                length = (int) in.readLong();
            }
            byte[] mask = in.readNBytes(4);
            byte[] data = in.readNBytes(length);
            for (int i = 0; i < data.length; i++) {
                data[i] ^= mask[i % 4];
            }
            if ((first & 0x0f) > 1) {
                return;
            }
            text.write(data);
            if ((first & 0x80) != 0) {
                received.add(json.readTree(text.toString(StandardCharsets.UTF_8)));
                text.reset();
            }
        }
    }

    // ---------------------------------------------------------------- the player and the model

    void event(Object event) {
        byte[] data = json.writeValueAsBytes(event);
        ByteBuffer frame = ByteBuffer.allocate(data.length + 10).put((byte) 0x81);
        if (data.length < 126) {
            frame.put((byte) data.length);
        } else {
            frame.put((byte) 126).putShort((short) data.length);
        }
        frame.put(data).flip();
        try {
            OutputStream out = joined.getOutputStream();
            out.write(frame.array(), 0, frame.limit());
            out.flush();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** The connection to the conversation breaks. */
    void breakOff() throws IOException {
        joined.close();
    }

    private static Map<String, Object> usage(int audioOut) {
        return Map.of(
                "input_token_details",
                Map.of(
                        "text_tokens",
                        1000,
                        "audio_tokens",
                        20,
                        "cached_tokens_details",
                        Map.of("text_tokens", 500, "audio_tokens", 0)),
                "output_token_details",
                Map.of("text_tokens", 20, "audio_tokens", audioOut));
    }

    /**
     * The text model calls a function. Returns what the assistant says then, or, when the model goes on, what the
     * function answered.
     */
    String calls(String name, Map<String, Object> input) {
        asks(name, input);
        return answer();
    }

    String answer() {
        for (int i = 0; i < 1000; i++) {
            JsonNode e = received.poll();
            if (e != null) {
                assertThat(e.path("type").asString("")).as(e.toString()).isEqualTo("response.create");
                told = e.path("response");
                return sentence(told);
            }
            asked = thoughts.poll();
            if (asked != null) {
                JsonNode messages = asked.request().path("messages");
                return messages.get(messages.size() - 1).path("content").asString("");
            }
            pause();
        }
        throw new AssertionError("nothing came after the function");
    }

    static String sentence(JsonNode told) {
        String all = told.path("instructions").asString("");
        return all.substring(all.indexOf(": \"") + 3, all.length() - 1);
    }

    private static void pause() {
        try {
            Thread.sleep(10);
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    /** What the text model is asked. */
    Thought thought() {
        if (asked == null) {
            try {
                asked = thoughts.poll(10, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                throw new IllegalStateException(e);
            }
            assertThat(asked).as("the model is asked").isNotNull();
        }
        return asked;
    }

    /** Nobody asked the text model anything. */
    void nothingAsked() {
        assertThat(asked).isNull();
        assertThat(thoughts).isEmpty();
    }

    void asks(String name, Map<String, Object> input) {
        reply(Map.of(
                "role",
                "assistant",
                "tool_calls",
                List.of(Map.of(
                        "id",
                        "call_" + System.nanoTime(),
                        "type",
                        "function",
                        "function",
                        Map.of("name", name, "arguments", json.writeValueAsString(input))))));
    }

    /** The text model answers in its own words. */
    void writes(String text) {
        reply(Map.of("role", "assistant", "content", text));
    }

    private void reply(Map<String, Object> message) {
        Thought t = thought();
        asked = null;
        t.reply()
                .complete(json.writeValueAsString(Map.of(
                        "choices",
                        List.of(Map.of("message", message)),
                        "usage",
                        Map.of("prompt_tokens", 3000, "completion_tokens", 30))));
    }

    /** The server stops what is being said. */
    void silenced() {
        next("output_audio_buffer.clear");
    }

    /** Does it, and checks that the assistant then says exactly this. */
    JsonNode told(Runnable first, String sentence) {
        first.run();
        JsonNode now = told();
        assertThat(sentence(now)).isEqualTo(sentence);
        return now;
    }

    /** What the assistant says now. */
    JsonNode told() {
        JsonNode now = told != null ? told : next("response.create").path("response");
        told = null;
        return now;
    }

    /** The model says the fixed sentence to the end, 60 tokens or 3 seconds long. */
    void saysIt(JsonNode told) {
        event(Map.of(
                "type",
                "response.done",
                "response",
                Map.of(
                        "status",
                        "completed",
                        "metadata",
                        Map.of("says", told.path("metadata").path("says").asString("")),
                        "output",
                        List.of(Map.of("type", "message", "id", "item_said")),
                        "usage",
                        usage(60))));
    }

    /** The player says something. */
    void hears(String words) {
        writes(speaks(), words);
    }

    /** The player has spoken; the words are written down later. */
    String speaks() {
        String item = "item_" + System.nanoTime();
        event(Map.of("type", "input_audio_buffer.committed", "item_id", item));
        return item;
    }

    void writes(String item, String words) {
        event(Map.of(
                "type",
                "conversation.item.input_audio_transcription.completed",
                "item_id",
                item,
                "transcript",
                words,
                "usage",
                Map.of("type", "duration", "seconds", 2)));
    }

    private JsonNode next(String type) {
        try {
            JsonNode e = received.poll(10, TimeUnit.SECONDS);
            assertThat(e).as("an event of type " + type).isNotNull();
            assertThat(e.path("type").asString("")).as(e.toString()).isEqualTo(type);
            return e;
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    @Override
    public void close() throws IOException {
        server.close();
    }
}
