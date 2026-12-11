package app.courtal.auth;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;

/** COURTAL-103: security headers on API answers, cross-origin calls only from the website, and the CSRF cookie. */
class SecurityHeadersTest extends IntegrationTest {

    static final String WEBSITE = "http://localhost:3000";

    HttpResponse<String> preflight(String origin) throws Exception {
        return send(HttpRequest.newBuilder(url("/api/v1/me"))
                .method("OPTIONS", HttpRequest.BodyPublishers.noBody())
                .header("Origin", origin)
                .header("Access-Control-Request-Method", "PATCH")
                .header("Access-Control-Request-Headers", "content-type,x-xsrf-token")
                .build());
    }

    @Test
    void apiAnswersCannotBeFramedSniffedOrRunAsPages() throws Exception {
        HttpResponse<String> r = get("/api/v1/version");
        assertThat(r.headers().firstValue("Content-Security-Policy"))
                .hasValue("default-src 'none'; frame-ancestors 'none'");
        assertThat(r.headers().firstValue("X-Frame-Options")).hasValue("DENY");
        assertThat(r.headers().firstValue("X-Content-Type-Options")).hasValue("nosniff");
        assertThat(r.headers().firstValue("Referrer-Policy")).hasValue("no-referrer");
        assertThat(r.headers().firstValue("Cache-Control"))
                .hasValueSatisfying(v -> assertThat(v).contains("no-store"));
    }

    @Test
    void onlyTheWebsiteMayCallCrossOrigin() throws Exception {
        HttpResponse<String> ours = preflight(WEBSITE);
        assertThat(ours.statusCode()).isEqualTo(200);
        assertThat(ours.headers().firstValue("Access-Control-Allow-Origin")).hasValue(WEBSITE);
        assertThat(ours.headers().firstValue("Access-Control-Allow-Credentials"))
                .hasValue("true");

        HttpResponse<String> theirs = preflight("https://evil.example");
        assertThat(theirs.statusCode()).isEqualTo(403);
        assertThat(theirs.headers().firstValue("Access-Control-Allow-Origin")).isEmpty();

        HttpResponse<String> read = send(HttpRequest.newBuilder(url("/api/v1/version"))
                .header("Origin", "https://evil.example")
                .GET()
                .build());
        assertThat(read.headers().firstValue("Access-Control-Allow-Origin")).isEmpty();
    }

    @Test
    void theCsrfCookieIsSameSiteLax() throws Exception {
        HttpResponse<String> r = get("/api/v1/auth/csrf");
        String cookie = r.headers().allValues("Set-Cookie").stream()
                .filter(c -> c.startsWith("XSRF-TOKEN="))
                .findFirst()
                .orElseThrow();
        assertThat(cookie).contains("SameSite=Lax").contains("Path=/");
    }
}
