package app.courtal.auth;

import app.courtal.common.error.ApiException;
import app.courtal.common.text.ContactDetails;
import app.courtal.user.Language;
import app.courtal.user.SignInProvider;
import app.courtal.user.User;
import app.courtal.user.UserIdentity;
import app.courtal.user.UserRepository;
import java.time.Clock;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Email and password accounts. */
@Service
public class AuthService {

    /** Compared against when the email is unknown, so a wrong email takes as long as a wrong password. */
    private final String dummyHash;

    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final PasswordPolicy policy;
    private final Clock clock;
    private final SuspendedAccounts suspended;

    AuthService(
            UserRepository users,
            PasswordEncoder passwords,
            PasswordPolicy policy,
            Clock clock,
            SuspendedAccounts suspended) {
        this.users = users;
        this.passwords = passwords;
        this.policy = policy;
        this.clock = clock;
        this.suspended = suspended;
        this.dummyHash = passwords.encode("not-a-real-password-" + UUID.randomUUID());
    }

    /**
     * Creates an email account. The first name is the one they gave, which the website always asks for (COURTAL-393), or
     * the first word of the email before "@" (decision D3). It can be changed later.
     */
    @Transactional
    public User signUp(String email, String password, String firstName, Language language) {
        String normalized = User.normalizeEmail(email);
        policy.check("password", password, normalized);
        if (users.findByNormalizedEmail(normalized).isPresent()) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "email-taken",
                    "Email already used",
                    "An account with this email already exists. Sign in instead.");
        }
        String given = firstName == null ? "" : firstName.trim();
        ContactDetails.refuseInName("firstName", given);
        User user = new User(normalized, given.isEmpty() ? nameFrom(normalized, language) : given, language);
        if (!given.isEmpty()) {
            user.setTypedName(given);
        }
        UserIdentity identity = user.addIdentity(SignInProvider.email, normalized);
        identity.setPasswordHash(passwords.encode(password));
        identity.setLastUsedAt(clock.instant());
        // The id is set in Java, so save() merges and returns the managed copy; that copy has createdAt filled.
        return users.saveAndFlush(user);
    }

    /**
     * The user if the email and password match an email account; otherwise 401, the same for an unknown email. A
     * suspended account with the right password gets 403 {@code account-suspended}.
     */
    @Transactional
    public User signIn(String email, String password) {
        String normalized = User.normalizeEmail(email);
        UserIdentity identity = users.findByIdentity(SignInProvider.email, normalized)
                .flatMap(u -> u.identity(SignInProvider.email))
                .orElse(null);
        String hash = identity == null ? dummyHash : identity.getPasswordHash();
        boolean matches = passwords.matches(password, hash);
        if (identity == null || !matches) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "invalid-credentials",
                    "Wrong email or password",
                    "Check your email and password and try again.");
        }
        suspended.check(identity.getUser().getId());
        identity.setLastUsedAt(clock.instant());
        if (passwords.upgradeEncoding(hash)) {
            identity.setPasswordHash(passwords.encode(password));
        }
        User user = identity.getUser();
        user.getSports().size(); // load inside the transaction, for the response
        return user;
    }

    private static final Pattern WORD = Pattern.compile("\\p{L}+");

    /**
     * The first name of an email account that gave none: the first word of the email's part before the "@" (decision D3).
     * What follows is often a last name or a phone number, which other players never see (COURTAL-343).
     */
    static String nameFrom(String email, Language language) {
        Matcher word = WORD.matcher(email.substring(0, email.indexOf('@')));
        if (!word.find()) {
            return nobody(language);
        }
        String name = word.group().toLowerCase(Locale.ROOT);
        return name.substring(0, 1).toUpperCase(Locale.ROOT) + name.substring(1);
    }

    private static String nobody(Language language) {
        return language == Language.ro ? "Jucător" : "Player";
    }

    /** The result of signing in with an outside provider. */
    public record ProviderSignIn(User user, boolean created) {}

    /**
     * Google: the account already linked to this Google user; else the account with the same verified email, which
     * gets Google linked if that email is confirmed (decision D29, Q1); else a new account named after the Google
     * profile, whose email is confirmed from the start. A verified Google email that is the account's own also
     * confirms it. A suspended account gets 403 {@code account-suspended}, and nothing is linked to it.
     */
    @Transactional
    public ProviderSignIn signInWithGoogle(GoogleSignIn.GoogleIdentity google, Language language) {
        User linked =
                users.findByIdentity(SignInProvider.google, google.subject()).orElse(null);
        if (linked != null) {
            suspended.check(linked.getId());
            linked.identity(SignInProvider.google).ifPresent(i -> {
                i.setLastUsedAt(clock.instant());
                i.setProviderEmail(google.email());
            });
            if (google.emailVerified()
                    && google.email() != null
                    && User.normalizeEmail(google.email()).equals(linked.getEmail())) {
                linked.confirmEmail(clock.instant());
            }
            linked.getSports().size();
            return new ProviderSignIn(linked, false);
        }
        if (google.email() == null || google.email().isBlank()) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "invalid-token",
                    "Invalid or expired token",
                    "Your Google account has no email address.");
        }
        String email = User.normalizeEmail(google.email());
        User existing = users.findByNormalizedEmail(email).orElse(null);
        if (existing != null) {
            suspended.check(existing.getId());
            if (!google.emailVerified()) {
                throw new ApiException(
                        HttpStatus.CONFLICT,
                        "email-taken",
                        "Email already used",
                        "An account with this email already exists. Sign in with your password.");
            }
            if (!existing.isEmailConfirmed()) {
                // Whoever signed up with this address may not own it: linking would leave them a way in (D29, Q1).
                throw new ApiException(
                        HttpStatus.CONFLICT,
                        "email-not-confirmed",
                        "Confirm your email first",
                        "An account with this email exists, but the email is not confirmed yet. Open the link we sent"
                                + " you, or reset your password, then sign in with Google again.");
            }
            UserIdentity identity = existing.addIdentity(SignInProvider.google, google.subject());
            identity.setProviderEmail(google.email());
            identity.setLastUsedAt(clock.instant());
            existing.getSports().size();
            return new ProviderSignIn(existing, false);
        }
        String given = google.givenName() == null ? "" : google.givenName().trim();
        String firstName = given.isEmpty() || ContactDetails.in(given) ? nobody(language) : given;
        User user = new User(email, firstName, language);
        if (google.familyName() != null && !google.familyName().isBlank()) {
            user.setLastName(google.familyName().trim());
        } else {
            // Without a last name, the first may hold both.
            user.setTypedName(firstName);
        }
        if (google.emailVerified()) {
            user.confirmEmail(clock.instant());
        }
        UserIdentity identity = user.addIdentity(SignInProvider.google, google.subject());
        identity.setProviderEmail(google.email());
        identity.setLastUsedAt(clock.instant());
        return new ProviderSignIn(users.saveAndFlush(user), true);
    }

    @Transactional(readOnly = true)
    public User load(UUID userId) {
        User user = users.findWithDetailsById(userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.UNAUTHORIZED, "invalid-token", "Invalid or expired token", "Sign in again."));
        user.getIdentities().size(); // load both collections inside the transaction
        return user;
    }
}
