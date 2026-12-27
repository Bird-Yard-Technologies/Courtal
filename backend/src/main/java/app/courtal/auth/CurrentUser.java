package app.courtal.auth;

import app.courtal.common.error.ApiException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/** The id of the signed-in user of the current request. */
public final class CurrentUser {

    private CurrentUser() {}

    /** {@code null} when nobody is signed in, as in the backend's own work. */
    public static UUID idOrNull() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth instanceof JwtAuthenticationToken jwt
                ? UUID.fromString(jwt.getToken().getSubject())
                : null;
    }

    public static UUID id() {
        UUID id = idOrNull();
        if (id != null) {
            return id;
        }
        throw new ApiException(HttpStatus.UNAUTHORIZED, "unauthorized", "Unauthorized", "Sign in to continue.");
    }
}
