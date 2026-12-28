package app.courtal.whatsapp;

import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;
import tools.jackson.databind.JsonNode;

/** The provider of spoken conversations (COURTAL-305): the browser's sound goes to it, its events come here. */
interface VoiceLine {

    /** What the voice is told at the start, and the words and names the player may say. It gets no tools: it only reads out. */
    record Setup(String instructions, List<String> names) {}

    /** Whether there is a key for it. */
    boolean on();

    /**
     * Answers the browser's offer, and listens to the conversation before the browser can say anything.
     *
     * @param person who talks, for the provider's abuse checks; it gets a hash of it
     * @param events every event of the conversation, one at a time and in order
     * @param lost called once when the connection to the conversation ends, whoever ended it
     * @throws Unavailable when the conversation cannot start
     */
    Call start(UUID person, String offer, Setup setup, Consumer<JsonNode> events, Runnable lost);

    /** Ends a conversation this server no longer listens to, such as after a restart. Never throws. */
    void hangUp(String callId);

    /** A conversation that goes on. */
    interface Call {

        String id();

        /** The answer to the browser's offer. */
        String answer();

        /** Sends an event; one that cannot be sent is dropped, since then the connection is lost. */
        void send(JsonNode event);

        /** Ends it for the browser too. Never throws. */
        void hangUp();
    }

    final class Unavailable extends RuntimeException {

        Unavailable(String message) {
            super(message);
        }
    }
}
