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
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** COURTAL-200: changing my email and password while signed in, and keeping a language chosen by hand. */
@TestPropertySource(properties = "courtal.auth.sign-in-limit=20")
class AccountSettingsTest extends IntegrationTest {

    static final String PASSWORD = "a-long-enough-secret";
    static final String NEW_PASSWORD = "another-long-secret";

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

    @Autowired
    RateLimiter limiter;

    @AfterEach
    void cleanUp() throws Exception {
        jdbc.update("DELETE FROM users");
        limiter.reset();
        HTTP.send(
                HttpRequest.newBuilder(mailpit("/api/v1/messages")).DELETE().build(),
                HttpResponse.BodyHandlers.discarding());
    }

    static URI mailpit(String path) {
        return URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + path);
    }

    HttpResponse<String> call(String method, String path, String token, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(url(path))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return send(b.method(
                        method,
                        body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body))
                .build());
    }

    JsonNode body(HttpResponse<String> r, int status) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(status);
        return json.readTree(r.body());
    }

    JsonNode signUp(String email, String language) throws Exception {
        return body(
                call(
                        "POST",
                        "/api/v1/auth/sign-up",
                        null,
                        "{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\",\"language\":\"" + language
                                + "\"}"),
                201);
    }

    static String token(JsonNode session) {
        return session.get("accessToken").asString();
    }

    HttpResponse<String> signIn(String email, String password) throws Exception {
        return call(
                "POST",
                "/api/v1/auth/sign-in",
                null,
                "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}");
    }

    HttpResponse<String> refresh(JsonNode session) throws Exception {
        return call(
                "POST",
                "/api/v1/auth/refresh",
                null,
                "{\"refreshToken\":\"" + session.get("refreshToken").asString() + "\"}");
    }

    HttpResponse<String> changeEmail(String token, String email) throws Exception {
        return call("POST", "/api/v1/me/email", token, "{\"email\":\"" + email + "\"}");
    }

    HttpResponse<String> setPassword(String token, String current, String next) throws Exception {
        return call(
                "PUT",
                "/api/v1/me/password",
                token,
                current == null
                        ? "{\"newPassword\":\"" + next + "\"}"
                        : "{\"currentPassword\":\"" + current + "\",\"newPassword\":\"" + next + "\"}");
    }

    HttpResponse<String> confirm(String link) throws Exception {
        return call("POST", "/api/v1/auth/email-confirmation/confirm", null, "{\"token\":\"" + link + "\"}");
    }

    JsonNode me(String token) throws Exception {
        return body(call("GET", "/api/v1/me", token, null), 200);
    }

    void assertProblem(HttpResponse<String> r, int status, String type) {
        assertThat(body(r, status).get("type").asString())
                .as(r.body())
                .isEqualTo("https://courtal.app/problems/" + type);
    }

    void assertFieldError(HttpResponse<String> r, String field) {
        assertThat(body(r, 400).get("errors").get(0).get("field").asString())
                .as(r.body())
                .isEqualTo(field);
    }

    /** The newest email to this address with this subject; waits up to 10 seconds. */
    String emailTo(String address, String subject) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (System.nanoTime() < deadline) {
            List<String> texts = emails(address, subject);
            if (!texts.isEmpty()) {
                return texts.getFirst();
            }
            Thread.sleep(200);
        }
        throw new AssertionError("No email \"" + subject + "\" arrived for " + address);
    }

    List<String> emails(String address, String subject) throws Exception {
        JsonNode list = json.readTree(HTTP.send(
                                HttpRequest.newBuilder(mailpit("/api/v1/search?query=to:" + address))
                                        .build(),
                                HttpResponse.BodyHandlers.ofString())
                        .body())
                .get("messages");
        List<String> texts = new ArrayList<>();
        for (JsonNode summary : list) {
            if (summary.get("Subject").asString().equals(subject)) {
                texts.add(json.readTree(HTTP.send(
                                        HttpRequest.newBuilder(mailpit("/api/v1/message/"
                                                        + summary.get("ID").asString()))
                                                .build(),
                                        HttpResponse.BodyHandlers.ofString())
                                .body())
                        .get("Text")
                        .asString());
            }
        }
        return texts;
    }

    static String linkToken(String text) {
        Matcher m = Pattern.compile("https://courtal\\.test/confirm-email\\?token=(\\S+)")
                .matcher(text);
        assertThat(m.find()).as("the email contains the link").isTrue();
        return URLDecoder.decode(m.group(1), StandardCharsets.UTF_8);
    }

    /** Turns the account into one that only ever signed in with Google. */
    void onlyGoogle(String email) {
        UUID id = jdbc.queryForObject("SELECT id FROM users WHERE email = ?", UUID.class, email);
        jdbc.update("DELETE FROM user_identities WHERE user_id = ?", id);
        jdbc.update(
                "INSERT INTO user_identities (id, user_id, provider, subject, provider_email)"
                        + " VALUES (?, ?, 'google', ?, ?)",
                UUID.randomUUID(),
                id,
                "google-" + id,
                email);
        jdbc.update("UPDATE users SET email_confirmed_at = now() WHERE id = ?", id);
    }

    // ------------------------------------------------------------------ email

    @Test
    void theEmailChangesOnceTheNewAddressIsConfirmed() throws Exception {
        String token = token(signUp("ana@example.com", "en"));

        HttpResponse<String> asked = changeEmail(token, "Ana.New@Example.com");
        assertThat(asked.statusCode()).as(asked.body()).isEqualTo(202);
        assertThat(asked.body()).isEmpty();

        // Nothing changes yet, and the old address is told, without naming the new one.
        assertThat(me(token).get("email").asString()).isEqualTo("ana@example.com");
        String notice = emailTo("ana@example.com", "The email of your Courtal account is changing");
        assertThat(notice)
                .contains("If this was not you, change your password now.")
                .doesNotContain("ana.new");
        assertThat(body(signIn("ana@example.com", PASSWORD), 200)).isNotNull();

        String link = linkToken(emailTo("ana.new@example.com", "Confirm your new email for Courtal"));
        assertThat(confirm(link).statusCode()).isEqualTo(204);

        JsonNode me = me(token);
        assertThat(me.get("email").asString()).isEqualTo("ana.new@example.com");
        assertThat(me.get("emailConfirmedAt").isNull()).isFalse();
        assertThat(signIn("ana.new@example.com", PASSWORD).statusCode()).isEqualTo(200);
        assertProblem(signIn("ana@example.com", PASSWORD), 401, "invalid-credentials");
        assertProblem(confirm(link), 409, "confirmation-link-used");
        // The old address is free again.
        signUp("ana@example.com", "en");
    }

    @Test
    void anAddressAlreadyInUseIsRefusedWithoutSayingWhose() throws Exception {
        signUp("mara@example.com", "en");
        String token = token(signUp("vlad@example.com", "en"));

        HttpResponse<String> r = changeEmail(token, "Mara@example.com");

        assertProblem(r, 409, "email-taken");
        assertThat(json.readTree(r.body()).get("detail").asString())
                .isEqualTo("This email is already used. Choose another one.");
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM email_confirmation_tokens WHERE changes_email", Integer.class))
                .isZero();
        assertFieldError(changeEmail(token, "vlad@example.com"), "email");
    }

    @Test
    void anAddressTakenAfterTheLinkWasSentIsRefusedWhenItIsOpened() throws Exception {
        String token = token(signUp("dan@example.com", "en"));
        changeEmail(token, "dan.new@example.com");
        String link = linkToken(emailTo("dan.new@example.com", "Confirm your new email for Courtal"));
        signUp("dan.new@example.com", "en");

        assertProblem(confirm(link), 409, "email-taken");
        assertThat(me(token).get("email").asString()).isEqualTo("dan@example.com");
    }

    @Test
    void onlyTheNewestLinkToANewAddressWorks() throws Exception {
        String token = token(signUp("radu@example.com", "en"));
        changeEmail(token, "radu.one@example.com");
        String first = linkToken(emailTo("radu.one@example.com", "Confirm your new email for Courtal"));
        changeEmail(token, "radu.two@example.com");
        String second = linkToken(emailTo("radu.two@example.com", "Confirm your new email for Courtal"));

        assertProblem(confirm(first), 410, "confirmation-link-expired");
        assertThat(confirm(second).statusCode()).isEqualTo(204);
        assertThat(me(token).get("email").asString()).isEqualTo("radu.two@example.com");
    }

    @Test
    void theLinkExpiresAndAskingIsRateLimited() throws Exception {
        String token = token(signUp("sara@example.com", "en"));
        changeEmail(token, "sara.new@example.com");
        String link = linkToken(emailTo("sara.new@example.com", "Confirm your new email for Courtal"));
        jdbc.update("UPDATE email_confirmation_tokens SET expires_at = now() - interval '1 minute'");

        assertProblem(confirm(link), 410, "confirmation-link-expired");
        assertThat(changeEmail(token, "sara.new@example.com").statusCode()).isEqualTo(202);
        assertThat(changeEmail(token, "sara.new@example.com").statusCode()).isEqualTo(202);
        assertProblem(changeEmail(token, "sara.new@example.com"), 429, "too-many-requests");
        assertProblem(changeEmail(null, "sara.new@example.com"), 401, "unauthorized");
    }

    @Test
    void changingThePasswordStopsAChangeOfEmailSomeoneElseAskedFor() throws Exception {
        String token = token(signUp("ema@example.com", "en"));
        changeEmail(token, "thief@example.com");
        String link = linkToken(emailTo("thief@example.com", "Confirm your new email for Courtal"));

        String newToken = token(body(setPassword(token, PASSWORD, NEW_PASSWORD), 200));

        assertProblem(confirm(link), 410, "confirmation-link-expired");
        assertThat(me(newToken).get("email").asString()).isEqualTo("ema@example.com");
    }

    @Test
    void aResetLinkSentToTheOldAddressStopsWorkingOnceTheEmailChanges() throws Exception {
        String token = token(signUp("ilie@example.com", "en"));
        call("POST", "/api/v1/auth/password-reset", null, "{\"email\":\"ilie@example.com\"}");
        Matcher m = Pattern.compile("reset-password\\?token=(\\S+)")
                .matcher(emailTo("ilie@example.com", "Reset your Courtal password"));
        assertThat(m.find()).isTrue();
        changeEmail(token, "ilie.new@example.com");
        assertThat(confirm(linkToken(emailTo("ilie.new@example.com", "Confirm your new email for Courtal")))
                        .statusCode())
                .isEqualTo(204);

        assertProblem(
                call(
                        "POST",
                        "/api/v1/auth/password-reset/confirm",
                        null,
                        "{\"token\":\"" + m.group(1) + "\",\"newPassword\":\"" + NEW_PASSWORD + "\"}"),
                401,
                "invalid-token");
    }

    @Test
    void aGoogleOnlyAccountChangesItsEmailAndKeepsGoogle() throws Exception {
        String token = token(signUp("ioana@example.com", "ro"));
        onlyGoogle("ioana@example.com");

        changeEmail(token, "ioana.nou@example.com");
        assertThat(emailTo("ioana@example.com", "Adresa de email a contului tău Courtal se schimbă"))
                .startsWith("Salut, ioana,");
        String link = linkToken(emailTo("ioana.nou@example.com", "Confirmă noua adresă de email pentru Courtal"));
        assertThat(confirm(link).statusCode()).isEqualTo(204);

        JsonNode me = me(token);
        assertThat(me.get("email").asString()).isEqualTo("ioana.nou@example.com");
        assertThat(me.get("signInMethods")).hasSize(1);
        assertThat(me.get("signInMethods").get(0).asString()).isEqualTo("google");
    }

    // ------------------------------------------------------------------ password

    @Test
    void changingThePasswordNeedsTheCurrentOneAndEndsOtherSessions() throws Exception {
        JsonNode phone = signUp("mihai@example.com", "en");
        JsonNode laptop = body(signIn("mihai@example.com", PASSWORD), 200);

        assertFieldError(setPassword(token(laptop), "not-the-password", NEW_PASSWORD), "currentPassword");
        assertFieldError(setPassword(token(laptop), null, NEW_PASSWORD), "currentPassword");
        assertFieldError(setPassword(token(laptop), PASSWORD, "1234567890"), "newPassword");
        assertThat(signIn("mihai@example.com", PASSWORD).statusCode()).isEqualTo(200);

        JsonNode session = body(setPassword(token(laptop), PASSWORD, NEW_PASSWORD), 200);
        assertThat(session.get("user").get("email").asString()).isEqualTo("mihai@example.com");
        assertThat(session.get("newUser").asBoolean()).isFalse();

        assertProblem(signIn("mihai@example.com", PASSWORD), 401, "invalid-credentials");
        assertThat(signIn("mihai@example.com", NEW_PASSWORD).statusCode()).isEqualTo(200);
        // Every older session has ended; the new one goes on.
        assertProblem(refresh(phone), 401, "invalid-token");
        assertProblem(refresh(laptop), 401, "invalid-token");
        assertThat(refresh(session).statusCode()).isEqualTo(200);
        // Their access tokens too, at once and not only when they expire (COURTAL-313).
        assertProblem(call("GET", "/api/v1/me", token(phone), null), 401, "unauthorized");
        assertProblem(call("GET", "/api/v1/me", token(laptop), null), 401, "unauthorized");
        assertThat(me(token(session)).get("email").asString()).isEqualTo("mihai@example.com");
    }

    @Test
    void theWebsiteGetsItsNewSessionInCookies() throws Exception {
        String token = token(signUp("paul@example.com", "en"));

        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/me/password"))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + token)
                .PUT(HttpRequest.BodyPublishers.ofString(
                        "{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"" + NEW_PASSWORD + "\"}"))
                .build());

        assertThat(body(r, 200).has("refreshToken")
                        && !body(r, 200).get("refreshToken").isNull())
                .isFalse();
        assertThat(r.headers().allValues("Set-Cookie"))
                .anyMatch(c -> c.startsWith(SessionCookies.ACCESS + "="))
                .anyMatch(c -> c.startsWith(SessionCookies.REFRESH + "="));
    }

    @Test
    void aGoogleOnlyAccountSetsAPassword() throws Exception {
        String token = token(signUp("elena@example.com", "en"));
        onlyGoogle("elena@example.com");
        assertProblem(signIn("elena@example.com", NEW_PASSWORD), 401, "invalid-credentials");

        JsonNode session = body(setPassword(token, null, NEW_PASSWORD), 200);

        List<String> methods = new ArrayList<>();
        session.get("user").get("signInMethods").forEach(m -> methods.add(m.asString()));
        assertThat(methods).containsExactlyInAnyOrder("email", "google");
        assertThat(signIn("elena@example.com", NEW_PASSWORD).statusCode()).isEqualTo(200);
        // From now on it is a password to change, so the current one is needed.
        assertFieldError(setPassword(token(session), null, PASSWORD), "currentPassword");
    }

    @Test
    void tryingPasswordsIsRateLimited() throws Exception {
        String token = token(signUp("bogdan@example.com", "en"));
        for (int i = 0; i < 20; i++) {
            assertFieldError(setPassword(token, "a-wrong-guess-" + i, NEW_PASSWORD), "currentPassword");
        }

        // Even the right one now has to wait.
        assertProblem(setPassword(token, PASSWORD, NEW_PASSWORD), 429, "too-many-requests");
    }

    // ------------------------------------------------------------------ language

    @Test
    void aLanguageChosenByHandIsRemembered() throws Exception {
        String token = token(signUp("matei@example.com", "en"));
        assertThat(me(token).get("languageSetByHand").asBoolean()).isFalse();

        JsonNode me = body(call("PATCH", "/api/v1/me", token, "{\"language\":\"ro\",\"languageSetByHand\":true}"), 200);
        assertThat(me.get("language").asString()).isEqualTo("ro");
        assertThat(me.get("languageSetByHand").asBoolean()).isTrue();

        // It stays with the account: another change, and a new sign-in on another device.
        body(call("PATCH", "/api/v1/me", token, "{\"firstName\":\"Matei\"}"), 200);
        JsonNode user = body(signIn("matei@example.com", PASSWORD), 200).get("user");
        assertThat(user.get("languageSetByHand").asBoolean()).isTrue();
        assertThat(user.get("language").asString()).isEqualTo("ro");

        me = body(call("PATCH", "/api/v1/me", token, "{\"languageSetByHand\":false}"), 200);
        assertThat(me.get("languageSetByHand").asBoolean()).isFalse();
    }
}
