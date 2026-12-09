package app.courtal.auth;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Sign-in settings ({@code courtal.auth.*}).
 *
 * @param jwtSecret base64 of at least 32 random bytes; signs the access tokens. From the environment in production.
 * @param accessTokenTtl how long an access token is valid (about 15 minutes)
 * @param refreshTokenTtl how long a refresh token is valid when unused
 * @param cookieSecure whether session cookies are only sent over HTTPS; false only for local http
 * @param cookieDomain the session cookies' Domain; empty (the default) ties them to the exact host that set them
 * @param signInLimit attempts allowed per IP address and per email within {@code limitWindow}
 * @param signUpLimit sign-ups allowed per IP address within {@code limitWindow}
 * @param inviteLimit invite page reads and joins allowed per IP address, and joins per invite code, within
 *     {@code limitWindow}
 * @param googleClientIds the OAuth client ids whose Google ID tokens we accept (website, later Android and iOS)
 * @param googleJwksUri where Google publishes its signing keys
 */
@ConfigurationProperties("courtal.auth")
public record AuthProperties(
        String jwtSecret,
        Duration accessTokenTtl,
        Duration refreshTokenTtl,
        boolean cookieSecure,
        String cookieDomain,
        int signInLimit,
        int signUpLimit,
        Duration limitWindow,
        int inviteLimit,
        List<String> googleClientIds,
        String googleJwksUri) {}
