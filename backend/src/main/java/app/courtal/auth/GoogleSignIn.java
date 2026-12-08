package app.courtal.auth;

import app.courtal.common.error.ApiException;
import java.util.List;
import java.util.Set;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;

/**
 * Verifies Google ID tokens: signature (Google's keys), expiry, issuer and audience (our client ids). See
 * https://developers.google.com/identity/gsi/web/guides/verify-google-id-token.
 */
@Component
public class GoogleSignIn {

    static final Set<String> ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    /** What we use from a verified Google token. */
    public record GoogleIdentity(
            String subject, String email, boolean emailVerified, String givenName, String familyName) {}

    private final GoogleTokenDecoder decoder;
    private final AuthProperties props;

    GoogleSignIn(GoogleTokenDecoder decoder, AuthProperties props) {
        this.decoder = decoder;
        this.props = props;
    }

    public GoogleIdentity verify(String idToken) {
        List<String> clientIds = props.googleClientIds();
        if (clientIds == null || clientIds.isEmpty()) {
            throw ApiException.notImplemented("Sign in with Google");
        }
        Jwt jwt;
        try {
            jwt = decoder.decode(idToken);
        } catch (JwtException e) {
            throw invalid();
        }
        if (!ISSUERS.contains(String.valueOf(jwt.getClaimAsString("iss")))
                || jwt.getAudience() == null
                || jwt.getAudience().stream().noneMatch(clientIds::contains)
                || jwt.getSubject() == null) {
            throw invalid();
        }
        return new GoogleIdentity(
                jwt.getSubject(),
                jwt.getClaimAsString("email"),
                Boolean.TRUE.equals(jwt.getClaimAsBoolean("email_verified")),
                jwt.getClaimAsString("given_name"),
                jwt.getClaimAsString("family_name"));
    }

    private static ApiException invalid() {
        return new ApiException(
                HttpStatus.UNAUTHORIZED,
                "invalid-token",
                "Invalid or expired token",
                "Google sign-in did not work. Try again.");
    }

    @Configuration(proxyBeanMethods = false)
    static class GoogleDecoderConfig {

        /** Google's public keys, fetched and cached by Nimbus. */
        @Bean
        GoogleTokenDecoder googleTokenDecoder(AuthProperties props) {
            NimbusJwtDecoder nimbus =
                    NimbusJwtDecoder.withJwkSetUri(props.googleJwksUri()).build();
            return nimbus::decode;
        }
    }
}
