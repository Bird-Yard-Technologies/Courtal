package app.courtal.auth;

import app.courtal.common.error.ApiException;
import app.courtal.common.mail.Email;
import app.courtal.common.mail.EmailSender;
import app.courtal.user.Language;
import app.courtal.user.User;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Confirming the email address (COURTAL-167): a single-use link, valid for one hour, emailed in the account's language
 * after sign-up and on request. Links sent earlier keep working until they expire. Works like the password reset link
 * ({@link PasswordResetService}): only a hash of the token is stored.
 */
@Service
public class EmailConfirmationService {

    static final Duration VALIDITY = Duration.ofHours(1);
    private static final Logger log = LoggerFactory.getLogger(EmailConfirmationService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final JdbcTemplate jdbc;
    private final EmailSender emails;
    private final Clock clock;
    private final String webUrl;

    EmailConfirmationService(
            UserRepository users,
            JdbcTemplate jdbc,
            EmailSender emails,
            Clock clock,
            @Value("${courtal.web-url}") String webUrl) {
        this.users = users;
        this.jdbc = jdbc;
        this.emails = emails;
        this.clock = clock;
        this.webUrl = webUrl.replaceAll("/+$", "");
    }

    /**
     * Emails a new link to the user's address, unless it is already confirmed. A failure to send is logged, never
     * thrown, so sign-up still succeeds; the person can ask for the link again.
     */
    @Transactional
    public void send(UUID userId) {
        User user = users.findById(userId).orElse(null);
        if (user == null || user.isEmailConfirmed()) {
            return;
        }
        String token = "ec_" + random();
        Instant now = clock.instant();
        jdbc.update(
                "INSERT INTO email_confirmation_tokens (id, user_id, email, token_hash, created_at, expires_at)"
                        + " VALUES (?, ?, ?, ?, ?, ?)",
                UUID.randomUUID(),
                user.getId(),
                user.getEmail(),
                RefreshTokenService.hash(token),
                Timestamp.from(now),
                Timestamp.from(now.plus(VALIDITY)));
        String link = webUrl + "/confirm-email?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
        try {
            emails.send(message(user, link));
        } catch (RuntimeException e) {
            log.error("Could not send the email confirmation to user {}", user.getId(), e);
        }
    }

    /**
     * Confirms the email with a link's token: 409 for a link already used, 410 for one that expired, is unknown or was
     * sent to an address the account no longer has. Another unused link of the same account still works afterwards
     * and changes nothing.
     */
    @Transactional
    public void confirm(String token) {
        Instant now = clock.instant();
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT t.id, t.user_id, t.used_at IS NOT NULL AS used, t.expires_at > ? AS live,"
                        + " t.email = u.email AS same_email"
                        + " FROM email_confirmation_tokens t JOIN users u ON u.id = t.user_id"
                        + " WHERE t.token_hash = ? FOR UPDATE OF t",
                Timestamp.from(now),
                RefreshTokenService.hash(token));
        if (rows.isEmpty()) {
            throw expired();
        }
        Map<String, Object> row = rows.getFirst();
        if (Boolean.TRUE.equals(row.get("used"))) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "confirmation-link-used",
                    "Link already used",
                    "This link was already used. Sign in to see whether your email is confirmed.");
        }
        if (!Boolean.TRUE.equals(row.get("live")) || !Boolean.TRUE.equals(row.get("same_email"))) {
            throw expired();
        }
        jdbc.update(
                "UPDATE email_confirmation_tokens SET used_at = ? WHERE id = ?", Timestamp.from(now), row.get("id"));
        User user = users.findById((UUID) row.get("user_id")).orElseThrow();
        user.confirmEmail(now);
    }

    private static ApiException expired() {
        return new ApiException(
                HttpStatus.GONE,
                "confirmation-link-expired",
                "Link expired",
                "This link has expired. Sign in and send yourself a new one.");
    }

    static Email message(User user, String link) {
        if (user.getLanguage() == Language.ro) {
            return new Email(
                    user.getEmail(),
                    "Confirmă adresa de email pentru Courtal",
                    "Salut, " + user.getFirstName() + ",\n\n"
                            + "Folosește linkul de mai jos ca să confirmi adresa de email."
                            + " Funcționează o singură dată, timp de o oră.\n\n"
                            + link + "\n\n"
                            + "Până atunci, Courtal nu îți trimite notificări pe email.\n\n"
                            + "Dacă nu ți-ai făcut cont Courtal, ignoră acest email.\n\n"
                            + "Courtal");
        }
        return new Email(
                user.getEmail(),
                "Confirm your email for Courtal",
                "Hi " + user.getFirstName() + ",\n\n"
                        + "Use the link below to confirm your email. It works once, for one hour.\n\n"
                        + link + "\n\n"
                        + "Until you do, Courtal sends you no notification emails.\n\n"
                        + "If you did not create a Courtal account, ignore this email.\n\n"
                        + "Courtal");
    }

    private static String random() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
