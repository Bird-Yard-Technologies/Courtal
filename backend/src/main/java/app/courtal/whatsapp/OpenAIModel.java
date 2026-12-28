package app.courtal.whatsapp;

import app.courtal.ai.AiPrices;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * OpenAI's Chat Completions API with function calling (decision D34). The model and its reasoning effort are settings.
 * The instructions come first so OpenAI's automatic prompt caching can reuse them; today's date and the chat's details
 * come in a second system message. Conversations are not stored by OpenAI ({@code store: false}), and nothing here
 * sees a phone number.
 */
class OpenAIModel implements LanguageModel {

    private static final Logger log = LoggerFactory.getLogger(OpenAIModel.class);

    /** Room for a tool call or a short reply; its replies are a few short sentences (COURTAL-304). */
    private static final int MAX_TOKENS = 800;

    /** The same, with room for the model's reasoning when it is turned on. */
    private static final int MAX_TOKENS_REASONING = 4096;

    private final String apiKey;
    private final String model;
    /** Becomes {@code none} for good when OpenAI turns the set value down, so one wrong setting cannot stop the bot. */
    private volatile String reasoningEffort;

    private final String baseUrl;
    private final JsonMapper json;
    private final AiPrices prices;
    private final HttpClient http;

    OpenAIModel(String apiKey, String model, String reasoningEffort, String baseUrl, JsonMapper json, AiPrices prices) {
        this.prices = prices;
        this.apiKey = apiKey;
        this.model = model;
        this.reasoningEffort = reasoningEffort;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.json = json;
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
    }

    @Override
    public boolean on() {
        return true;
    }

    @Override
    public Conversation start(
            String instructions, String context, List<ToolSpec> tools, List<Turn> history, String message) {
        ArrayNode messages = json.createArrayNode();
        messages.addObject().put("role", "system").put("content", instructions);
        messages.addObject().put("role", "system").put("content", context);
        for (Turn turn : history) {
            messages.addObject()
                    .put("role", turn.fromPlayer() ? "user" : "assistant")
                    .put("content", turn.text());
        }
        messages.addObject().put("role", "user").put("content", message);
        ArrayNode toolList = json.createArrayNode();
        for (ToolSpec t : tools) {
            ObjectNode function = toolList.addObject().put("type", "function").putObject("function");
            function.put("name", t.name()).put("description", t.description());
            ObjectNode parameters = function.putObject("parameters").put("type", "object");
            parameters.set("properties", json.valueToTree(t.properties()));
            parameters.set("required", json.valueToTree(t.required()));
        }
        return new OpenAIConversation(messages, toolList);
    }

    private final class OpenAIConversation implements Conversation {

        private final ArrayNode messages;
        private final ArrayNode tools;

        OpenAIConversation(ArrayNode messages, ArrayNode tools) {
            this.messages = messages;
            this.tools = tools;
        }

        @Override
        public Reply next() {
            ObjectNode body = json.createObjectNode();
            body.put("model", model);
            body.put("max_completion_tokens", "none".equals(reasoningEffort) ? MAX_TOKENS : MAX_TOKENS_REASONING);
            body.put("store", false);
            if (!reasoningEffort.isEmpty()) {
                body.put("reasoning_effort", reasoningEffort);
            }
            body.set("messages", messages);
            body.set("tools", tools);
            JsonNode answer = call(body);
            JsonNode message = answer.path("choices").path(0).path("message");
            if (message.isMissingNode()) {
                throw new Unavailable("OpenAI answered without a message");
            }
            // The answer goes back as it came, with its tool calls, before the tool results.
            ObjectNode assistant = messages.addObject().put("role", "assistant");
            if (message.path("content").isString()) {
                assistant.set("content", message.get("content"));
            } else {
                assistant.putNull("content");
            }
            if (message.path("tool_calls").isArray()
                    && !message.path("tool_calls").isEmpty()) {
                assistant.set("tool_calls", message.get("tool_calls"));
            }
            boolean refused = message.path("refusal").isString()
                    && !message.path("refusal").asString().isBlank();
            List<ToolCall> calls = new ArrayList<>();
            for (JsonNode call : message.path("tool_calls")) {
                JsonNode function = call.path("function");
                calls.add(new ToolCall(
                        call.path("id").asString(""),
                        function.path("name").asString(""),
                        arguments(function.path("arguments").asString("{}"))));
            }
            return new Reply(message.path("content").asString("").trim(), calls, refused, cost(answer.path("usage")));
        }

        @Override
        public void answer(List<ToolAnswer> answers) {
            for (ToolAnswer a : answers) {
                messages.addObject()
                        .put("role", "tool")
                        .put("tool_call_id", a.id())
                        .put("content", a.error() ? "Error: " + a.content() : a.content());
            }
        }
    }

    /** What the answer cost, from the tokens OpenAI counted; reasoning is part of the completion's. */
    private long cost(JsonNode usage) {
        return prices.text(
                usage.path("prompt_tokens").asLong(0),
                usage.path("prompt_tokens_details").path("cached_tokens").asLong(0),
                usage.path("completion_tokens").asLong(0));
    }

    private Map<String, Object> arguments(String raw) {
        Map<String, Object> out = new LinkedHashMap<>();
        try {
            JsonNode node = json.readTree(raw);
            node.properties().forEach(e -> out.put(e.getKey(), json.treeToValue(e.getValue(), Object.class)));
        } catch (RuntimeException e) {
            // Arguments that are not JSON: the tool says what is missing.
        }
        return out;
    }

    private JsonNode call(ObjectNode body) {
        try {
            return send(body);
        } catch (EffortRefused e) {
            if (!body.has("reasoning_effort")
                    || "none".equals(body.path("reasoning_effort").asString())) {
                throw e;
            }
            log.warn("OpenAI does not take reasoning_effort {} here; using none from now on", reasoningEffort);
            reasoningEffort = "none";
            body.put("reasoning_effort", "none");
            return send(body);
        }
    }

    /** OpenAI turned down the request's reasoning_effort. */
    private static final class EffortRefused extends Unavailable {

        EffortRefused(String message) {
            super(message);
        }
    }

    private JsonNode send(ObjectNode body) {
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + "/chat/completions"))
                .timeout(Duration.ofSeconds(30))
                .header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(body)))
                .build();
        try {
            HttpResponse<byte[]> response = http.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() / 100 != 2) {
                String reason = "?";
                boolean effort = false;
                try {
                    JsonNode error = json.readTree(response.body()).path("error");
                    effort = "reasoning_effort".equals(error.path("param").asString(""));
                    reason = error.path("type").asString("?") + ", "
                            + error.path("code").asString("-") + ", param "
                            + error.path("param").asString("-");
                } catch (RuntimeException e) {
                    // Not JSON.
                }
                String message = "OpenAI answered " + response.statusCode() + " (" + reason + ")";
                throw effort ? new EffortRefused(message) : new Unavailable(message);
            }
            return json.readTree(response.body());
        } catch (IOException e) {
            throw new Unavailable("OpenAI could not be reached: " + e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new Unavailable("Interrupted");
        }
    }
}
