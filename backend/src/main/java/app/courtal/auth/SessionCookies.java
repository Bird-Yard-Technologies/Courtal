package app.courtal.auth;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/**
 * The website's session cookies. Both are httpOnly, so JavaScript never sees a token.
 *
 * <ul>
 *   <li>{@code courtal_session}: the access token, sent with every request.
 *   <li>{@code courtal_refresh}: the refresh token, sent only to {@code /api/v1/auth}.
 * </ul>
 */
@Component
public class SessionCookies {

    public static final String ACCESS = "courtal_session";
    public static final String REFRESH = "courtal_refresh";
    static final String REFRESH_PATH = "/api/v1/auth";

    private final AuthProperties props;

    SessionCookies(AuthProperties props) {
        this.props = props;
    }

    /** The two Set-Cookie values for a new session. */
    List<String> session(
            String accessToken, Instant accessExpires, String refreshToken, Instant refreshExpires, Instant now) {
        return List.of(
                cookie(ACCESS, accessToken, "/", Duration.between(now, accessExpires)),
                cookie(REFRESH, refreshToken, REFRESH_PATH, Duration.between(now, refreshExpires)));
    }

    /** The Set-Cookie values that remove both cookies. */
    public List<String> cleared() {
        return List.of(cookie(ACCESS, "", "/", Duration.ZERO), cookie(REFRESH, "", REFRESH_PATH, Duration.ZERO));
    }

    static Optional<String> read(HttpServletRequest request, String name) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return Optional.empty();
        }
        return Arrays.stream(cookies)
                .filter(c -> c.getName().equals(name) && !c.getValue().isBlank())
                .map(Cookie::getValue)
                .findFirst();
    }

    private String cookie(String name, String value, String path, Duration maxAge) {
        return ResponseCookie.from(name, value)
                .domain(props.cookieDomain() == null || props.cookieDomain().isBlank() ? null : props.cookieDomain())
                .httpOnly(true)
                .secure(props.cookieSecure())
                .sameSite("Lax")
                .path(path)
                .maxAge(maxAge)
                .build()
                .toString();
    }
}
