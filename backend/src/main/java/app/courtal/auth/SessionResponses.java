package app.courtal.auth;

import app.courtal.api.model.SessionDto;
import app.courtal.user.MeViews;
import app.courtal.user.User;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

/** Answers with a session, in cookies for the website or in the body for the apps ({@code Courtal-Session}). */
@Component
public class SessionResponses {

    static final String BODY = "body";

    private final TokenService tokens;
    private final RefreshTokenService refreshTokens;
    private final SessionCookies cookies;
    private final Clock clock;
    private final MeViews views;

    SessionResponses(
            TokenService tokens,
            RefreshTokenService refreshTokens,
            SessionCookies cookies,
            Clock clock,
            MeViews views) {
        this.tokens = tokens;
        this.refreshTokens = refreshTokens;
        this.cookies = cookies;
        this.clock = clock;
        this.views = views;
    }

    /** A new session of the user. */
    public ResponseEntity<SessionDto> open(HttpStatus status, User user, boolean newUser, String delivery) {
        return of(status, user, newUser, delivery, refreshTokens.issueNew(user.getId()));
    }

    ResponseEntity<SessionDto> of(
            HttpStatus status, User user, boolean newUser, String delivery, RefreshTokenService.Issued refresh) {
        Instant now = clock.instant();
        TokenService.AccessToken access = tokens.issue(user.getId());
        SessionDto dto =
                new SessionDto(views.of(user), newUser, access.expiresAt().atOffset(ZoneOffset.UTC));
        ResponseEntity.BodyBuilder response = ResponseEntity.status(status);
        if (BODY.equals(delivery)) {
            dto.setAccessToken(access.value());
            dto.setRefreshToken(refresh.value());
            dto.setRefreshTokenExpiresAt(refresh.expiresAt().atOffset(ZoneOffset.UTC));
        } else {
            response.header(
                    HttpHeaders.SET_COOKIE,
                    cookies.session(access.value(), access.expiresAt(), refresh.value(), refresh.expiresAt(), now)
                            .toArray(String[]::new));
        }
        return response.body(dto);
    }
}
