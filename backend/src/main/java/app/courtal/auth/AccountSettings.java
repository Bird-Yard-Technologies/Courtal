package app.courtal.auth;

import app.courtal.common.error.ProblemHandler;
import app.courtal.user.SignInProvider;
import app.courtal.user.User;
import app.courtal.user.UserIdentity;
import app.courtal.user.UserRepository;
import java.time.Clock;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Changing how I sign in while signed in (COURTAL-200): my email, and my password or a first one. */
@Service
public class AccountSettings {

    /** Links to a new address allowed within the sign-in limit window, as for sending the sign-up link again. */
    private static final int EMAIL_LINKS = 3;

    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final PasswordPolicy policy;
    private final EmailConfirmationService confirmations;
    private final PasswordResetService resets;
    private final RefreshTokenService refreshTokens;
    private final RateLimiter limiter;
    private final AuthProperties props;
    private final Clock clock;

    AccountSettings(
            UserRepository users,
            PasswordEncoder passwords,
            PasswordPolicy policy,
            EmailConfirmationService confirmations,
            PasswordResetService resets,
            RefreshTokenService refreshTokens,
            RateLimiter limiter,
            AuthProperties props,
            Clock clock) {
        this.users = users;
        this.passwords = passwords;
        this.policy = policy;
        this.confirmations = confirmations;
        this.resets = resets;
        this.refreshTokens = refreshTokens;
        this.limiter = limiter;
        this.props = props;
        this.clock = clock;
    }

    /** Sends a link to the new address and a notice to the old one; the email changes when the link is opened. */
    public void changeEmail(UUID userId, String email) {
        // Counted before anything is checked, so nobody can try many addresses to find out which have an account.
        limiter.hit("change-email:user:" + userId, EMAIL_LINKS, props.limitWindow());
        confirmations.sendChange(userId, email);
    }

    /**
     * Changes the password, which needs the current one, or sets the first one of an account that only signs in with
     * Google. Every session ends, open reset links and links to a new email stop working: someone who got into the
     * account is out. The caller opens a new session for the person.
     */
    @Transactional
    public User setPassword(UUID userId, String currentPassword, String newPassword) {
        limiter.hit("change-password:user:" + userId, props.signInLimit(), props.limitWindow());
        User user = users.findWithDetailsById(userId).orElseThrow();
        UserIdentity identity = user.identity(SignInProvider.email).orElse(null);
        if (identity != null) {
            if (currentPassword == null || currentPassword.isEmpty()) {
                throw ProblemHandler.fieldProblem("currentPassword", "Enter your current password.");
            }
            if (!passwords.matches(currentPassword, identity.getPasswordHash())) {
                throw ProblemHandler.fieldProblem("currentPassword", "This is not your current password.");
            }
        }
        policy.check("newPassword", newPassword, user.getEmail());
        if (identity == null) {
            identity = user.addIdentity(SignInProvider.email, user.getEmail());
        }
        identity.setPasswordHash(passwords.encode(newPassword));
        identity.setLastUsedAt(clock.instant());
        resets.cancelLinks(userId);
        confirmations.cancelChange(userId);
        refreshTokens.revokeAll(userId);
        return user;
    }
}
