package app.courtal.whatsapp;

import java.util.Optional;

/** Turns a player's voice message into words (COURTAL-255, decision D34). {@link OpenAIVoiceNotes} is the real one. */
interface VoiceNotes {

    /** Whether voice messages can be heard (the OpenAI key is set). */
    boolean on();

    /** The words, or nothing if it could not be heard, and what hearing it cost in millionths of a US dollar. */
    record Heard(Optional<String> words, long costMicros) {

        static final Heard NOTHING = new Heard(Optional.empty(), 0);
    }

    /** Hears the voice message with this Meta media id. */
    Heard hear(String audioId);
}
