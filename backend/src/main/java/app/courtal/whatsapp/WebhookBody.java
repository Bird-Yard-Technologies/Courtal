package app.courtal.whatsapp;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import tools.jackson.databind.JsonNode;

/**
 * Reads the messages out of Meta's webhook body ({@code entry[].changes[].value}). Delivery statuses and message types
 * the bot does not handle (images, voice, stickers) come back as typed text-less messages so the bot can answer them.
 */
final class WebhookBody {

    private WebhookBody() {}

    /** The bot's own messages that Meta took and then could not deliver, by their ids (COURTAL-281). */
    static List<String> notDelivered(JsonNode body) {
        List<String> ids = new ArrayList<>();
        for (JsonNode entry : body.path("entry")) {
            for (JsonNode change : entry.path("changes")) {
                for (JsonNode status : change.path("value").path("statuses")) {
                    String id = status.path("id").asString("");
                    if (!id.isEmpty() && "failed".equals(status.path("status").asString(""))) {
                        ids.add(id);
                    }
                }
            }
        }
        return ids;
    }

    static List<IncomingMessage> messages(JsonNode body) {
        List<IncomingMessage> out = new ArrayList<>();
        for (JsonNode entry : body.path("entry")) {
            for (JsonNode change : entry.path("changes")) {
                if (!"messages".equals(change.path("field").asString(""))) {
                    continue;
                }
                JsonNode value = change.path("value");
                Map<String, String> names = new HashMap<>();
                for (JsonNode contact : value.path("contacts")) {
                    String name = contact.path("profile").path("name").asString("");
                    if (!name.isBlank()) {
                        names.put(contact.path("wa_id").asString(""), name.trim());
                    }
                }
                for (JsonNode m : value.path("messages")) {
                    String id = m.path("id").asString("");
                    String from = m.path("from").asString("").replaceAll("\\D", "");
                    if (id.isEmpty() || from.isEmpty()) {
                        continue;
                    }
                    String text = "";
                    String choice = null;
                    String audioId = null;
                    switch (m.path("type").asString("")) {
                        case "text" -> text = m.path("text").path("body").asString("");
                        case "interactive" -> {
                            JsonNode i = m.path("interactive");
                            JsonNode reply = i.has("button_reply") ? i.path("button_reply") : i.path("list_reply");
                            choice = reply.path("id").asString(null);
                            text = reply.path("title").asString("");
                        }
                        case "button" -> {
                            choice = m.path("button").path("payload").asString(null);
                            text = m.path("button").path("text").asString("");
                        }
                        case "audio" -> audioId = m.path("audio").path("id").asString(null);
                        default -> {
                            // Images, voice notes, stickers, locations: the bot answers with what it can do.
                        }
                    }
                    out.add(new IncomingMessage(id, from, names.get(from), text.trim(), choice, audioId));
                }
            }
        }
        return out;
    }
}
