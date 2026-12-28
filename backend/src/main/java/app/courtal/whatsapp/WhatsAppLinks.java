package app.courtal.whatsapp;

import app.courtal.ai.AiBudget;
import app.courtal.management.LinkedPhones;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Which WhatsApp number belongs to which account (COURTAL-273). The player asks for a code in the app and sends it from
 * their own WhatsApp; Meta signs who sent it, so the number is theirs. The bot then asks before it links anything, and
 * names the account: a code can come from someone else, who would get this number's bookings.
 *
 * <p>The number is never in an answer of the API or in a log.
 */
@Component
public class WhatsAppLinks implements LinkedPhones {

    static final Duration CODE_LASTS = Duration.ofMinutes(15);
    static final int CODE_LENGTH = 8;

    /** Without letters and digits that are read as one another. */
    private static final String ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

    /** Links change one at a time: two accounts can ask for the same number at once. */
    private static final long LOCK = 273_273L;

    /** A code to send, and until when. */
    record Code(String code, Instant expiresAt) {}

    /**
     * The account a code belongs to.
     *
     * @param firstName the account's first name, or {@code null}
     * @param elsewhere whether this number is linked to another account now
     */
    record Account(UUID userId, String firstName, boolean elsewhere) {}

    private final JdbcTemplate jdbc;
    private final AiBudget budget;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    WhatsAppLinks(JdbcTemplate jdbc, AiBudget budget, Clock clock) {
        this.jdbc = jdbc;
        this.budget = budget;
        this.clock = clock;
    }

    /** A new code for the account; the one before it stops working. */
    Code newCode(UUID userId) {
        StringBuilder code = new StringBuilder();
        for (int i = 0; i < CODE_LENGTH; i++) {
            code.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        }
        Instant expires = clock.instant().plus(CODE_LASTS);
        jdbc.update("""
                INSERT INTO whatsapp_link_codes (user_id, code_hash, expires_at) VALUES (?, ?, ?)
                ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at
                """, userId, hash(code.toString()), Timestamp.from(expires));
        return new Code(code.toString(), expires);
    }

    /** The account a code would link this number to, if the code still works. */
    Optional<Account> accountFor(String code, String phone) {
        return accountForHash(hash(code), phone);
    }

    private Optional<Account> accountForHash(String hash, String phone) {
        return jdbc
                .query(
                        """
                        SELECT u.id, u.first_name,
                               EXISTS (SELECT 1 FROM whatsapp_links l WHERE l.phone = ? AND l.user_id <> u.id) AS elsewhere
                        FROM whatsapp_link_codes c JOIN users u ON u.id = c.user_id
                        WHERE c.code_hash = ? AND c.expires_at > ?
                        """,
                        (rs, i) -> new Account(
                                rs.getObject("id", UUID.class), rs.getString("first_name"), rs.getBoolean("elsewhere")),
                        phone,
                        hash,
                        Timestamp.from(clock.instant()))
                .stream()
                .findFirst();
    }

    /**
     * Links the number to the code's account and uses the code up. Another number this account had, or another account
     * this number had, is unlinked. Returns the account, or nothing if the code no longer works.
     */
    @Transactional
    public Optional<Account> link(String code, String phone) {
        return linkHash(hash(code), phone);
    }

    /** {@link #link} by the code's {@link #hash}, which is what a chat keeps while it waits for the answer. */
    @Transactional
    public Optional<Account> linkHash(String hash, String phone) {
        jdbc.queryForList("SELECT pg_advisory_xact_lock(?)", LOCK);
        Optional<Account> account = accountForHash(hash, phone);
        if (account.isEmpty()) {
            return account;
        }
        UUID userId = account.get().userId();
        // Deleting it is what makes the code work once, also for two taps at the same moment.
        if (jdbc.update("DELETE FROM whatsapp_link_codes WHERE code_hash = ?", hash) == 0) {
            return Optional.empty();
        }
        unlinkWhere("user_id = ? OR phone = ?", userId, phone);
        jdbc.update(
                "INSERT INTO whatsapp_links (user_id, phone, linked_at) VALUES (?, ?, ?)",
                userId,
                phone,
                Timestamp.from(clock.instant()));
        budget.link(userId, phone);
        return account;
    }

    /** Takes the number off the account, and the code it may have asked for. */
    @Transactional
    public void unlinkAccount(UUID userId) {
        jdbc.queryForList("SELECT pg_advisory_xact_lock(?)", LOCK);
        jdbc.update("DELETE FROM whatsapp_link_codes WHERE user_id = ?", userId);
        unlinkWhere("user_id = ?", userId);
    }

    /** Takes the number off whichever account has it. Returns whether one did. */
    @Transactional
    public boolean unlinkPhone(String phone) {
        jdbc.queryForList("SELECT pg_advisory_xact_lock(?)", LOCK);
        return unlinkWhere("phone = ?", phone);
    }

    private boolean unlinkWhere(String condition, Object... arguments) {
        record Pair(UUID userId, String phone) {}
        List<Pair> gone = jdbc.query(
                "DELETE FROM whatsapp_links WHERE " + condition + " RETURNING user_id, phone",
                (rs, i) -> new Pair(rs.getObject("user_id", UUID.class), rs.getString("phone")),
                arguments);
        gone.forEach(p -> {
            budget.unlink(p.userId(), p.phone());
            // Turned off for an account that got them in Courtal instead. Without one, or with the next one, that
            // no longer holds (COURTAL-389).
            jdbc.update("DELETE FROM whatsapp_reminders_off WHERE phone = ?", p.phone());
        });
        return !gone.isEmpty();
    }

    /** When the account's number was linked. */
    Optional<Instant> linkedAt(UUID userId) {
        return jdbc
                .queryForList("SELECT linked_at FROM whatsapp_links WHERE user_id = ?", Timestamp.class, userId)
                .stream()
                .findFirst()
                .map(Timestamp::toInstant);
    }

    /** The account's linked number, digits only; never for an answer of the API. */
    public Optional<String> phoneOf(UUID userId) {
        return jdbc.queryForList("SELECT phone FROM whatsapp_links WHERE user_id = ?", String.class, userId).stream()
                .findFirst();
    }

    @Override
    public Optional<String> numberOf(UUID userId) {
        return phoneOf(userId).map(digits -> "+" + digits);
    }

    /** The account this number is linked to. */
    public Optional<UUID> accountOf(String phone) {
        return jdbc.queryForList("SELECT user_id FROM whatsapp_links WHERE phone = ?", UUID.class, phone).stream()
                .findFirst();
    }

    @Scheduled(cron = "${courtal.whatsapp.forget-codes-cron:0 25 4 * * *}", zone = "Europe/Bucharest")
    void forgetOldCodes() {
        jdbc.update("DELETE FROM whatsapp_link_codes WHERE expires_at < ?", Timestamp.from(clock.instant()));
        // An account that was deleted took its link along; what it spent counts with the number until the month ends.
        jdbc.update("""
                UPDATE ai_links SET ended = current_date
                WHERE ended IS NULL AND NOT EXISTS (
                  SELECT 1 FROM whatsapp_links w WHERE 'user:' || w.user_id = ai_links.account)
                """);
    }

    static String hash(String code) {
        try {
            return HexFormat.of()
                    .formatHex(MessageDigest.getInstance("SHA-256")
                            .digest(code.toUpperCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
