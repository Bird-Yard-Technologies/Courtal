package app.courtal.game;

/**
 * Notes for players (COURTAL-213): the organiser's own words, kept as typed. No contact details appear anywhere in
 * Courtal (AGENTS.md section 4), so a text with a phone number, an email address or a link is refused (decision D29,
 * Q8); see {@link app.courtal.common.text.ContactDetails}.
 */
final class Notes {

    private Notes() {}

    /**
     * The notes to store: trimmed, with line breaks kept and other control characters dropped; {@code null} when there
     * are none.
     */
    static String clean(String raw) {
        if (raw == null) {
            return null;
        }
        StringBuilder text = new StringBuilder(raw.length());
        raw.replace("\r\n", "\n").replace('\r', '\n').codePoints().forEach(cp -> {
            if (cp == '\n' || !Character.isISOControl(cp)) {
                text.appendCodePoint(cp);
            }
        });
        String cleaned = text.toString().strip();
        return cleaned.isEmpty() ? null : cleaned;
    }
}
