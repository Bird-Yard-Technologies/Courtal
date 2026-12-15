package app.courtal.auth;

import app.courtal.api.AuthApi;
import app.courtal.api.model.AppleSignInRequestDto;
import app.courtal.api.model.EmailConfirmationRequestDto;
import app.courtal.api.model.GoogleSignInRequestDto;
import app.courtal.api.model.PasswordResetConfirmRequestDto;
import app.courtal.api.model.PasswordResetRequestDto;
import app.courtal.api.model.RefreshRequestDto;
import app.courtal.api.model.SessionDto;
import app.courtal.api.model.SignInRequestDto;
import app.courtal.api.model.SignUpRequestDto;
import app.courtal.common.error.ApiException;
import app.courtal.user.Language;
import app.courtal.user.MeViews;
import app.courtal.user.User;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.RestController;

/**
 * Sign-up and sign-in (email and password, Google), sessions, password reset, email confirmation and CSRF. Apple
 * comes next.
 */
@RestController
class AuthController implements AuthApi {

    static final String BODY = "body";

    private final AuthService auth;
    private final GoogleSignIn google;
    private final PasswordResetService passwordReset;
    private final EmailConfirmationService emailConfirmation;
    private final OptionalUser currentUser;
    private final TokenService tokens;
    private final RefreshTokenService refreshTokens;
    private final SessionCookies cookies;
    private final RateLimiter limiter;
    private final AuthProperties props;
    private final HttpServletRequest request;
    private final Clock clock;
    private final MeViews views;

    AuthController(
            AuthService auth,
            GoogleSignIn google,
            PasswordResetService passwordReset,
            EmailConfirmationService emailConfirmation,
            OptionalUser currentUser,
            TokenService tokens,
            RefreshTokenService refreshTokens,
            SessionCookies cookies,
            RateLimiter limiter,
            AuthProperties props,
            HttpServletRequest request,
            Clock clock,
            MeViews views) {
        this.auth = auth;
        this.google = google;
        this.passwordReset = passwordReset;
        this.emailConfirmation = emailConfirmation;
        this.currentUser = currentUser;
        this.tokens = tokens;
        this.refreshTokens = refreshTokens;
        this.cookies = cookies;
        this.limiter = limiter;
        this.props = props;
        this.request = request;
        this.clock = clock;
        this.views = views;
    }

    @Override
    public ResponseEntity<Void> getCsrfToken() {
        // Reading the token makes Spring Security write the XSRF-TOKEN cookie.
        CsrfToken token = (CsrfToken) request.getAttribute(CsrfToken.class.getName());
        if (token != null) {
            token.getToken();
        }
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<SessionDto> signUp(SignUpRequestDto body, String delivery) {
        limiter.hit("sign-up:ip:" + clientIp(), props.signUpLimit(), props.limitWindow());
        Language language = body.getLanguage() != null
                ? Language.valueOf(body.getLanguage().getValue())
                : languageFromHeader(request.getHeader(HttpHeaders.ACCEPT_LANGUAGE));
        User user = auth.signUp(body.getEmail(), body.getPassword(), language);
        emailConfirmation.send(user.getId());
        return session(HttpStatus.CREATED, user, true, delivery);
    }

    @Override
    public ResponseEntity<SessionDto> signIn(SignInRequestDto body, String delivery) {
        limiter.hit("sign-in:ip:" + clientIp(), props.signInLimit(), props.limitWindow());
        limiter.hit("sign-in:email:" + User.normalizeEmail(body.getEmail()), props.signInLimit(), props.limitWindow());
        User user = auth.signIn(body.getEmail(), body.getPassword());
        return session(HttpStatus.OK, user, false, delivery);
    }

    @Override
    public ResponseEntity<SessionDto> refreshSession(String delivery, RefreshRequestDto body) {
        String presented = refreshTokenFrom(body, delivery);
        RefreshTokenService.Issued next =
                presented == null ? null : refreshTokens.rotate(presented).orElse(null);
        if (next == null) {
            throw invalidToken();
        }
        User user = auth.load(next.userId());
        return respond(HttpStatus.OK, user, false, delivery, next);
    }

    @Override
    public ResponseEntity<Void> signOut(String delivery, RefreshRequestDto body) {
        String presented = refreshTokenFrom(body, delivery);
        if (presented != null) {
            refreshTokens.revoke(presented);
        }
        ResponseEntity.HeadersBuilder<?> response = ResponseEntity.noContent();
        if (!BODY.equals(delivery)) {
            response.header(HttpHeaders.SET_COOKIE, cookies.cleared().toArray(String[]::new));
        }
        return response.build();
    }

    @Override
    public ResponseEntity<SessionDto> signInWithGoogle(GoogleSignInRequestDto body, String delivery) {
        limiter.hit("sign-in:ip:" + clientIp(), props.signInLimit(), props.limitWindow());
        GoogleSignIn.GoogleIdentity google = this.google.verify(body.getIdToken());
        AuthService.ProviderSignIn result =
                auth.signInWithGoogle(google, languageFromHeader(request.getHeader(HttpHeaders.ACCEPT_LANGUAGE)));
        return session(HttpStatus.OK, result.user(), result.created(), delivery);
    }

    @Override
    public ResponseEntity<SessionDto> signInWithApple(AppleSignInRequestDto body, String delivery) {
        throw ApiException.notImplemented("Sign in with Apple");
    }

    @Override
    public ResponseEntity<Void> requestPasswordReset(PasswordResetRequestDto body) {
        limiter.hit("reset:ip:" + clientIp(), props.signInLimit(), props.limitWindow());
        limiter.hit("reset:email:" + User.normalizeEmail(body.getEmail()), 3, props.limitWindow());
        passwordReset.request(body.getEmail());
        return ResponseEntity.accepted().build();
    }

    @Override
    public ResponseEntity<Void> confirmPasswordReset(PasswordResetConfirmRequestDto body) {
        limiter.hit("reset-confirm:ip:" + clientIp(), props.signInLimit(), props.limitWindow());
        passwordReset.confirm(body.getToken(), body.getNewPassword());
        return ResponseEntity.noContent().build();
    }

    /**
     * Needs a session, although {@code /api/v1/auth/**} is open and ignores tokens in the security filters: the token is
     * read here instead.
     */
    @Override
    public ResponseEntity<Void> sendEmailConfirmation() {
        UUID userId = currentUser
                .id(request)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.UNAUTHORIZED, "unauthorized", "Unauthorized", "Sign in to continue."));
        limiter.hit("email-confirmation:user:" + userId, 3, props.limitWindow());
        emailConfirmation.send(userId);
        return ResponseEntity.accepted().build();
    }

    @Override
    public ResponseEntity<Void> confirmEmail(EmailConfirmationRequestDto body) {
        limiter.hit("email-confirmation-confirm:ip:" + clientIp(), props.signInLimit(), props.limitWindow());
        emailConfirmation.confirm(body.getToken());
        return ResponseEntity.noContent().build();
    }

    private ResponseEntity<SessionDto> session(HttpStatus status, User user, boolean newUser, String delivery) {
        return respond(status, user, newUser, delivery, refreshTokens.issueNew(user.getId()));
    }

    private ResponseEntity<SessionDto> respond(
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

    private String refreshTokenFrom(RefreshRequestDto body, String delivery) {
        if (body != null
                && body.getRefreshToken() != null
                && !body.getRefreshToken().isBlank()) {
            return body.getRefreshToken();
        }
        return BODY.equals(delivery)
                ? null
                : SessionCookies.read(request, SessionCookies.REFRESH).orElse(null);
    }

    private String clientIp() {
        // Behind the production proxy, forward-headers-strategy makes this the real client address.
        return request.getRemoteAddr();
    }

    /** Romanian when the browser prefers Romanian, otherwise English (decision D4). */
    static Language languageFromHeader(String acceptLanguage) {
        if (acceptLanguage == null || acceptLanguage.isBlank()) {
            return Language.en;
        }
        String first = acceptLanguage.split(",")[0].trim().toLowerCase(Locale.ROOT);
        return first.startsWith("ro") ? Language.ro : Language.en;
    }

    private static ApiException invalidToken() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "invalid-token", "Invalid or expired token", "Sign in again.");
    }
}
