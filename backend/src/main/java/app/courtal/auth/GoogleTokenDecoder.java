package app.courtal.auth;

import org.springframework.security.oauth2.jwt.Jwt;

/** Checks the signature of a Google ID token against Google's published keys and decodes it. */
public interface GoogleTokenDecoder {

    /** Throws {@link org.springframework.security.oauth2.jwt.JwtException} if the signature or expiry is wrong. */
    Jwt decode(String idToken);
}
