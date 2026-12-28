package app.courtal.auth;

import app.courtal.common.error.ApiException;
import app.courtal.common.mail.Email;
import app.courtal.common.mail.EmailSender;
import app.courtal.user.Language;
import app.courtal.user.SignInProvider;
import app.courtal.user.User;
import app.courtal.user.UserIdentity;
import app.courtal.user.UserRepository;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Forgot password?": a single-use link, valid for one hour, emailed in the account's language. Using it sets the new
 * password, confirms the email and signs out every session.
 */
@Service
public class PasswordResetService {

    static final Duration VALIDITY = Duration.ofHours(1);
    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final PasswordPolicy policy;
    private final RefreshTokenService refreshTokens;
    private final EmailConfirmationService confirmations;
    private final EmailSender emails;
    private final Clock clock;
    private final String webUrl;
    private final String managementUrl;

    PasswordResetService(
            UserRepository users,
            JdbcTemplate jdbc,
            PasswordEncoder passwords,
            PasswordPolicy policy,
            RefreshTokenService refreshTokens,
            EmailConfirmationService confirmations,
            EmailSender emails,
            Clock clock,
            @Value("${courtal.web-url}") String webUrl,
            @Value("${courtal.management-url:}") String managementUrl) {
        this.users = users;
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.policy = policy;
        this.refreshTokens = refreshTokens;
        this.confirmations = confirmations;
        this.emails = emails;
        this.clock = clock;
        this.webUrl = webUrl.replaceAll("/+$", "");
        // Where the calendar has no address of its own, such as in tests, its links open Courtal.
        this.managementUrl = managementUrl.isBlank() ? this.webUrl : managementUrl.replaceAll("/+$", "");
    }

    /**
     * Emails a reset link if the address belongs to an email-and-password account. Says nothing either way, so the
     * caller always answers the same.
     *
     * @param management asked for on the venue calendar: the link opens there, and so does signing in after it
     */
    @Transactional
    public void request(String email, boolean management) {
        String normalized = User.normalizeEmail(email);
        User user = users.findByIdentity(SignInProvider.email, normalized).orElse(null);
        if (user == null) {
            return;
        }
        String token = "pr_" + random();
        Instant now = clock.instant();
        jdbc.update(
                "INSERT INTO password_reset_tokens (id, user_id, token_hash, created_at, expires_at)"
                        + " VALUES (?, ?, ?, ?, ?)",
                UUID.randomUUID(),
                user.getId(),
                RefreshTokenService.hash(token),
                Timestamp.from(now),
                Timestamp.from(now.plus(VALIDITY)));
        String link = page(management ? managementUrl : webUrl, token);
        try {
            emails.send(message(user, link));
        } catch (RuntimeException e) {
            // Never reveal to the caller whether the email exists; the log has the details.
            log.error("Could not send the password reset email to user {}", user.getId(), e);
        }
    }

    /** A single-use link to choose a password, and when it stops working. */
    public record Link(String url, Instant expiresAt) {}

    /**
     * A link to choose a password for a venue admin's account, which the Courtal team set up (COURTAL-234). It opens
     * the calendar's address, works once, for {@code validity}, and is used like a reset link.
     */
    @Transactional
    public Link passwordLink(UUID userId, Duration validity) {
        String token = "pr_" + random();
        Instant now = clock.instant();
        Instant expires = now.plus(validity);
        jdbc.update(
                "INSERT INTO password_reset_tokens (id, user_id, token_hash, created_at, expires_at)"
                        + " VALUES (?, ?, ?, ?, ?)",
                UUID.randomUUID(),
                userId,
                RefreshTokenService.hash(token),
                Timestamp.from(now),
                Timestamp.from(expires));
        return new Link(page(managementUrl, token), expires);
    }

    private static String page(String site, String token) {
        return site + "/reset-password?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
    }

    /** Sets the new password with a link's token. The token works once, within an hour. */
    @Transactional
    public void confirm(String token, String newPassword) {
        Instant now = clock.instant();
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT id, user_id FROM password_reset_tokens"
                        + " WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? FOR UPDATE",
                RefreshTokenService.hash(token),
                Timestamp.from(now));
        if (rows.isEmpty()) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "invalid-token",
                    "Invalid or expired link",
                    "This link has expired or was already used. Ask for a new one.");
        }
        UUID userId = (UUID) rows.getFirst().get("user_id");
        User user = users.findById(userId).orElseThrow();
        policy.check("newPassword", newPassword, user.getEmail());
        UserIdentity identity = user.identity(SignInProvider.email).orElseThrow();
        identity.setPasswordHash(passwords.encode(newPassword));
        // The link came to this address, so the person reads it: the email counts as confirmed (COURTAL-167).
        user.confirmEmail(now);
        // This link and every other open link of the account stop working, one to change the email included.
        cancelLinks(userId);
        confirmations.cancelChange(userId);
        refreshTokens.revokeAll(userId);
    }

    /** Every open reset link of the account stops working. */
    @Transactional
    public void cancelLinks(UUID userId) {
        jdbc.update(
                "UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
                Timestamp.from(clock.instant()),
                userId);
    }

    private static Email message(User user, String link) {
        if (user.getLanguage() == Language.ro) {
            return new Email(
                    user.getEmail(),
                    "Resetează parola Courtal",
                    "Salut, " + user.getFirstName() + ",\n\n"
                            + "Folosește linkul de mai jos ca să alegi o parolă nouă."
                            + " Funcționează o singură dată, timp de o oră.\n\n"
                            + link + "\n\n"
                            + "Dacă nu ai cerut asta, ignoră acest email. Parola ta rămâne aceeași.\n\n"
                            + "Courtal");
        }
        return new Email(
                user.getEmail(),
                "Reset your Courtal password",
                "Hi " + user.getFirstName() + ",\n\n"
                        + "Use the link below to choose a new password. It works once, for one hour.\n\n"
                        + link + "\n\n"
                        + "If you did not ask for this, ignore this email. Your password stays the same.\n\n"
                        + "Courtal");
    }

    private static String random() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
