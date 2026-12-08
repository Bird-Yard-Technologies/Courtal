package app.courtal.auth;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

@TestPropertySource(properties = {"courtal.auth.sign-in-limit=3", "courtal.auth.sign-up-limit=2"})
class RateLimitTest extends IntegrationTest {

    HttpResponse<String> post(String path, String email) throws Exception {
        return send(HttpRequest.newBuilder(url(path))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString(
                        "{\"email\":\"" + email + "\",\"password\":\"wrong-password-123\"}"))
                .build());
    }

    @Test
    void signInIsLimitedAndSaysWhenToRetry() throws Exception {
        for (int i = 0; i < 3; i++) {
            assertThat(post("/api/v1/auth/sign-in", "limit@example.com").statusCode())
                    .isEqualTo(401);
        }

        HttpResponse<String> blocked = post("/api/v1/auth/sign-in", "limit@example.com");

        assertThat(blocked.statusCode()).isEqualTo(429);
        assertThat(blocked.headers().firstValue("Retry-After")).isPresent();
        assertThat(blocked.body()).contains("https://courtal.app/problems/too-many-requests");
    }
}
