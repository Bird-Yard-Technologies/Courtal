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
import java.util.ArrayList;
import java.util.List;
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

/** COURTAL-167: confirming the email with the emailed link, end to end, reading the emails from Mailpit. */
class EmailConfirmationTest extends IntegrationTest {

    static final String PASSWORD = "a-long-enough-secret";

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

    /** A request without a session, as the confirmation page sends it from any browser. */
    HttpResponse<String> post(String path, String body) throws Exception {
        return send(HttpRequest.newBuilder(url(path))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build());
    }

    /** The session from signing up. */
    JsonNode signUp(String email, String language) throws Exception {
        HttpResponse<String> r = post(
                "/api/v1/auth/sign-up",
                "{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\",\"language\":\"" + language + "\"}");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }

    HttpResponse<String> confirm(String token) throws Exception {
        return post("/api/v1/auth/email-confirmation/confirm", "{\"token\":\"" + token + "\"}");
    }

    HttpResponse<String> sendAgain(String accessToken) throws Exception {
        return send(HttpRequest.newBuilder(url("/api/v1/auth/email-confirmation"))
                .header("Authorization", "Bearer " + accessToken)
                .POST(HttpRequest.BodyPublishers.noBody())
                .build());
    }

    JsonNode me(String accessToken) throws Exception {
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/me"))
                .header("Authorization", "Bearer " + accessToken)
                .GET()
                .build());
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return json.readTree(r.body());
    }

    void assertProblem(HttpResponse<String> r, int status, String type) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(status);
        assertThat(json.readTree(r.body()).get("type").asString())
                .as(r.body())
                .isEqualTo("https://courtal.app/problems/" + type);
    }

    /** The emails to this address, newest first, once there are at least {@code count}; waits up to 10 seconds. */
    List<JsonNode> emailsTo(String address, int count) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (System.nanoTime() < deadline) {
            JsonNode list = json.readTree(HTTP.send(
                                    HttpRequest.newBuilder(mailpit("/api/v1/search?query=to:" + address))
                                            .build(),
                                    HttpResponse.BodyHandlers.ofString())
                            .body())
                    .get("messages");
            if (list != null && list.size() >= count) {
                List<JsonNode> emails = new ArrayList<>();
                for (JsonNode summary : list) {
                    emails.add(json.readTree(HTTP.send(
                                    HttpRequest.newBuilder(mailpit("/api/v1/message/"
                                                    + summary.get("ID").asString()))
                                            .build(),
                                    HttpResponse.BodyHandlers.ofString())
                            .body()));
                }
                return emails;
            }
            Thread.sleep(200);
        }
        throw new AssertionError("Fewer than " + count + " emails arrived for " + address);
    }

    JsonNode emailTo(String address) throws Exception {
        return emailsTo(address, 1).getFirst();
    }

    int emailCount() throws Exception {
        return json.readTree(HTTP.send(
                                HttpRequest.newBuilder(mailpit("/api/v1/messages"))
                                        .build(),
                                HttpResponse.BodyHandlers.ofString())
                        .body())
                .get("total")
                .asInt();
    }

    static String tokenFrom(JsonNode email) {
        Matcher m = Pattern.compile("https://courtal\\.test/confirm-email\\?token=(\\S+)")
                .matcher(email.get("Text").asString());
        assertThat(m.find()).as("the email contains the confirmation link").isTrue();
        return URLDecoder.decode(m.group(1), StandardCharsets.UTF_8);
    }

    @Test
    void signingUpSendsALinkThatConfirmsTheEmailOnce() throws Exception {
        JsonNode session = signUp("ana@example.com", "en");
        assertThat(session.get("user").get("emailConfirmedAt").isNull()).isTrue();

        JsonNode email = emailTo("ana@example.com");
        assertThat(email.get("Subject").asString()).isEqualTo("Confirm your email for Courtal");
        String text = email.get("Text").asString();
        assertThat(text)
                .startsWith("Hi ana,")
                .contains("Use the link below to confirm your email. It works once, for one hour.")
                .contains("Until you do, Courtal sends you no notification emails.")
                .doesNotContain("!", "·", "—", "–");
        String token = tokenFrom(email);
        assertThat(token).startsWith("ec_");
        // Only a hash is stored.
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM email_confirmation_tokens WHERE token_hash = ?",
                        Integer.class,
                        RefreshTokenService.hash(token)))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM email_confirmation_tokens WHERE token_hash = ?", Integer.class, token))
                .isZero();

        // No session needed: the link may open in another browser.
        assertThat(confirm(token).statusCode()).isEqualTo(204);
        assertThat(me(session.get("accessToken").asString())
                        .get("emailConfirmedAt")
                        .isNull())
                .isFalse();

        HttpResponse<String> again = confirm(token);
        assertProblem(again, 409, "confirmation-link-used");
        JsonNode problem = json.readTree(again.body());
        assertThat(problem.get("title").asString()).isEqualTo("Link already used");
        assertThat(problem.get("detail").asString())
                .isEqualTo("This link was already used. Sign in to see whether your email is confirmed.");
    }

    @Test
    void romanianAccountsGetTheEmailInRomanian() throws Exception {
        signUp("ioana@example.com", "ro");

        JsonNode email = emailTo("ioana@example.com");
        assertThat(email.get("Subject").asString()).isEqualTo("Confirmă adresa de email pentru Courtal");
        assertThat(email.get("Text").asString())
                .startsWith("Salut, ioana,")
                .contains("Funcționează o singură dată, timp de o oră.")
                .contains("https://courtal.test/confirm-email?token=")
                .doesNotContain("!", "·", "—", "–");
    }

    @Test
    void anExpiredLinkIsRefused() throws Exception {
        JsonNode session = signUp("mihai@example.com", "en");
        String token = tokenFrom(emailTo("mihai@example.com"));
        jdbc.update("UPDATE email_confirmation_tokens SET expires_at = now() - interval '1 minute'");

        HttpResponse<String> r = confirm(token);

        assertProblem(r, 410, "confirmation-link-expired");
        JsonNode problem = json.readTree(r.body());
        assertThat(problem.get("title").asString()).isEqualTo("Link expired");
        assertThat(problem.get("detail").asString())
                .isEqualTo("This link has expired. Sign in and send yourself a new one.");
        assertThat(me(session.get("accessToken").asString())
                        .get("emailConfirmedAt")
                        .isNull())
                .isTrue();
    }

    @Test
    void anUnknownOrEmptyTokenIsRefused() throws Exception {
        signUp("dan@example.com", "en");

        assertProblem(confirm("ec_not-a-token-we-sent"), 410, "confirmation-link-expired");
        assertProblem(confirm(""), 400, "validation");
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM users WHERE email_confirmed_at IS NOT NULL", Integer.class))
                .isZero();
    }

    @Test
    void aLinkToAnAddressTheAccountNoLongerHasCountsAsExpired() throws Exception {
        signUp("old@example.com", "en");
        String token = tokenFrom(emailTo("old@example.com"));
        jdbc.update("UPDATE users SET email = 'new@example.com'");

        assertProblem(confirm(token), 410, "confirmation-link-expired");
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM users WHERE email_confirmed_at IS NOT NULL", Integer.class))
                .isZero();
    }

    @Test
    void sendingTheLinkAgainKeepsTheEarlierLinkWorking() throws Exception {
        JsonNode session = signUp("vlad@example.com", "en");
        String accessToken = session.get("accessToken").asString();
        String first = tokenFrom(emailTo("vlad@example.com"));

        HttpResponse<String> sent = sendAgain(accessToken);
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(202);
        assertThat(sent.body()).isEmpty();
        List<String> tokens = emailsTo("vlad@example.com", 2).stream()
                .map(EmailConfirmationTest::tokenFrom)
                .toList();
        assertThat(tokens).hasSize(2).contains(first).doesNotHaveDuplicates();
        String second =
                tokens.stream().filter(t -> !t.equals(first)).findFirst().orElseThrow();

        assertThat(confirm(first).statusCode()).isEqualTo(204);
        String confirmedAt = me(accessToken).get("emailConfirmedAt").asString();
        assertThat(confirmedAt).isNotBlank();
        // The newer link still works and changes nothing.
        assertThat(confirm(second).statusCode()).isEqualTo(204);
        assertThat(me(accessToken).get("emailConfirmedAt").asString()).isEqualTo(confirmedAt);
    }

    @Test
    void nothingIsSentOnceTheEmailIsConfirmed() throws Exception {
        JsonNode session = signUp("sara@example.com", "en");
        String accessToken = session.get("accessToken").asString();
        assertThat(confirm(tokenFrom(emailTo("sara@example.com"))).statusCode()).isEqualTo(204);
        assertThat(emailCount()).isEqualTo(1);

        assertThat(sendAgain(accessToken).statusCode()).isEqualTo(202);

        Thread.sleep(500);
        assertThat(emailCount()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM email_confirmation_tokens", Integer.class))
                .isEqualTo(1);
    }

    @Test
    void sendingTheLinkAgainNeedsASession() throws Exception {
        HttpResponse<String> r = post("/api/v1/auth/email-confirmation", "");
        assertProblem(r, 401, "unauthorized");

        HttpResponse<String> badToken = sendAgain("not-a-valid-token");
        assertProblem(badToken, 401, "unauthorized");
        assertThat(emailCount()).isZero();
    }

    @Test
    void sendingTheLinkAgainIsRateLimited() throws Exception {
        String accessToken = signUp("radu@example.com", "en").get("accessToken").asString();

        for (int i = 0; i < 3; i++) {
            assertThat(sendAgain(accessToken).statusCode()).isEqualTo(202);
        }
        HttpResponse<String> r = sendAgain(accessToken);
        assertProblem(r, 429, "too-many-requests");
        assertThat(r.headers().firstValue("Retry-After")).isPresent();
        // The sign-up link and the three sent again.
        assertThat(emailsTo("radu@example.com", 4)).hasSize(4);
    }
}
