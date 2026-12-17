package app.courtal.auth;

import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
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
import org.springframework.dao.DataIntegrityViolationException;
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
        deliver(user, message(user, link(user.getId(), user.getEmail(), false)));
    }

    /**
     * Changing the email (COURTAL-200): a link to the new address, which makes it the account's email when opened, and
     * a notice to the old one. 400 when it is the account's email already, 409 {@code email-taken} when another
     * account uses it. Only the newest of these links works.
     */
    @Transactional
    public void sendChange(UUID userId, String newEmail) {
        User user = users.findById(userId).orElseThrow();
        String address = User.normalizeEmail(newEmail);
        if (address.equals(user.getEmail())) {
            throw ProblemHandler.fieldProblem("email", "This is already your email.");
        }
        if (users.findByNormalizedEmail(address).isPresent()) {
            throw taken();
        }
        cancelChange(userId);
        deliver(user, changeMessage(user, address, link(userId, address, true)));
        deliver(user, noticeMessage(user));
    }

    /** The open link to change the account's email stops working, and counts as expired. */
    @Transactional
    public void cancelChange(UUID userId) {
        jdbc.update(
                "DELETE FROM email_confirmation_tokens WHERE user_id = ? AND changes_email AND used_at IS NULL",
                userId);
    }

    /** Stores a new token for the address, only as a hash, and returns the link with it. */
    private String link(UUID userId, String address, boolean changesEmail) {
        String token = "ec_" + random();
        Instant now = clock.instant();
        jdbc.update(
                "INSERT INTO email_confirmation_tokens"
                        + " (id, user_id, email, token_hash, changes_email, created_at, expires_at)"
                        + " VALUES (?, ?, ?, ?, ?, ?, ?)",
                UUID.randomUUID(),
                userId,
                address,
                RefreshTokenService.hash(token),
                changesEmail,
                Timestamp.from(now),
                Timestamp.from(now.plus(VALIDITY)));
        return webUrl + "/confirm-email?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
    }

    private void deliver(User user, Email email) {
        try {
            emails.send(email);
        } catch (RuntimeException e) {
            log.error("Could not send an email about the address of user {}", user.getId(), e);
        }
    }

    /**
     * Confirms the email with a link's token: 409 for a link already used, 410 for one that expired, is unknown or was
     * sent to an address the account no longer has. Another unused link of the same account still works afterwards
     * and changes nothing. A link from changing the email makes its address the account's email; 409
     * {@code email-taken} when another account took the address meanwhile.
     */
    @Transactional
    public void confirm(String token) {
        Instant now = clock.instant();
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT t.id, t.user_id, t.used_at IS NOT NULL AS used, t.expires_at > ? AS live,"
                        + " t.changes_email, t.email AS address, t.email = u.email AS same_email"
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
        boolean change = Boolean.TRUE.equals(row.get("changes_email"));
        if (!Boolean.TRUE.equals(row.get("live")) || !(change || Boolean.TRUE.equals(row.get("same_email")))) {
            throw expired();
        }
        jdbc.update(
                "UPDATE email_confirmation_tokens SET used_at = ? WHERE id = ?", Timestamp.from(now), row.get("id"));
        User user = users.findById((UUID) row.get("user_id")).orElseThrow();
        if (change) {
            change(user, (String) row.get("address"), now);
        } else {
            user.confirmEmail(now);
        }
    }

    private void change(User user, String address, Instant now) {
        if (users.findByNormalizedEmail(address).isPresent()) {
            throw taken();
        }
        user.changeEmail(address, now);
        try {
            users.flush();
        } catch (DataIntegrityViolationException e) {
            throw taken(); // another account took the address at this very moment
        }
        // A reset link went to the old address, whose reader may no longer be the person.
        jdbc.update(
                "UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
                Timestamp.from(now),
                user.getId());
    }

    private static ApiException taken() {
        return new ApiException(
                HttpStatus.CONFLICT,
                "email-taken",
                "Email already used",
                "This email is already used. Choose another one.");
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

    static Email changeMessage(User user, String address, String link) {
        if (user.getLanguage() == Language.ro) {
            return new Email(
                    address,
                    "Confirmă noua adresă de email pentru Courtal",
                    "Salut, " + user.getFirstName() + ",\n\n"
                            + "Folosește linkul de mai jos ca să treci contul tău Courtal pe această adresă de email."
                            + " Funcționează o singură dată, timp de o oră.\n\n"
                            + link + "\n\n"
                            + "Până atunci, contul tău păstrează adresa veche.\n\n"
                            + "Dacă nu ai cerut asta, ignoră acest email.\n\n"
                            + "Courtal");
        }
        return new Email(
                address,
                "Confirm your new email for Courtal",
                "Hi " + user.getFirstName() + ",\n\n"
                        + "Use the link below to move your Courtal account to this email. It works once, for one"
                        + " hour.\n\n"
                        + link + "\n\n"
                        + "Until you do, your account keeps the old one.\n\n"
                        + "If you did not ask for this, ignore this email.\n\n"
                        + "Courtal");
    }

    /** To the old address. It does not say the new one: if someone else asked, it would be theirs. */
    static Email noticeMessage(User user) {
        if (user.getLanguage() == Language.ro) {
            return new Email(
                    user.getEmail(),
                    "Adresa de email a contului tău Courtal se schimbă",
                    "Salut, " + user.getFirstName() + ",\n\n"
                            + "Cineva conectat la contul tău Courtal a cerut schimbarea adresei de email."
                            + " Contul păstrează această adresă până când cea nouă este confirmată.\n\n"
                            + "Dacă ai cerut tu asta, nu trebuie să faci nimic aici.\n\n"
                            + "Dacă nu ai cerut asta, schimbă-ți parola acum. Schimbarea adresei se oprește și toate"
                            + " celelalte dispozitive sunt deconectate.\n\n"
                            + "Courtal");
        }
        return new Email(
                user.getEmail(),
                "The email of your Courtal account is changing",
                "Hi " + user.getFirstName() + ",\n\n"
                        + "Someone signed in to your Courtal account asked to change its email. The account keeps this"
                        + " address until the new one is confirmed.\n\n"
                        + "If this was you, there is nothing to do here.\n\n"
                        + "If this was not you, change your password now. That stops the change and signs out every"
                        + " other device.\n\n"
                        + "Courtal");
    }

    private static String random() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
