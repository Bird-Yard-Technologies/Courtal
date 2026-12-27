package app.courtal.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Long-lived refresh tokens: random, shown to the client once, stored only as a SHA-256 hash. Each use rotates the
 * token; using an old one again revokes its whole family, because only a thief would have it.
 */
@Service
public class RefreshTokenService {

    private static final Logger log = LoggerFactory.getLogger(RefreshTokenService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final RefreshTokenRepository tokens;
    private final AuthProperties props;
    private final Clock clock;
    private final SuspendedAccounts suspended;
    private final SessionVersions versions;

    RefreshTokenService(
            RefreshTokenRepository tokens,
            AuthProperties props,
            Clock clock,
            SuspendedAccounts suspended,
            SessionVersions versions) {
        this.versions = versions;
        this.tokens = tokens;
        this.props = props;
        this.clock = clock;
        this.suspended = suspended;
    }

    public record Issued(String value, UUID userId, Instant expiresAt) {}

    /** A new sign-in: a new family. */
    @Transactional
    public Issued issueNew(UUID userId) {
        return issue(userId, UUID.randomUUID());
    }

    /**
     * Exchanges a refresh token for a new one. Empty if the token is unknown, expired, used or revoked; a used or
     * revoked token also revokes its family. Any token of a suspended account, even one the suspension revoked, is a
     * 403 {@code account-suspended}, so the app can say why the session ended.
     */
    @Transactional
    public Optional<Issued> rotate(String value) {
        Instant now = clock.instant();
        Optional<RefreshToken> found = tokens.findForUpdate(hash(value));
        if (found.isEmpty()) {
            return Optional.empty();
        }
        RefreshToken token = found.get();
        suspended.check(token.getUserId());
        if (token.wasUsedOrRevoked()) {
            int revoked = tokens.revokeFamily(token.getFamilyId(), now);
            log.warn("Refresh token reused for user {}: revoked {} tokens of its family", token.getUserId(), revoked);
            return Optional.empty();
        }
        if (!token.isUsable(now)) {
            return Optional.empty();
        }
        token.markUsed(now);
        return Optional.of(issue(token.getUserId(), token.getFamilyId()));
    }

    /** Sign-out: revokes the family of this token. Unknown tokens are ignored. */
    @Transactional
    public void revoke(String value) {
        tokens.findForUpdate(hash(value)).ifPresent(t -> tokens.revokeFamily(t.getFamilyId(), clock.instant()));
    }

    /** Password changed, account suspended or deleted: every session of the user ends, access tokens included. */
    @Transactional(propagation = Propagation.REQUIRED)
    public void revokeAll(UUID userId) {
        tokens.revokeAllForUser(userId, clock.instant());
        versions.endAll(userId);
    }

    private Issued issue(UUID userId, UUID familyId) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String value = "rt_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant now = clock.instant();
        Instant expiresAt = now.plus(props.refreshTokenTtl());
        tokens.save(new RefreshToken(userId, familyId, hash(value), now, expiresAt));
        return new Issued(value, userId, expiresAt);
    }

    static String hash(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
