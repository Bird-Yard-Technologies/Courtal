package app.courtal.auth;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.security.config.ObjectPostProcessor;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.session.NullAuthenticatedSessionStrategy;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import tools.jackson.databind.json.JsonMapper;

/**
 * Who may call what.
 *
 * <ul>
 *   <li>{@code /api/**} needs a signed-in user, except sign-up and sign-in ({@code /api/v1/auth/**}), the public
 *       pages ({@code /api/v1/public/**}, where {@link OptionalUser} reads a token if there is one) and the version.
 *   <li>The access token comes from {@code Authorization: Bearer} (apps) or the {@code courtal_session} cookie
 *       (website).
 *   <li>CSRF: website requests that change data send the {@code XSRF-TOKEN} cookie's value as {@code X-XSRF-TOKEN}.
 *       Bearer requests and {@code Courtal-Session: body} requests carry no cookies, so they need none.
 *   <li>No server session: every request carries its token.
 * </ul>
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(AuthProperties.class)
class SecurityConfig {

    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS", "TRACE");

    @Bean
    SecurityFilterChain api(
            HttpSecurity http,
            JsonMapper json,
            TokenService tokens,
            AuthProperties props,
            @Value("${courtal.web-url}") String webUrl,
            @Value("${courtal.management-url:}") String managementUrl)
            throws Exception {
        CookieCsrfTokenRepository csrfCookie = CookieCsrfTokenRepository.withHttpOnlyFalse();
        csrfCookie.setCookieCustomizer(
                c -> c.sameSite("Lax").secure(props.cookieSecure()).path("/"));
        http.sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // COURTAL-103: the website and the API share one address, so only that origin may call cross-origin.
                .cors(c -> c.configurationSource(cors(webUrl, managementUrl)))
                // API answers are data, never pages: nothing may run, load or frame them.
                .headers(h -> h.contentSecurityPolicy(
                                p -> p.policyDirectives("default-src 'none'; frame-ancestors 'none'"))
                        .referrerPolicy(r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER)))
                .authorizeHttpRequests(a -> a.requestMatchers(
                                "/api/v1/auth/**", "/api/v1/version", "/api/v1/public/**", "/api/v1/whatsapp/**")
                        .permitAll()
                        .requestMatchers("/api/**")
                        .authenticated()
                        .anyRequest()
                        .permitAll())
                .csrf(c -> c.csrfTokenRepository(csrfCookie)
                        // The plain handler accepts the cookie's value as is, which is what a single-page app sends.
                        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler())
                        .requireCsrfProtectionMatcher(csrfRequired())
                        // oauth2ResourceServer below exempts every request its token resolver finds a token in, which
                        // would be every signed-in website request, since ours reads the cookie too (COURTAL-312).
                        // So the finished filter gets our own rule back; it already leaves out bearer requests.
                        .withObjectPostProcessor(new ObjectPostProcessor<CsrfFilter>() {
                            @Override
                            public <O extends CsrfFilter> O postProcess(O filter) {
                                filter.setRequireCsrfProtectionMatcher(csrfRequired());
                                return filter;
                            }
                        })
                        // Every request is authenticated afresh from its token, so the CSRF token must not be
                        // replaced on each authentication; the website keeps one token per visit.
                        .sessionAuthenticationStrategy(new NullAuthenticatedSessionStrategy()))
                .oauth2ResourceServer(o -> o.bearerTokenResolver(bearerTokenResolver())
                        .jwt(j -> j.decoder(tokens.decoder()))
                        .authenticationEntryPoint((req, res, e) ->
                                problem(json, res, 401, "unauthorized", "Unauthorized", "Sign in to continue.")))
                .exceptionHandling(
                        e -> e.authenticationEntryPoint((req, res, ex) ->
                                        problem(json, res, 401, "unauthorized", "Unauthorized", "Sign in to continue."))
                                .accessDeniedHandler(
                                        (req, res, ex) -> problem(
                                                json,
                                                res,
                                                403,
                                                "forbidden",
                                                "Forbidden",
                                                "You are not allowed to do this. If you use the website, reload the page and try again.")))
                .httpBasic(b -> b.disable())
                .formLogin(f -> f.disable())
                .logout(l -> l.disable());
        return http.build();
    }

    /** Only the website's own origin, with its cookies; the apps send no Origin and are not affected. */
    static CorsConfigurationSource cors(String webUrl, String managementUrl) {
        CorsConfiguration config = new CorsConfiguration();
        // The website, and the venue calendar's address of the same website (COURTAL-246, decision D31).
        config.setAllowedOrigins(java.util.stream.Stream.of(webUrl, managementUrl)
                .map(u -> u == null ? "" : u.trim().replaceAll("/+$", ""))
                .filter(u -> !u.isEmpty())
                .toList());
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
        config.setAllowedHeaders(
                List.of("Content-Type", "Authorization", "X-XSRF-TOKEN", "Courtal-Session", "Accept-Language"));
        config.setAllowCredentials(true);
        config.setMaxAge(Duration.ofHours(1));
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    }

    @Bean
    JwtDecoder jwtDecoder(TokenService tokens) {
        return tokens.decoder();
    }

    /** Bearer header first, then the website's cookie. Auth endpoints ignore tokens, so an expired one cannot block a refresh. */
    static BearerTokenResolver bearerTokenResolver() {
        DefaultBearerTokenResolver header = new DefaultBearerTokenResolver();
        return request -> {
            String path = request.getRequestURI();
            if (path.startsWith("/api/v1/auth/")
                    || path.startsWith("/api/v1/public/")
                    || path.equals("/api/v1/version")
                    || path.startsWith("/api/v1/whatsapp/")
                    || !path.startsWith("/api/")) {
                return null;
            }
            String fromHeader = header.resolve(request);
            return fromHeader != null
                    ? fromHeader
                    : SessionCookies.read(request, SessionCookies.ACCESS).orElse(null);
        };
    }

    /**
     * Requests that change data from a browser with cookies. Meta and the venue calendar call {@code /api/v1/whatsapp}
     * without cookies and sign each request instead (decision D30), so those need no CSRF token.
     */
    static RequestMatcher csrfRequired() {
        return request -> !SAFE_METHODS.contains(request.getMethod())
                && request.getRequestURI().startsWith("/api/")
                && !request.getRequestURI().startsWith("/api/v1/whatsapp/")
                && request.getHeader(HttpHeaders.AUTHORIZATION) == null
                && !SessionResponses.BODY.equals(request.getHeader("Courtal-Session"));
    }

    private static void problem(
            JsonMapper json, HttpServletResponse res, int status, String type, String title, String detail)
            throws IOException {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", "https://courtal.app/problems/" + type);
        body.put("title", title);
        body.put("status", status);
        body.put("detail", detail);
        res.setStatus(status);
        res.setContentType("application/problem+json");
        res.setCharacterEncoding("UTF-8");
        json.writeValue(res.getOutputStream(), body);
    }
}
