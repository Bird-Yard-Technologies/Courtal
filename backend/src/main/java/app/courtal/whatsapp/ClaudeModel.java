package app.courtal.whatsapp;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.core.JsonValue;
import com.anthropic.models.messages.CacheControlEphemeral;
import com.anthropic.models.messages.ContentBlock;
import com.anthropic.models.messages.ContentBlockParam;
import com.anthropic.models.messages.Message;
import com.anthropic.models.messages.MessageCreateParams;
import com.anthropic.models.messages.OutputConfig;
import com.anthropic.models.messages.StopReason;
import com.anthropic.models.messages.TextBlockParam;
import com.anthropic.models.messages.Tool;
import com.anthropic.models.messages.ToolResultBlockParam;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Claude through Anthropic's Messages API (decision D34): Claude Haiku 5.5 by default, at low effort, which suits short
 * chats with a few tool calls. The instructions and tools are cached; today's date and the chat's details come after
 * them. Nothing here sees a phone number.
 */
class ClaudeModel implements LanguageModel {

    /** Room for the model's thinking plus a short reply; its replies are one or two sentences. */
    private static final long MAX_TOKENS = 4096;

    private final AnthropicClient client;
    private final String model;

    ClaudeModel(String apiKey, String model) {
        this.client = AnthropicOkHttpClient.builder()
                .apiKey(apiKey)
                .timeout(Duration.ofSeconds(30))
                .maxRetries(1)
                .build();
        this.model = model;
    }

    @Override
    public boolean on() {
        return true;
    }

    @Override
    public Conversation start(
            String instructions, String context, List<ToolSpec> tools, List<Turn> history, String message) {
        MessageCreateParams.Builder b = MessageCreateParams.builder()
                .model(model)
                .maxTokens(MAX_TOKENS)
                .outputConfig(
                        OutputConfig.builder().effort(OutputConfig.Effort.LOW).build())
                .systemOfTextBlockParams(List.of(
                        TextBlockParam.builder()
                                .text(instructions)
                                .cacheControl(CacheControlEphemeral.builder().build())
                                .build(),
                        TextBlockParam.builder().text(context).build()));
        for (ToolSpec t : tools) {
            b.addTool(Tool.builder()
                    .name(t.name())
                    .description(t.description())
                    .inputSchema(Tool.InputSchema.builder()
                            .properties(JsonValue.from(t.properties()))
                            .required(t.required())
                            .build())
                    .build());
        }
        // The API wants the turns to alternate and to start with the player; neighbours of the same side are joined.
        List<Turn> turns = new ArrayList<>(history);
        turns.add(new Turn(true, message));
        List<Turn> joined = new ArrayList<>();
        for (Turn turn : turns) {
            if (joined.isEmpty() && !turn.fromPlayer()) {
                continue;
            }
            if (!joined.isEmpty() && joined.getLast().fromPlayer() == turn.fromPlayer()) {
                Turn last = joined.removeLast();
                joined.add(new Turn(last.fromPlayer(), last.text() + "\n" + turn.text()));
            } else {
                joined.add(turn);
            }
        }
        for (Turn turn : joined) {
            String text = turn.text().isBlank() ? "..." : turn.text();
            if (turn.fromPlayer()) {
                b.addUserMessage(text);
            } else {
                b.addAssistantMessage(text);
            }
        }
        return new ClaudeConversation(b.build());
    }

    private final class ClaudeConversation implements Conversation {

        private MessageCreateParams params;

        ClaudeConversation(MessageCreateParams params) {
            this.params = params;
        }

        @Override
        public Reply next() {
            Message response = client.messages().create(params);
            // The whole answer goes back with the tool results, thinking blocks included and unchanged.
            params = params.toBuilder().addMessage(response).build();
            boolean refused =
                    response.stopReason().map(StopReason.REFUSAL::equals).orElse(false);
            StringBuilder text = new StringBuilder();
            List<ToolCall> calls = new ArrayList<>();
            for (ContentBlock block : response.content()) {
                block.text().ifPresent(t -> text.append(t.text()));
                block.toolUse().ifPresent(use -> {
                    Map<String, Object> input = new LinkedHashMap<>();
                    Map<?, ?> raw = use._input().convert(Map.class);
                    if (raw != null) {
                        raw.forEach((k, v) -> input.put(String.valueOf(k), v));
                    }
                    calls.add(new ToolCall(use.id(), use.name(), input));
                });
            }
            return new Reply(text.toString().trim(), calls, refused);
        }

        @Override
        public void answer(List<ToolAnswer> answers) {
            List<ContentBlockParam> results = answers.stream()
                    .map(a -> ContentBlockParam.ofToolResult(ToolResultBlockParam.builder()
                            .toolUseId(a.id())
                            .content(a.content())
                            .isError(a.error())
                            .build()))
                    .toList();
            params = params.toBuilder()
                    .addUserMessageOfContentBlockParams(results)
                    .build();
        }
    }
}
