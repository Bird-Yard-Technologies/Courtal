package app.courtal.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The session cookies' attributes, with and without a cookie domain (AUTH_COOKIE_DOMAIN). */
class SessionCookiesTest {

    private static final Instant NOW = Instant.parse("2026-12-10T10:00:00Z");

    @Test
    void withoutADomainTheCookiesBelongToTheExactHost() {
        List<String> cookies = cookies("");
        assertThat(cookies)
                .hasSize(2)
                .allSatisfy(
                        c -> assertThat(c).doesNotContain("Domain=").contains("HttpOnly", "Secure", "SameSite=Lax"));
    }

    @Test
    void aDomainIsAddedToEveryCookie() {
        assertThat(cookies("courtal.app"))
                .hasSize(2)
                .allSatisfy(c -> assertThat(c).contains("Domain=courtal.app"));
        assertThat(new SessionCookies(props("courtal.app")).cleared())
                .allSatisfy(c -> assertThat(c).contains("Domain=courtal.app", "Max-Age=0"));
    }

    private static List<String> cookies(String domain) {
        return new SessionCookies(props(domain))
                .session("access", NOW.plus(Duration.ofMinutes(15)), "refresh", NOW.plus(Duration.ofDays(30)), NOW);
    }

    private static AuthProperties props(String domain) {
        return new AuthProperties(
                "secret",
                Duration.ofMinutes(15),
                Duration.ofDays(30),
                true,
                domain,
                10,
                5,
                Duration.ofMinutes(5),
                60,
                List.of(),
                "https://example.com/jwks");
    }
}
