package app.courtal.whatsapp;

import java.util.List;
import java.util.Map;

/**
 * A language model the bot talks to (decision D34), kept apart from any SDK so the conversation can be tested with a
 * scripted model. {@link OpenAIModel} is the real one.
 */
interface LanguageModel {

    /** A tool the model may call: its name, what it does, and the JSON schema of its input's properties. */
    record ToolSpec(String name, String description, Map<String, Object> properties, List<String> required) {}

    /** One earlier message of the chat: the player's, or the bot's. */
    record Turn(boolean fromPlayer, String text) {}

    record ToolCall(String id, String name, Map<String, Object> input) {}

    record ToolAnswer(String id, String content, boolean error) {}

    /**
     * What the model said: its text, the tools it wants to call, whether it declined to answer, and what the call cost
     * in millionths of a US dollar (COURTAL-303).
     */
    record Reply(String text, List<ToolCall> calls, boolean refused, long costMicros) {}

    /** One message of the player, worked through with as many tool calls as the model needs. */
    interface Conversation {

        Reply next();

        void answer(List<ToolAnswer> answers);
    }

    /**
     * The model could not answer. The message says why in the provider's terms (an HTTP status, an error type and code)
     * and never holds what the player wrote, so it is safe to log.
     */
    class Unavailable extends RuntimeException {

        protected Unavailable(String message) {
            super(message, null, false, false);
        }
    }

    /** Whether the model can be used (its key is set). */
    boolean on();

    /**
     * Starts the work on a new message.
     *
     * @param instructions the same for every chat, so they can be cached
     * @param context what changes: today's date, the chat's venue and language
     */
    Conversation start(String instructions, String context, List<ToolSpec> tools, List<Turn> history, String message);
}
