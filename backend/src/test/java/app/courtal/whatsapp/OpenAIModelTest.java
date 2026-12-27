package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.ai.AiPricesTest;
import app.courtal.ai.FakeBudget;
import app.courtal.whatsapp.LanguageModel.Reply;
import app.courtal.whatsapp.LanguageModel.ToolAnswer;
import app.courtal.whatsapp.LanguageModel.Turn;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The OpenAI client against an OpenAI of our own on localhost (COURTAL-254, decision D34): what it sends, how it reads
 * tool calls and refusals, and a whole booking through the bot.
 */
class OpenAIModelTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    /** Answers each call with the next canned body and keeps the requests. */
    static final class FakeOpenAI implements AutoCloseable {

        final HttpServer server;
        final Deque<String[]> answers = new ArrayDeque<>();
        final List<JsonNode> requests = new ArrayList<>();
        final List<String> authorizations = new ArrayList<>();

        FakeOpenAI() throws IOException {
            server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
            server.createContext("/v1/chat/completions", exchange -> {
                requests.add(JSON.readTree(exchange.getRequestBody().readAllBytes()));
                authorizations.add(exchange.getRequestHeaders().getFirst("Authorization"));
                String[] next = answers.poll();
                int status = next == null ? 500 : Integer.parseInt(next[0]);
                byte[] body = (next == null ? "{}" : next[1]).getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(status, body.length);
                exchange.getResponseBody().write(body);
                exchange.close();
            });
            server.start();
        }

        String url() {
            return "http://localhost:" + server.getAddress().getPort() + "/v1";
        }

        FakeOpenAI toolCall(String name, String arguments) {
            answers.add(
                    new String[] {"200", """
                {"choices":[{"finish_reason":"tool_calls","message":{"role":"assistant","content":null,
                 "tool_calls":[{"id":"call_%s","type":"function","function":{"name":"%s","arguments":%s}}]}}]}
                """.formatted(UUID.randomUUID(), name, JSON.writeValueAsString(arguments))});
            return this;
        }

        FakeOpenAI text(String text) {
            answers.add(new String[] {"200", """
                {"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":%s}}]}
                """.formatted(JSON.writeValueAsString(text))});
            return this;
        }

        @Override
        public void close() {
            server.stop(0);
        }
    }

    private FakeOpenAI openai;

    @AfterEach
    void stop() {
        if (openai != null) {
            openai.close();
        }
    }

    private OpenAIModel model(String effort) throws IOException {
        openai = new FakeOpenAI();
        return new OpenAIModel("test-openai-key", "gpt-6-luna", effort, openai.url(), JSON, AiPricesTest.PRICES);
    }

    @Test
    void itSendsTheInstructionsFirstAndToolResultsAfterTheCalls() throws IOException {
        OpenAIModel model = model("low");
        openai.toolCall("free_times", "{\"venue_id\":\"v\",\"date\":\"2026-12-17\",\"length_minutes\":60}")
                .text("Am liber la 18:00 și 20:00.");

        LanguageModel.Conversation c = model.start(
                "INSTRUCTIONS",
                "CONTEXT",
                AssistantTools.TOOLS,
                List.of(new Turn(true, "Rezervare demo"), new Turn(false, "Ce vrei să joci?")),
                "tenis mâine");
        Reply first = c.next();
        assertThat(first.calls()).hasSize(1);
        assertThat(first.calls().getFirst().name()).isEqualTo("free_times");
        assertThat(first.calls().getFirst().input())
                .containsEntry("date", "2026-12-17")
                .containsEntry("length_minutes", 60);
        c.answer(List.of(new ToolAnswer(first.calls().getFirst().id(), "{\"free\":[\"18:00-19:00\"]}", false)));
        Reply second = c.next();
        assertThat(second.text()).isEqualTo("Am liber la 18:00 și 20:00.");
        assertThat(second.calls()).isEmpty();

        JsonNode request = openai.requests.get(1);
        assertThat(openai.authorizations).containsOnly("Bearer test-openai-key");
        assertThat(request.path("model").asString()).isEqualTo("gpt-6-luna");
        assertThat(request.path("store").asBoolean()).isFalse();
        assertThat(request.path("reasoning_effort").asString()).isEqualTo("low");
        assertThat(request.path("tools")).hasSize(AssistantTools.TOOLS.size());
        assertThat(request.path("tools")
                        .path(0)
                        .path("function")
                        .path("parameters")
                        .path("type")
                        .asString())
                .isEqualTo("object");
        List<String> roles = new ArrayList<>();
        request.path("messages").forEach(m -> roles.add(m.path("role").asString()));
        assertThat(roles).containsExactly("system", "system", "user", "assistant", "user", "assistant", "tool");
        assertThat(request.path("messages").path(0).path("content").asString()).isEqualTo("INSTRUCTIONS");
        JsonNode tool = request.path("messages").path(6);
        assertThat(tool.path("tool_call_id").asString())
                .isEqualTo(first.calls().getFirst().id());
        assertThat(request.path("messages")
                        .path(5)
                        .path("tool_calls")
                        .path(0)
                        .path("id")
                        .asString())
                .isEqualTo(first.calls().getFirst().id());
    }

    @Test
    void noReasoningEffortIsSentWhenItIsEmpty() throws IOException {
        OpenAIModel model = model("");
        openai.text("Salut.");
        model.start("I", "C", AssistantTools.TOOLS, List.of(), "salut").next();
        assertThat(openai.requests.getFirst().has("reasoning_effort")).isFalse();
    }

    @Test
    void aReasoningEffortOpenAITurnsDownFallsBackToNoneForGood() throws IOException {
        OpenAIModel model = model("low");
        openai.answers.add(new String[] {
            "400",
            "{\"error\":{\"message\":\"Function tools with reasoning_effort are not supported\","
                    + "\"type\":\"invalid_request_error\",\"param\":\"reasoning_effort\",\"code\":null}}"
        });
        openai.text("Ce vrei să joci?").text("Salut.");

        assertThat(model.start("I", "C", AssistantTools.TOOLS, List.of(), "salut")
                        .next()
                        .text())
                .isEqualTo("Ce vrei să joci?");
        model.start("I", "C", AssistantTools.TOOLS, List.of(), "salut").next();

        assertThat(openai.requests)
                .extracting(r -> r.path("reasoning_effort").asString())
                .containsExactly("low", "none", "none");
    }

    @Test
    void aRefusalAndAnErrorAreReported() throws IOException {
        OpenAIModel model = model("low");
        openai.answers.add(new String[] {
            "200", "{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":null,\"refusal\":\"No.\"}}]}"
        });
        openai.answers.add(new String[] {
            "404", "{\"error\":{\"type\":\"invalid_request_error\",\"code\":\"model_not_found\",\"param\":null}}"
        });

        assertThat(model.start("I", "C", AssistantTools.TOOLS, List.of(), "x")
                        .next()
                        .refused())
                .isTrue();
        assertThatThrownBy(() -> model.start("I", "C", AssistantTools.TOOLS, List.of(), "x")
                        .next())
                .isInstanceOf(LanguageModel.Unavailable.class)
                .hasMessage("OpenAI answered 404 (invalid_request_error, model_not_found, param -)");
    }

    @Test
    void aWholeBookingThroughTheBot() throws IOException {
        OpenAIModel model = model("low");
        DemoCalendar calendar = new DemoCalendar(BotTest.CLOCK);
        BotTest.RecordingSender sender = new BotTest.RecordingSender();
        BotTest.MemoryChats chats = new BotTest.MemoryChats();
        Bot bot = new Bot(
                chats,
                calendar,
                sender,
                new BotTest.SportNames(),
                BotTest.CLOCK,
                new Assistant(model, calendar, new BotTest.SportNames(), BotTest.CLOCK, JSON, new FakeBudget(), null),
                BotTest.NO_VOICE,
                new FakeBudget(),
                null);
        openai.toolCall(
                "book",
                "{\"venue_id\":\"" + DemoCalendar.VENUE_ID
                        + "\",\"date\":\"2026-12-17\",\"start\":\"19:00\",\"sport\":\"tennis\",\"length_minutes\":60}");

        bot.handle(new IncomingMessage(
                "wamid.1", BotTest.ANDREI_NUMBER, "Andrei", "Rezervare demo tenis mâine la 19", null));

        assertThat(sender.last().body()).startsWith("Gata, ai rezervat: Teren 1, joi 17 decembrie, 19:00-20:00");
        assertThat(openai.requests.getFirst().toString()).doesNotContain("700000001");
        assertThat(calendar.upcoming("+" + BotTest.ANDREI_NUMBER)).hasSize(1);
    }

    @Test
    void itSaysWhatEachAnswerCost() throws IOException {
        OpenAIModel model = model("none");
        openai.answers.add(new String[] {"200", """
                {"choices":[{"message":{"role":"assistant","content":"Bine."}}],
                 "usage":{"prompt_tokens":4000,"completion_tokens":100,"prompt_tokens_details":{"cached_tokens":3000}}}
                """});
        assertThat(model.start("I", "C", List.of(), List.of(), "salut").next().costMicros())
                .isEqualTo(205);
    }
}
