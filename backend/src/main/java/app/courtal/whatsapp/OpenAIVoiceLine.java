package app.courtal.whatsapp;

import app.courtal.whatsapp.LanguageModel.ToolSpec;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.WebSocket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * OpenAI's Realtime API: the server makes the call with its own key and joins it over a second connection, so the key and
 * everything the assistant does stay here (https://developers.openai.com/api/docs/guides/realtime-server-controls).
 * Nothing that is said is logged.
 */
@Component
class OpenAIVoiceLine implements VoiceLine {

    private static final Logger log = LoggerFactory.getLogger(OpenAIVoiceLine.class);
    private static final Pattern CALL_ID = Pattern.compile("[A-Za-z0-9_-]{4,200}");

    /** Room for a function call or a few spoken sentences: about 25 seconds. */
    private static final int MAX_TOKENS = 700;

    private final String apiKey;
    private final String baseUrl;
    private final String model;
    private final String voice;
    private final String transcribeModel;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();

    OpenAIVoiceLine(
            @Value("${courtal.whatsapp.assistant.api-key:}") String apiKey,
            @Value("${courtal.whatsapp.assistant.base-url:https://api.openai.com/v1}") String baseUrl,
            @Value("${courtal.voice.model:gpt-realtime-2.1-mini}") String model,
            @Value("${courtal.voice.voice:marin}") String voice,
            @Value("${courtal.voice.transcribe-model:gpt-transcribe}") String transcribeModel,
            JsonMapper json) {
        this.apiKey = apiKey.trim();
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.model = model;
        this.voice = voice;
        this.transcribeModel = transcribeModel;
        this.json = json;
    }

    @Override
    public boolean on() {
        return !apiKey.isEmpty();
    }

    @Override
    public Call start(UUID person, String offer, Setup setup, Consumer<JsonNode> events, Runnable lost) {
        HttpResponse<String> made = make(person, offer, setup);
        String location = made.headers().firstValue("Location").orElse("");
        String id = location.substring(location.lastIndexOf('/') + 1);
        if (!CALL_ID.matcher(id).matches()) {
            throw new Unavailable("OpenAI gave no call id");
        }
        Listener listener = new Listener(events, lost);
        try {
            WebSocket socket = http.newWebSocketBuilder()
                    .connectTimeout(Duration.ofSeconds(5))
                    .header("Authorization", "Bearer " + apiKey)
                    .buildAsync(URI.create(baseUrl.replaceFirst("^http", "ws") + "/realtime?call_id=" + id), listener)
                    .orTimeout(8, TimeUnit.SECONDS)
                    .join();
            return new OpenAICall(id, made.body(), socket);
        } catch (CompletionException e) {
            hangUp(id);
            throw new Unavailable(
                    "The call could not be joined: " + e.getCause().getClass().getSimpleName());
        }
    }

    private HttpResponse<String> make(UUID person, String offer, Setup setup) {
        String boundary = "courtal-" + UUID.randomUUID();
        String body = part(boundary, "sdp", "application/sdp", offer)
                + part(boundary, "session", "application/json", json.writeValueAsString(session(setup)))
                + "--" + boundary + "--\r\n";
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + "/realtime/calls"))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .header("OpenAI-Safety-Identifier", hash(person))
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() / 100 != 2) {
                throw new Unavailable(
                        "OpenAI answered " + response.statusCode() + " (" + reason(response.body()) + ")");
            }
            return response;
        } catch (IOException e) {
            throw new Unavailable("OpenAI could not be reached: " + e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new Unavailable("Interrupted");
        }
    }

    private static String part(String boundary, String name, String type, String value) {
        return "--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + name + "\"\r\nContent-Type: " + type
                + "\r\n\r\n" + value + "\r\n";
    }

    /** The error's type and code: enough to tell a wrong key or model from an outage. */
    private String reason(String body) {
        try {
            JsonNode error = json.readTree(body).path("error");
            return error.path("type").asString("?") + ", " + error.path("code").asString("-") + ", param "
                    + error.path("param").asString("-");
        } catch (RuntimeException e) {
            return "?";
        }
    }

    private ObjectNode session(Setup setup) {
        ObjectNode s = json.createObjectNode();
        s.put("type", "realtime").put("model", model).put("instructions", setup.instructions());
        s.put("max_output_tokens", MAX_TOKENS).put("tool_choice", "auto");
        s.putArray("output_modalities").add("audio");
        ObjectNode audio = s.putObject("audio");
        ObjectNode input = audio.putObject("input");
        input.putObject("noise_reduction").put("type", "near_field");
        // For the words on the player's screen, and to hear a plain "no" (VoiceConversation).
        ObjectNode transcription = input.putObject("transcription").put("model", transcribeModel);
        // The newer ones take a list instead of one language; without either, a model finds out for itself. The
        // language of
        // the player's screen is no hint: many who speak Romanian have it in English.
        if (transcribeModel.startsWith("gpt-transcribe") || transcribeModel.startsWith("gpt-live-transcribe")) {
            transcription.putArray("languages").add("ro").add("en");
            if (!setup.names().isEmpty()) {
                ArrayNode names = transcription.putArray("keywords");
                setup.names().forEach(names::add);
            }
        }
        input.putObject("turn_detection")
                // Waits when a sentence is not finished ("mâine seară la ora..."), which a pause alone would cut off.
                .put("type", "semantic_vad")
                .put("create_response", true)
                .put("interrupt_response", true);
        audio.putObject("output").put("voice", voice);
        ArrayNode tools = s.putArray("tools");
        for (ToolSpec t : setup.tools()) {
            ObjectNode function = tools.addObject()
                    .put("type", "function")
                    .put("name", t.name())
                    .put("description", t.description());
            ObjectNode parameters = function.putObject("parameters").put("type", "object");
            parameters.set("properties", json.valueToTree(t.properties()));
            parameters.set("required", json.valueToTree(t.required()));
        }
        return s;
    }

    @Override
    public void hangUp(String callId) {
        try {
            HttpResponse<Void> answer = http.send(
                    HttpRequest.newBuilder(URI.create(baseUrl + "/realtime/calls/" + callId + "/hangup"))
                            .timeout(Duration.ofSeconds(5))
                            .header("Authorization", "Bearer " + apiKey)
                            .POST(HttpRequest.BodyPublishers.noBody())
                            .build(),
                    HttpResponse.BodyHandlers.discarding());
            // 404: it is already over.
            if (answer.statusCode() / 100 != 2 && answer.statusCode() != 404) {
                log.warn("OpenAI answered {} to ending a voice conversation", answer.statusCode());
            }
        } catch (IOException e) {
            log.warn(
                    "A voice conversation could not be ended at OpenAI: {}",
                    e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static String hash(UUID person) {
        try {
            return HexFormat.of()
                    .formatHex(MessageDigest.getInstance("SHA-256")
                            .digest(("courtal:" + person).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private final class OpenAICall implements Call {

        private final String id;
        private final String answer;
        private final WebSocket socket;

        OpenAICall(String id, String answer, WebSocket socket) {
            this.id = id;
            this.answer = answer;
            this.socket = socket;
        }

        @Override
        public String id() {
            return id;
        }

        @Override
        public String answer() {
            return answer;
        }

        @Override
        public synchronized void send(JsonNode event) {
            try {
                socket.sendText(json.writeValueAsString(event), true)
                        .orTimeout(5, TimeUnit.SECONDS)
                        .join();
            } catch (CompletionException e) {
                log.info("An event for a voice conversation could not be sent");
            }
        }

        @Override
        public void hangUp() {
            OpenAIVoiceLine.this.hangUp(id);
            socket.abort();
        }
    }

    private final class Listener implements WebSocket.Listener {

        private final Consumer<JsonNode> events;
        private final Runnable lost;
        private final StringBuilder text = new StringBuilder();
        private final AtomicBoolean over = new AtomicBoolean();

        Listener(Consumer<JsonNode> events, Runnable lost) {
            this.events = events;
            this.lost = lost;
        }

        @Override
        public CompletionStage<?> onText(WebSocket socket, CharSequence data, boolean last) {
            text.append(data);
            if (last) {
                String event = text.toString();
                text.setLength(0);
                try {
                    events.accept(json.readTree(event));
                } catch (RuntimeException e) {
                    log.warn(
                            "An event of a voice conversation could not be read: {}",
                            e.getClass().getSimpleName());
                }
            }
            socket.request(1);
            return null;
        }

        @Override
        public CompletionStage<?> onClose(WebSocket socket, int status, String reason) {
            end();
            return null;
        }

        @Override
        public void onError(WebSocket socket, Throwable error) {
            end();
        }

        private void end() {
            if (over.compareAndSet(false, true)) {
                lost.run();
            }
        }
    }
}
