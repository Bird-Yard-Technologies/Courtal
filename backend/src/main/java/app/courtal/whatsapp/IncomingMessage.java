package app.courtal.whatsapp;

/**
 * One message a player sent to Courtal's WhatsApp number, as the bot needs it.
 *
 * @param id Meta's message id ({@code wamid...}), used to skip repeats
 * @param from the player's WhatsApp number, digits only with the country code ({@code 40700000001})
 * @param profileName the name on the player's WhatsApp profile, or {@code null}
 * @param text what the player typed, or the title of the button or list row they picked; never {@code null}
 * @param choice the id of the button or list row they picked, or {@code null} for typed text
 * @param audioId Meta's media id of a voice message, or {@code null}; the bot turns it into {@code text}
 */
record IncomingMessage(String id, String from, String profileName, String text, String choice, String audioId) {

    IncomingMessage(String id, String from, String profileName, String text, String choice) {
        this(id, from, profileName, text, choice, null);
    }

    /** The same message, with the words of its voice note as its text. */
    IncomingMessage heard(String words) {
        return new IncomingMessage(id, from, profileName, words, null, null);
    }

    /** Romanian for Romanian numbers, English otherwise (decision D4, as it applies to WhatsApp). */
    String language() {
        return from.startsWith("40") ? "ro" : "en";
    }
}
