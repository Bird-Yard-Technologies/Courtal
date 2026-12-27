package app.courtal.ai;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

/**
 * Whoever is using the assistant, for the limits on what they may spend (COURTAL-303, decision D36). An account and the
 * WhatsApp number linked to it are one person: what either spent counts, so linking does not give twice the amount.
 *
 * @param keys how the person is written in {@code ai_usage}; new use goes under the first
 */
public record AiPerson(List<String> keys) {

    /** A WhatsApp number that is not linked to an account. */
    public static AiPerson ofPhone(String phone) {
        return new AiPerson(List.of(phoneKey(phone)));
    }

    public static AiPerson ofUser(UUID userId) {
        return new AiPerson(List.of("user:" + userId));
    }

    /** An account with the WhatsApp number linked to it. */
    public static AiPerson ofUser(UUID userId, String phone) {
        return new AiPerson(List.of("user:" + userId, phoneKey(phone)));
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
