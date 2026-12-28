package app.courtal.management;

import app.courtal.auth.PasswordResetService;
import app.courtal.common.error.ApiException;
import app.courtal.common.mail.Email;
import app.courtal.common.mail.EmailSender;
import app.courtal.user.Language;
import app.courtal.user.SignInProvider;
import app.courtal.user.User;
import app.courtal.user.UserRepository;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Who manages which venue (COURTAL-234, decision D31), and the one check every management call goes through: an
 * admin sees only their own venue. The Courtal team adds admins; a new one gets an email with a link to choose a
 * password, which works once for 7 days. Someone who already has an account keeps it and is only linked.
 */
@Component
public class VenueAdmins {

    static final Duration INVITATION = Duration.ofDays(7);
    private static final Logger log = LoggerFactory.getLogger(VenueAdmins.class);

    /** An admin as the team sees them. {@code invitationExpiresAt} is null once they chose a password. */
    public record Admin(
            UUID id, UUID userId, String firstName, String email, boolean active, Instant invitationExpiresAt) {}

    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final PasswordResetService passwords;
    private final EmailSender emails;
    private final PasswordEncoder encoder;
    private final Clock clock;
    /** The calendar's address, or Courtal's where it has none of its own. */
    private final String calendarUrl;

    VenueAdmins(
            JdbcTemplate jdbc,
            UserRepository users,
            PasswordResetService passwords,
            EmailSender emails,
            PasswordEncoder encoder,
            Clock clock,
            @Value("${courtal.web-url}") String webUrl,
            @Value("${courtal.management-url:}") String managementUrl) {
        this.calendarUrl = (managementUrl.isBlank() ? webUrl : managementUrl).replaceAll("/+$", "");
        this.encoder = encoder;
        this.jdbc = jdbc;
        this.users = users;
        this.passwords = passwords;
        this.emails = emails;
        this.clock = clock;
    }

    /** The venue the signed-in account manages; 403 {@code not-a-venue-admin} for anyone else. */
    public UUID venueOf(UUID me) {
        List<UUID> venues = jdbc.queryForList(
                "SELECT venue_id FROM venue_admins WHERE user_id = ? ORDER BY created_at LIMIT 1", UUID.class, me);
        if (venues.isEmpty()) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "not-a-venue-admin",
                    "Not a venue admin",
                    "This account does not manage a venue.");
        }
        return venues.getFirst();
    }

    public List<Admin> admins(UUID venueId) {
        return jdbc.query(
                """
                SELECT a.id, a.user_id, u.first_name, u.email,
                       (NOT a.created_account
                        OR EXISTS (SELECT 1 FROM password_reset_tokens t WHERE t.user_id = u.id AND t.used_at IS NOT NULL
                                   AND t.used_at >= a.created_at)
                        OR EXISTS (SELECT 1 FROM user_identities i WHERE i.user_id = u.id AND i.last_used_at IS NOT NULL))
                           AS active,
                       (SELECT max(t.expires_at) FROM password_reset_tokens t
                        WHERE t.user_id = u.id AND t.used_at IS NULL) AS expires
                FROM venue_admins a JOIN users u ON u.id = a.user_id
                WHERE a.venue_id = ?
                ORDER BY a.created_at
                """,
                (rs, i) -> {
                    boolean active = rs.getBoolean("active");
                    Timestamp expires = rs.getTimestamp("expires");
                    return new Admin(
                            rs.getObject("id", UUID.class),
                            rs.getObject("user_id", UUID.class),
                            rs.getString("first_name"),
                            rs.getString("email"),
                            active,
                            active || expires == null ? null : expires.toInstant());
                },
                venueId);
    }

    public Optional<Admin> admin(UUID venueId, UUID adminId) {
        return admins(venueId).stream().filter(a -> a.id().equals(adminId)).findFirst();
    }

    /**
     * Links an account to a venue, creating it if the email has none, and emails a new admin the link to choose a
     * password. An account that already exists keeps its password and name. An account manages one venue at most.
     */
    @Transactional
    public Admin add(UUID venueId, String venueName, String firstName, String email, Language language) {
        String normalized = User.normalizeEmail(email);
        Optional<User> existing = users.findByEmail(normalized);
        User user = existing.orElseGet(() -> {
            User created = new User(normalized, firstName.strip(), language == null ? Language.ro : language);
            created.setTypedName(firstName);
            created.setTypedName(firstName);
            // A random password nobody knows, replaced when they choose theirs with the invitation.
            created.addIdentity(SignInProvider.email, normalized)
                    .setPasswordHash(encoder.encode(UUID.randomUUID() + "-" + UUID.randomUUID()));
            return users.saveAndFlush(created);
        });
        // One venue per account: the calendar opens on that venue.
        Integer elsewhere =
                jdbc.queryForObject("SELECT count(*) FROM venue_admins WHERE user_id = ?", Integer.class, user.getId());
        if (elsewhere != null && elsewhere > 0) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "already-venue-admin",
                    "Already a venue admin",
                    "This person already manages a venue.");
        }
        UUID id = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO venue_admins (id, venue_id, user_id, created_account) VALUES (?, ?, ?, ?)",
                id,
                venueId,
                user.getId(),
                existing.isEmpty());
        Admin admin = admins(venueId).stream()
                .filter(a -> a.id().equals(id))
                .findFirst()
                .orElseThrow();
        if (!admin.active()) {
            invite(user, venueName);
            return admin(venueId, id).orElseThrow();
        }
        send(user, linked(user, venueName, calendarUrl));
        return admin;
    }

    /** Sends a new invitation to an admin who has not chosen a password yet; the old links stop working. */
    @Transactional
    public Admin inviteAgain(UUID venueId, String venueName, UUID adminId) {
        Admin admin = admin(venueId, adminId).orElseThrow(VenueAdmins::adminNotFound);
        if (admin.active()) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "already-active",
                    "Already active",
                    "This admin already chose a password. They can use \"Forgot password?\" if needed.");
        }
        jdbc.update(
                "UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
                Timestamp.from(clock.instant()),
                admin.userId());
        invite(users.findById(admin.userId()).orElseThrow(), venueName);
        return admin(venueId, adminId).orElseThrow();
    }

    /** Takes an admin off the venue. Their Courtal account stays. */
    public void remove(UUID venueId, UUID adminId) {
        if (jdbc.update("DELETE FROM venue_admins WHERE venue_id = ? AND id = ?", venueId, adminId) == 0) {
            throw adminNotFound();
        }
    }

    private void invite(User user, String venueName) {
        PasswordResetService.Link link = passwords.passwordLink(user.getId(), INVITATION);
        send(user, message(user, venueName, link.url(), calendarUrl));
    }

    private void send(User user, Email email) {
        try {
            emails.send(email);
        } catch (RuntimeException e) {
            // The team can send it again; the log has the details, never the link.
            log.error("Could not send the venue admin invitation to user {}", user.getId(), e);
        }
    }

    /**
     * For an account that was there already: it keeps its password, so there is nothing to choose (COURTAL-379). The
     * calendar has no Google button, so somebody who only uses that needs a password first.
     */
    static Email linked(User user, String venueName, String calendar) {
        boolean noPassword = user.identity(SignInProvider.email).isEmpty();
        if (user.getLanguage() == Language.en) {
            return new Email(
                    user.getEmail(),
                    "Your " + venueName + " calendar on Courtal",
                    "Hi " + user.getFirstName() + ",\n\n"
                            + "You can now manage " + venueName + "'s bookings on Courtal. Sign in at " + calendar
                            + " with this email and your Courtal password.\n\n"
                            + (noPassword
                                    ? "You sign in to Courtal with Google, so set a password first, in Courtal's"
                                            + " settings.\n\n"
                                    : "")
                            + "Courtal");
        }
        return new Email(
                user.getEmail(),
                "Calendarul " + venueName + " pe Courtal",
                "Salut, " + user.getFirstName() + ",\n\n"
                        + "Poți administra acum rezervările " + venueName + " pe Courtal. Intră pe " + calendar
                        + " cu acest email și parola ta de Courtal.\n\n"
                        + (noPassword
                                ? "Intri în Courtal cu Google, așa că setează întâi o parolă, din setările"
                                        + " Courtal.\n\n"
                                : "")
                        + "Courtal");
    }

    static Email message(User user, String venueName, String link, String calendar) {
        if (user.getLanguage() == Language.en) {
            return new Email(
                    user.getEmail(),
                    "Your " + venueName + " calendar on Courtal",
                    "Hi " + user.getFirstName() + ",\n\n"
                            + "You can now manage " + venueName + "'s bookings on Courtal. Choose a password with the"
                            + " link below. It works once, for 7 days.\n\n"
                            + link + "\n\n"
                            + "Then sign in at " + calendar + " with this email.\n\n"
                            + "Courtal");
        }
        return new Email(
                user.getEmail(),
                "Calendarul " + venueName + " pe Courtal",
                "Salut, " + user.getFirstName() + ",\n\n"
                        + "Poți administra acum rezervările " + venueName + " pe Courtal. Alege o parolă cu linkul de"
                        + " mai jos. Funcționează o singură dată, timp de 7 zile.\n\n"
                        + link + "\n\n"
                        + "Apoi intră pe " + calendar + " cu acest email.\n\n"
                        + "Courtal");
    }

    static ApiException adminNotFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND, "admin-not-found", "Admin not found", "This person does not manage this venue.");
    }
}
