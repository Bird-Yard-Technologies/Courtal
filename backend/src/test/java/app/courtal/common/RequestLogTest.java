package app.courtal.common;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import io.sentry.Sentry;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.servlet.HandlerMapping;
import tools.jackson.databind.JsonNode;

/** Request ids and the one log line per call (COURTAL-102): no secrets, ids or invite codes in the logs. */
@ExtendWith(OutputCaptureExtension.class)
class RequestLogTest extends GameTestSupport {

    @Test
    void everyCallGetsARequestIdBack() throws Exception {
        HttpResponse<String> made =
                send(HttpRequest.newBuilder(url("/api/v1/version")).GET().build());
        assertThat(made.headers().firstValue("X-Request-Id"))
                .hasValueSatisfying(id -> assertThat(id).hasSize(36));

        HttpResponse<String> kept = send(HttpRequest.newBuilder(url("/api/v1/version"))
                .header("X-Request-Id", "caddy-1234.abc")
                .GET()
                .build());
        assertThat(kept.headers().firstValue("X-Request-Id")).hasValue("caddy-1234.abc");

        HttpResponse<String> replaced = send(HttpRequest.newBuilder(url("/api/v1/version"))
                .header("X-Request-Id", "<script>alert(1)</script>")
                .GET()
                .build());
        assertThat(replaced.headers().firstValue("X-Request-Id"))
                .as("an unsafe id is never echoed or logged")
                .hasValueSatisfying(id -> assertThat(id).hasSize(36));
    }

    @Test
    void logsTheRouteAndStatusButNoSecrets(CapturedOutput output) throws Exception {
        Person mara = person("mara", "en");
        JsonNode game = create(mara, singles(tomorrow, "18:00"));
        String code = game.get("code").asString();
        HttpResponse<String> invite = send(HttpRequest.newBuilder(url("/api/v1/public/invites/" + code))
                .header("X-Request-Id", "req-invite-1")
                .GET()
                .build());
        assertThat(invite.statusCode()).isEqualTo(200);

        String logs = output.getAll();
        assertThat(logs)
                .contains("POST /api/v1/auth/sign-up 201")
                .contains("GET /api/v1/public/invites/{code} 200")
                .contains("[req-invite-1]");
        assertThat(logs)
                .as("no password, token or invite code in the logs")
                .doesNotContain("a-long-enough-secret")
                .doesNotContain(mara.token())
                .doesNotContain(code);
        assertThat(logs).as("health checks are not logged").doesNotContain("/actuator/health 200");
    }

    @Test
    void anUnroutedPathHidesSegmentsWithDigits() {
        MockHttpServletRequest unrouted = new MockHttpServletRequest("POST", "/api/v1/invites/7AXWWK/join");
        assertThat(RequestLog.route(unrouted)).isEqualTo("/api/v1/invites/{x}/join");

        MockHttpServletRequest routed = new MockHttpServletRequest("GET", "/api/v1/games/abc");
        routed.setAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE, "/api/v1/games/{gameId}");
        assertThat(RequestLog.route(routed)).isEqualTo("/api/v1/games/{gameId}");
        assertThat(RequestLog.route(new MockHttpServletRequest("GET", "/"))).isEqualTo("/");
    }

    @Test
    void sentryIsOffWithoutAKey() {
        assertThat(Sentry.isEnabled())
                .as("nothing is sent while SENTRY_DSN is empty")
                .isFalse();
    }
}
