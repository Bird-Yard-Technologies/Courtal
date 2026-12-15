package app.courtal.auth;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;

/**
 * Signs and checks the short-lived access tokens (JWT, HS256). The subject is the user id. A token of a suspended
 * account no longer passes the check, so its sessions end at once (decision D29, Q2) and not only at the next refresh.
 */
@Service
public class TokenService {

    static final String ISSUER = "courtal";

    private final JwtEncoder encoder;
    private final JwtDecoder decoder;
    private final AuthProperties props;
    private final Clock clock;

    public TokenService(AuthProperties props, Clock clock, SuspendedAccounts suspended) {
        byte[] secret = Base64.getDecoder().decode(props.jwtSecret());
        if (secret.length < 32) {
            throw new IllegalStateException("courtal.auth.jwt-secret must be at least 32 bytes, base64 encoded");
        }
        SecretKey key = new SecretKeySpec(secret, "HmacSHA256");
        this.encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        NimbusJwtDecoder nimbus = NimbusJwtDecoder.withSecretKey(key)
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
        nimbus.setJwtValidator(
                new DelegatingOAuth2TokenValidator<>(JwtValidators.createDefault(), notSuspended(suspended)));
        this.decoder = nimbus;
        this.props = props;
        this.clock = clock;
    }

    public record AccessToken(String value, Instant expiresAt) {}

    public AccessToken issue(UUID userId) {
        Instant now = clock.instant();
        Instant expiresAt = now.plus(props.accessTokenTtl());
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(ISSUER)
                .subject(userId.toString())
                .issuedAt(now)
                .expiresAt(expiresAt)
                .build();
        String value = encoder.encode(JwtEncoderParameters.from(
                        JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        return new AccessToken(value, expiresAt);
    }

    JwtDecoder decoder() {
        return decoder;
    }

    /** Fails the token of an account the team suspended; checked on every request that carries one. */
    static OAuth2TokenValidator<Jwt> notSuspended(SuspendedAccounts suspended) {
        OAuth2TokenValidatorResult refused = OAuth2TokenValidatorResult.failure(
                new OAuth2Error("invalid_token", "This account is suspended.", null));
        return jwt -> {
            UUID userId;
            try {
                userId = UUID.fromString(jwt.getSubject());
            } catch (IllegalArgumentException | NullPointerException e) {
                return refused;
            }
            return suspended.isSuspended(userId) ? refused : OAuth2TokenValidatorResult.success();
        };
    }
}
