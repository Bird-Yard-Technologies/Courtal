package app.courtal.auth;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.URI;
import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** "Forgot password?" end to end, reading the email from Mailpit like a person would. */
class PasswordResetTest extends IntegrationTest {

    static final String OLD = "the-old-password-1";
    static final String NEW = "a-brand-new-secret";

    static final GenericContainer<?> MAILPIT = new GenericContainer<>("axllent/mailpit:v1.34")
            .withExposedPorts(1025, 8025)
            .waitingFor(Wait.forHttp("/livez").forPort(8025));

    static {
        MAILPIT.start();
    }

    @DynamicPropertySource
    static void mail(DynamicPropertyRegistry registry) {
        registry.add("spring.mail.host", MAILPIT::getHost);
        registry.add("spring.mail.port", () -> MAILPIT.getMappedPort(1025));
        registry.add("courtal.web-url", () -> "https://courtal.test");
        registry.add("courtal.management-url", () -> "https://management.courtal.test");
    }

    static final HttpClient HTTP = HttpClient.newHttpClient();

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    @AfterEach
    void cleanUp() throws Exception {
        jdbc.update("DELETE FROM users");
        HTTP.send(
                HttpRequest.newBuilder(mailpit("/api/v1/messages")).DELETE().build(),
                HttpResponse.BodyHandlers.discarding());
    }

    static URI mailpit(String path) {
        return URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + path);
    }

    HttpResponse<String> post(String path, String body) throws Exception {
        return send(HttpRequest.newBuilder(url(path))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build());
    }

    JsonNode signUp(String email, String language) throws Exception {
        return json.readTree(post(
                        "/api/v1/auth/sign-up",
                        "{\"email\":\"" + email + "\",\"password\":\"" + OLD + "\",\"language\":\"" + language + "\"}")
                .body());
    }

    int signIn(String email, String password) throws Exception {
        return post("/api/v1/auth/sign-in", "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}")
                .statusCode();
    }

    /**
     * The newest password reset email to this address, waiting up to 10 seconds for it. Sign-up also sends the link to
     * confirm the email (COURTAL-167), which is skipped here.
     */
    JsonNode emailTo(String address) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (System.nanoTime() < deadline) {
            JsonNode list = json.readTree(HTTP.send(
                                    HttpRequest.newBuilder(mailpit("/api/v1/search?query=to:" + address))
                                            .build(),
                                    HttpResponse.BodyHandlers.ofString())
                            .body())
                    .get("messages");
            if (list != null) {
                for (JsonNode message : list) {
                    if (RESET_SUBJECTS.contains(message.get("Subject").asString())) {
                        return json.readTree(HTTP.send(
                                        HttpRequest.newBuilder(mailpit("/api/v1/message/"
                                                        + message.get("ID").asString()))
                                                .build(),
                                        HttpResponse.BodyHandlers.ofString())
                                .body());
                    }
                }
            }
            Thread.sleep(200);
        }
        throw new AssertionError("No password reset email arrived for " + address);
    }

    static final Set<String> RESET_SUBJECTS = Set.of("Reset your Courtal password", "Resetează parola Courtal");

    int emailCount() throws Exception {
        return json.readTree(HTTP.send(
                                HttpRequest.newBuilder(mailpit("/api/v1/messages"))
                                        .build(),
                                HttpResponse.BodyHandlers.ofString())
                        .body())
                .get("total")
                .asInt();
    }

    static String tokenFrom(String text) {
        Matcher m = Pattern.compile("https://courtal\\.test/reset-password\\?token=(\\S+)")
                .matcher(text);
        assertThat(m.find()).as("the email contains the reset link").isTrue();
        return URLDecoder.decode(m.group(1), StandardCharsets.UTF_8);
    }

    /** COURTAL-379. */
    @Test
    void aLinkAskedForOnTheCalendarOpensTheCalendar() throws Exception {
        signUp("ana@example.com", "ro");
        assertThat(post("/api/v1/auth/password-reset", "{\"email\":\"ana@example.com\",\"site\":\"management\"}")
                        .statusCode())
                .isEqualTo(202);
        assertThat(emailTo("ana@example.com").get("Text").asString())
                .contains("https://management.courtal.test/reset-password?token=pr_")
                .doesNotContain("https://courtal.test");
    }

    @Test
    void resetByEmailLinkThenSignInWithTheNewPassword() throws Exception {
        JsonNode old = signUp("ana@example.com", "en");
        String oldRefresh = old.get("refreshToken").asString();
        HttpRequest withOldSession = HttpRequest.newBuilder(url("/api/v1/me"))
                .header("Authorization", "Bearer " + old.get("accessToken").asString())
                .build();
        assertThat(send(withOldSession).statusCode()).isEqualTo(200);

        assertThat(post("/api/v1/auth/password-reset", "{\"email\":\"Ana@Example.com\"}")
                        .statusCode())
                .isEqualTo(202);

        JsonNode email = emailTo("ana@example.com");
        assertThat(email.get("Subject").asString()).isEqualTo("Reset your Courtal password");
        String text = email.get("Text").asString();
        assertThat(text)
                .startsWith("Hi Ana,")
                .contains("It works once, for one hour.")
                .doesNotContain("!");
        String token = tokenFrom(text);

        assertThat(post(
                                "/api/v1/auth/password-reset/confirm",
                                "{\"token\":\"" + token + "\",\"newPassword\":\"" + NEW + "\"}")
                        .statusCode())
                .isEqualTo(204);

        assertThat(signIn("ana@example.com", NEW)).isEqualTo(200);
        assertThat(signIn("ana@example.com", OLD)).isEqualTo(401);
        // Every earlier session is signed out.
        assertThat(post("/api/v1/auth/refresh", "{\"refreshToken\":\"" + oldRefresh + "\"}")
                        .statusCode())
                .isEqualTo(401);
        assertThat(send(withOldSession).statusCode()).isEqualTo(401);
        // The link works once.
        HttpResponse<String> again = post(
                "/api/v1/auth/password-reset/confirm",
                "{\"token\":\"" + token + "\",\"newPassword\":\"yet-another-secret\"}");
        assertThat(again.statusCode()).isEqualTo(401);
        assertThat(again.body()).contains("https://courtal.app/problems/invalid-token");
    }

    @Test
    void aPasswordResetAlsoConfirmsTheEmail() throws Exception {
        JsonNode session = signUp("dana@example.com", "en");
        assertThat(session.get("user").get("emailConfirmedAt").isNull()).isTrue();

        post("/api/v1/auth/password-reset", "{\"email\":\"dana@example.com\"}");
        String token = tokenFrom(emailTo("dana@example.com").get("Text").asString());
        assertThat(post(
                                "/api/v1/auth/password-reset/confirm",
                                "{\"token\":\"" + token + "\",\"newPassword\":\"" + NEW + "\"}")
                        .statusCode())
                .isEqualTo(204);

        HttpResponse<String> signedIn =
                post("/api/v1/auth/sign-in", "{\"email\":\"dana@example.com\",\"password\":\"" + NEW + "\"}");
        assertThat(signedIn.statusCode()).isEqualTo(200);
        assertThat(json.readTree(signedIn.body())
                        .get("user")
                        .get("emailConfirmedAt")
                        .isNull())
                .isFalse();
    }

    @Test
    void romanianAccountsGetTheEmailInRomanian() throws Exception {
        signUp("ioana@example.com", "ro");

        post("/api/v1/auth/password-reset", "{\"email\":\"ioana@example.com\"}");

        JsonNode email = emailTo("ioana@example.com");
        assertThat(email.get("Subject").asString()).isEqualTo("Resetează parola Courtal");
        assertThat(email.get("Text").asString()).startsWith("Salut, Ioana,");
    }

    @Test
    void anUnknownEmailGetsTheSameAnswerAndNoEmail() throws Exception {
        HttpResponse<String> response = post("/api/v1/auth/password-reset", "{\"email\":\"nobody@example.com\"}");

        assertThat(response.statusCode()).isEqualTo(202);
        assertThat(response.body()).isEmpty();
        Thread.sleep(500);
        assertThat(emailCount()).isZero();
    }

    @Test
    void anExpiredLinkFailsAndAWeakPasswordIsRefused() throws Exception {
        signUp("mihai@example.com", "en");
        post("/api/v1/auth/password-reset", "{\"email\":\"mihai@example.com\"}");
        String token = tokenFrom(emailTo("mihai@example.com").get("Text").asString());

        HttpResponse<String> weak = post(
                "/api/v1/auth/password-reset/confirm", "{\"token\":\"" + token + "\",\"newPassword\":\"password123\"}");
        assertThat(weak.statusCode()).isEqualTo(400);
        assertThat(weak.body()).contains("\"field\":\"newPassword\"");

        jdbc.update("UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute'");
        assertThat(post(
                                "/api/v1/auth/password-reset/confirm",
                                "{\"token\":\"" + token + "\",\"newPassword\":\"" + NEW + "\"}")
                        .statusCode())
                .isEqualTo(401);
        assertThat(signIn("mihai@example.com", OLD)).isEqualTo(200);
    }
}
