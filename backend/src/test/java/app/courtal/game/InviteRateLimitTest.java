package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

@TestPropertySource(properties = "courtal.auth.invite-limit=3")
class InviteRateLimitTest extends IntegrationTest {

    @Test
    void readingInvitesIsLimitedPerAddress() throws Exception {
        for (int i = 0; i < 3; i++) {
            assertThat(send(HttpRequest.newBuilder(url("/api/v1/public/invites/ABCDEF"))
                                    .GET()
                                    .build())
                            .statusCode())
                    .isEqualTo(404);
        }
        assertThat(send(HttpRequest.newBuilder(url("/api/v1/public/invites/ABCDEF"))
                                .GET()
                                .build())
                        .statusCode())
                .isEqualTo(429);
    }
}
