package app.courtal.whatsapp;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Sends the bot's messages through Meta's WhatsApp Cloud API ({@code POST /{phone-number-id}/messages}). Inside the 24
 * hours after the player's last message, plain text, reply buttons and lists need no approved template.
 *
 * <p>Phone numbers never go into the log; a failure logs Meta's status and error code only.
 */
@Component
class WhatsAppSender {

    private static final Logger log = LoggerFactory.getLogger(WhatsAppSender.class);

    /** Meta's limits: 4,096 characters of text, 3 buttons of 20, 10 list rows of 24 with descriptions of 72. */
    static final int MAX_TEXT = 4096;

    static final int MAX_BUTTONS = 3;
    static final int MAX_BUTTON_TITLE = 20;
    static final int MAX_ROWS = 10;
    static final int MAX_ROW_TITLE = 24;
    static final int MAX_ROW_DESCRIPTION = 72;

    /** A reply button or a list row: what the player sees, and the id that comes back when they pick it. */
    record Choice(String id, String title, String description) {

        Choice(String id, String title) {
            this(id, title, null);
        }
    }

    private final WhatsAppSettings settings;
    private final JsonMapper json;
    private final HttpClient http;

    WhatsAppSender(WhatsAppSettings settings, JsonMapper json) {
        this.settings = settings;
        this.json = json;
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
    }

    boolean text(String to, String body) {
        ObjectNode m = message(to, "text");
        m.putObject("text").put("preview_url", false).put("body", cut(body, MAX_TEXT));
        return send(m);
    }

    /** Up to 3 reply buttons under a text. */
    boolean buttons(String to, String body, List<Choice> choices) {
        return sendButtons(to, body, choices) != null;
    }

    /** The same; Meta's id for the message, or {@code null} when it did not go out. */
    String sendButtons(String to, String body, List<Choice> choices) {
        return post(buttonsMessage(to, body, choices));
    }

    /** A list of up to 10 rows that opens from a button under a text. */
    boolean list(String to, String body, String button, List<Choice> rows) {
        return send(listMessage(to, body, button, rows));
    }

    /**
     * A template Meta approved, which may go out at any time.
     *
     * @param language "ro" or "en"
     * @param values what fills {{1}}, {{2}} and so on
     * @param payloads what comes back from its quick reply buttons, in their order
     * @return Meta's id for the message, or {@code null} when it did not go out
     */
    String template(String to, String name, String language, List<String> values, List<String> payloads) {
        ObjectNode m = message(to, "template");
        ObjectNode t = m.putObject("template").put("name", name);
        t.putObject("language").put("code", language);
        ArrayNode components = t.putArray("components");
        ArrayNode body = components.addObject().put("type", "body").putArray("parameters");
        // Meta refuses line breaks and long runs of spaces in a value.
        values.forEach(v -> body.addObject()
                .put("type", "text")
                .put("text", v.replaceAll("\\s+", " ").trim()));
        for (int i = 0; i < payloads.size(); i++) {
            components
                    .addObject()
                    .put("type", "button")
                    .put("sub_type", "quick_reply")
                    .put("index", String.valueOf(i))
                    .putArray("parameters")
                    .addObject()
                    .put("type", "payload")
                    .put("payload", payloads.get(i));
        }
        return post(m);
    }

    ObjectNode buttonsMessage(String to, String body, List<Choice> choices) {
        ObjectNode m = message(to, "interactive");
        ObjectNode i = m.putObject("interactive").put("type", "button");
        i.putObject("body").put("text", cut(body, 1024));
        ArrayNode buttons = i.putObject("action").putArray("buttons");
        choices.stream()
                .limit(MAX_BUTTONS)
                .forEach(c -> buttons.addObject()
                        .put("type", "reply")
                        .putObject("reply")
                        .put("id", c.id())
                        .put("title", cut(c.title(), MAX_BUTTON_TITLE)));
        return m;
    }

    ObjectNode listMessage(String to, String body, String button, List<Choice> rows) {
        ObjectNode m = message(to, "interactive");
        ObjectNode i = m.putObject("interactive").put("type", "list");
        i.putObject("body").put("text", cut(body, 4096));
        ObjectNode action = i.putObject("action").put("button", cut(button, MAX_BUTTON_TITLE));
        ArrayNode list = action.putArray("sections").addObject().putArray("rows");
        rows.stream().limit(MAX_ROWS).forEach(r -> {
            ObjectNode row = list.addObject().put("id", r.id()).put("title", cut(r.title(), MAX_ROW_TITLE));
            if (r.description() != null && !r.description().isBlank()) {
                row.put("description", cut(r.description(), MAX_ROW_DESCRIPTION));
            }
        });
        return m;
    }

    private ObjectNode message(String to, String type) {
        ObjectNode m = json.createObjectNode();
        m.put("messaging_product", "whatsapp")
                .put("recipient_type", "individual")
                .put("to", to)
                .put("type", type);
        return m;
    }

    private boolean send(ObjectNode message) {
        return post(message) != null;
    }

    private String post(ObjectNode message) {
        if (!settings.on()) {
            return null;
        }
        HttpRequest request = HttpRequest.newBuilder(
                        URI.create(settings.graphUrl() + "/" + settings.phoneNumberId() + "/messages"))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + settings.accessToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(message)))
                .build();
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() / 100 == 2) {
                return id(response.body());
            }
            log.warn(
                    "WhatsApp message not sent: HTTP {}, Meta error {}",
                    response.statusCode(),
                    errorCode(response.body()));
            return null;
        } catch (IOException e) {
            log.warn("WhatsApp message not sent: {}", e.getClass().getSimpleName());
            return null;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    /** Never {@code null}: the message went out, with or without an id to read. */
    private String id(String body) {
        try {
            return json.readTree(body).path("messages").path(0).path("id").asString("");
        } catch (RuntimeException e) {
            return "";
        }
    }

    private String errorCode(String body) {
        try {
            JsonNode error = json.readTree(body).path("error");
            return error.path("code").asString("?") + "/"
                    + error.path("error_subcode").asString("-");
        } catch (RuntimeException e) {
            return "?";
        }
    }

    /** Shortens to Meta's limit, at a whole character. */
    static String cut(String s, int max) {
        if (s == null) {
            return "";
        }
        if (s.codePointCount(0, s.length()) <= max) {
            return s;
        }
        return s.substring(0, s.offsetByCodePoints(0, max - 1)) + "…";
    }
}
