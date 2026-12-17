package app.courtal.common.mail;

/** A plain-text email to one person, with one file attached or {@code null}. */
public record Email(String to, String subject, String text, Attachment attachment) {

    public record Attachment(String filename, String mediaType, byte[] content) {}

    public Email(String to, String subject, String text) {
        this(to, subject, text, null);
    }
}
