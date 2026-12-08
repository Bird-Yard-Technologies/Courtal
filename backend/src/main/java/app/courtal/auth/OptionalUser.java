package app.courtal.auth;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Component;

/**
 * The signed-in user on public endpoints, if any. A missing, expired or wrong token simply means "signed out" there,
 * so an old cookie never breaks the invite page.
 */
@Component
public class OptionalUser {

    private final TokenService tokens;

    OptionalUser(TokenService tokens) {
        this.tokens = tokens;
    }

    public Optional<UUID> id(HttpServletRequest request) {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        String token = header != null && header.startsWith("Bearer ")
                ? header.substring(7)
                : SessionCookies.read(request, SessionCookies.ACCESS).orElse(null);
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            return Optional.of(UUID.fromString(tokens.decoder().decode(token).getSubject()));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
