package app.courtal.ai;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Whoever is using the assistant, for the limits on what they may spend (COURTAL-303, decision D36). An account and the
 * WhatsApp number linked to it are one person: {@link AiBudget#link} says which belong together, and what either spent
 * counts for both.
 *
 * @param key how the person is written in {@code ai_usage}
 */
public record AiPerson(String key) {

    /** Someone writing from this WhatsApp number. */
    public static AiPerson ofPhone(String phone) {
        return new AiPerson(phoneKey(phone));
    }

    public static AiPerson ofUser(UUID userId) {
        return new AiPerson("user:" + userId);
    }

    /** The same key with or without the plus. */
    private static String phoneKey(String phone) {
        try {
            byte[] digits = phone.replaceAll("\\D", "").getBytes(StandardCharsets.US_ASCII);
            return "phone:"
                    + HexFormat.of()
                            .formatHex(MessageDigest.getInstance("SHA-256").digest(digits));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
