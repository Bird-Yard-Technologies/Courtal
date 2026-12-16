package app.courtal.whatsapp;

import java.util.Optional;

/** Turns a player's voice message into words (COURTAL-255, decision D34). {@link OpenAIVoiceNotes} is the real one. */
interface VoiceNotes {

    /** Whether voice messages can be heard (the OpenAI key is set). */
    boolean on();

    /** The words of the voice message with this Meta media id, or nothing if it could not be heard. */
    Optional<String> words(String audioId);
}
