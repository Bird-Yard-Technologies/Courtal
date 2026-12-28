package app.courtal.auth;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Email sign-up and sign-in end to end, in both session modes. */
class AuthTest extends IntegrationTest {

    static final String PASSWORD = "a-long-enough-secret";

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM users");
    }

    // ---------- a tiny browser: keeps cookies and sends the CSRF header, like the website ----------

    class Browser {
        final Map<String, String> cookies = new HashMap<>();

        HttpResponse<String> get(String path) throws Exception {
            return remember(send(builder(path).GET().build()));
        }

        HttpResponse<String> post(String path, String body) throws Exception {
            HttpRequest.Builder b = builder(path).header("Content-Type", "application/json");
            if (cookies.containsKey("XSRF-TOKEN")) {
                b.header("X-XSRF-TOKEN", cookies.get("XSRF-TOKEN"));
            }
            return remember(
                    send(b.POST(HttpRequest.BodyPublishers.ofString(body)).build()));
        }

        HttpRequest.Builder builder(String path) {
            HttpRequest.Builder b = HttpRequest.newBuilder(url(path));
            if (!cookies.isEmpty()) {
                b.header(
                        "Cookie",
                        String.join(
                                "; ",
                                cookies.entrySet().stream()
                                        .map(e -> e.getKey() + "=" + e.getValue())
                                        .toList()));
            }
            return b;
        }

        HttpResponse<String> remember(HttpResponse<String> response) {
            for (String setCookie : response.headers().allValues("Set-Cookie")) {
                String pair = setCookie.split(";", 2)[0];
                String name = pair.substring(0, pair.indexOf('='));
                String value = pair.substring(pair.indexOf('=') + 1);
                if (value.isEmpty() || setCookie.contains("Max-Age=0")) {
                    cookies.remove(name);
                } else {
                    cookies.put(name, value);
                }
            }
            return response;
        }
    }

    // ---------- an app: tokens in the body, bearer header ----------

    HttpResponse<String> appPost(String path, String body) throws Exception {
        return send(HttpRequest.newBuilder(url(path))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build());
    }

    HttpResponse<String> bearerGet(String path, String token) throws Exception {
        return send(HttpRequest.newBuilder(url(path))
                .header("Authorization", "Bearer " + token)
                .GET()
                .build());
    }

    JsonNode body(HttpResponse<String> response) {
        return json.readTree(response.body());
    }

    static String credentials(String email, String password) {
        return "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}";
    }

    // ---------- website (cookies) ----------

    @Test
    void websiteSignsUpAndIsSignedInWithHttpOnlyCookies() throws Exception {
        Browser browser = new Browser();
        assertThat(browser.get("/api/v1/auth/csrf").statusCode()).isEqualTo(204);
        assertThat(browser.cookies).containsKey("XSRF-TOKEN");

        HttpResponse<String> response =
                browser.post("/api/v1/auth/sign-up", credentials("Andrei.Pop@Example.com", PASSWORD));

        assertThat(response.statusCode()).isEqualTo(201);
        List<String> setCookies = response.headers().allValues("Set-Cookie");
        assertThat(setCookies)
                .anySatisfy(c -> assertThat(c)
                        .startsWith("courtal_session=")
                        .contains("HttpOnly")
                        .contains("SameSite=Lax")
                        .contains("Path=/"));
        assertThat(setCookies)
                .anySatisfy(c -> assertThat(c)
                        .startsWith("courtal_refresh=")
                        .contains("HttpOnly")
                        .contains("Path=/api/v1/auth"));
        JsonNode session = body(response);
        assertThat(session.get("newUser").asBoolean()).isTrue();
        // Cookie delivery: no token in the body, so scripts on the page never see one.
        assertThat(session.path("accessToken").isNull()
                        || session.path("accessToken").isMissingNode())
                .isTrue();
        assertThat(session.path("refreshToken").isNull()
                        || session.path("refreshToken").isMissingNode())
                .isTrue();
        JsonNode user = session.get("user");
        assertThat(user.get("email").asString()).isEqualTo("andrei.pop@example.com");
        assertThat(user.get("firstName").asString()).isEqualTo("Andrei"); // decision D3, without the last name
        assertThat(user.get("mainSport").asString()).isEqualTo("all");
        assertThat(user.get("sports")).isEmpty();
        assertThat(user.get("signInMethods").get(0).asString()).isEqualTo("email");

        HttpResponse<String> whoAmI = browser.get("/api/v1/test/whoami");
        assertThat(whoAmI.statusCode()).isEqualTo(200);
        assertThat(body(whoAmI).get("userId").asString())
                .isEqualTo(user.get("id").asString());
    }

    @Test
    void websiteRequestsThatChangeDataNeedTheCsrfToken() throws Exception {
        Browser browser = new Browser();
        HttpResponse<String> response = browser.post("/api/v1/auth/sign-up", credentials("ana@example.com", PASSWORD));

        assertThat(response.statusCode()).isEqualTo(403);
        assertThat(response.headers().firstValue("Content-Type"))
                .hasValueSatisfying(ct -> assertThat(ct).startsWith("application/problem+json"));
    }

    /** The session cookie alone is not enough once signed in either (COURTAL-312). */
    @Test
    void signedInWebsiteRequestsThatChangeDataNeedTheCsrfToken() throws Exception {
        Browser browser = new Browser();
        browser.get("/api/v1/auth/csrf");
        browser.post("/api/v1/auth/sign-up", credentials("ana@example.com", PASSWORD));
        String token = browser.cookies.get("XSRF-TOKEN");

        for (String sent : java.util.Arrays.asList(null, "wrong")) {
            HttpRequest.Builder b = browser.builder("/api/v1/me").header("Content-Type", "application/json");
            if (sent != null) {
                b.header("X-XSRF-TOKEN", sent);
            }
            HttpResponse<String> refused =
                    send(b.method("PATCH", HttpRequest.BodyPublishers.ofString("{\"firstName\":\"Mallory\"}"))
                            .build());
            assertThat(refused.statusCode()).as("token: %s", sent).isEqualTo(403);
            assertThat(body(refused).path("type").asString()).endsWith("/forbidden");
        }
        assertThat(body(browser.get("/api/v1/me")).path("firstName").asString()).isEqualTo("Ana");

        HttpResponse<String> accepted = send(browser.builder("/api/v1/me")
                .header("Content-Type", "application/json")
                .header("X-XSRF-TOKEN", token)
                .method("PATCH", HttpRequest.BodyPublishers.ofString("{\"firstName\":\"Ana\"}"))
                .build());
        assertThat(accepted.statusCode()).as(accepted.body()).isEqualTo(200);
        assertThat(body(accepted).path("firstName").asString()).isEqualTo("Ana");
    }

    @Test
    void languageComesFromTheBodyOrTheBrowser() throws Exception {
        HttpResponse<String> romanian = send(HttpRequest.newBuilder(url("/api/v1/auth/sign-up"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .header("Accept-Language", "ro-RO,ro;q=0.9,en;q=0.8")
                .POST(HttpRequest.BodyPublishers.ofString(credentials("ioana@example.com", PASSWORD)))
                .build());
        assertThat(body(romanian).get("user").get("language").asString()).isEqualTo("ro");

        HttpResponse<String> english = appPost(
                "/api/v1/auth/sign-up",
                "{\"email\":\"mihai@example.com\",\"password\":\"" + PASSWORD + "\",\"language\":\"en\"}");
        assertThat(body(english).get("user").get("language").asString()).isEqualTo("en");
    }

    @Test
    void websiteRefreshesWithTheCookieAndSignsOut() throws Exception {
        Browser browser = new Browser();
        browser.get("/api/v1/auth/csrf");
        browser.post("/api/v1/auth/sign-up", credentials("ana@example.com", PASSWORD));
        String firstRefresh = browser.cookies.get("courtal_refresh");

        HttpResponse<String> refreshed = browser.post("/api/v1/auth/refresh", "");
        assertThat(refreshed.statusCode()).isEqualTo(200);
        assertThat(browser.cookies.get("courtal_refresh")).isNotEqualTo(firstRefresh);
        assertThat(browser.get("/api/v1/test/whoami").statusCode()).isEqualTo(200);

        HttpResponse<String> signedOut = browser.post("/api/v1/auth/sign-out", "");
        assertThat(signedOut.statusCode()).isEqualTo(204);
        assertThat(browser.cookies).doesNotContainKeys("courtal_session", "courtal_refresh");
        assertThat(browser.get("/api/v1/test/whoami").statusCode()).isEqualTo(401);
    }

    // ---------- apps (bearer) ----------

    @Test
    void appSignsInAndUsesTheBearerToken() throws Exception {
        appPost("/api/v1/auth/sign-up", credentials("ana@example.com", PASSWORD));

        HttpResponse<String> response = appPost("/api/v1/auth/sign-in", credentials("ANA@example.com", PASSWORD));

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().allValues("Set-Cookie")).isEmpty();
        JsonNode session = body(response);
        assertThat(session.get("newUser").asBoolean()).isFalse();
        assertThat(session.get("accessToken").asString()).isNotBlank();
        assertThat(session.get("refreshToken").asString()).startsWith("rt_");
        assertThat(bearerGet("/api/v1/test/whoami", session.get("accessToken").asString())
                        .statusCode())
                .isEqualTo(200);
    }

    @Test
    void reusingAnOldRefreshTokenFailsAndEndsThatSession() throws Exception {
        JsonNode first = body(appPost("/api/v1/auth/sign-up", credentials("ana@example.com", PASSWORD)));
        String oldToken = first.get("refreshToken").asString();

        JsonNode second = body(appPost("/api/v1/auth/refresh", "{\"refreshToken\":\"" + oldToken + "\"}"));
        String newToken = second.get("refreshToken").asString();
        assertThat(newToken).isNotEqualTo(oldToken);

        HttpResponse<String> reuse = appPost("/api/v1/auth/refresh", "{\"refreshToken\":\"" + oldToken + "\"}");
        assertThat(reuse.statusCode()).isEqualTo(401);
        assertThat(body(reuse).get("type").asString()).isEqualTo("https://courtal.app/problems/invalid-token");

        // The thief's reuse revoked the whole family, so the newest token stops working too.
        assertThat(appPost("/api/v1/auth/refresh", "{\"refreshToken\":\"" + newToken + "\"}")
                        .statusCode())
                .isEqualTo(401);
    }

    @Test
    void signOutRevokesTheRefreshToken() throws Exception {
        String token = body(appPost("/api/v1/auth/sign-up", credentials("ana@example.com", PASSWORD)))
                .get("refreshToken")
                .asString();

        assertThat(appPost("/api/v1/auth/sign-out", "{\"refreshToken\":\"" + token + "\"}")
                        .statusCode())
                .isEqualTo(204);
        assertThat(appPost("/api/v1/auth/refresh", "{\"refreshToken\":\"" + token + "\"}")
                        .statusCode())
                .isEqualTo(401);
    }

    // ---------- failures ----------

    @Test
    void aWrongPasswordAndAnUnknownEmailGetTheSameAnswer() throws Exception {
        appPost("/api/v1/auth/sign-up", credentials("ana@example.com", PASSWORD));

        HttpResponse<String> wrongPassword =
                appPost("/api/v1/auth/sign-in", credentials("ana@example.com", "not-the-password"));
        HttpResponse<String> unknownEmail =
                appPost("/api/v1/auth/sign-in", credentials("nobody@example.com", PASSWORD));

        assertThat(wrongPassword.statusCode()).isEqualTo(401);
        assertThat(unknownEmail.statusCode()).isEqualTo(401);
        assertThat(wrongPassword.body()).isEqualTo(unknownEmail.body());
        assertThat(body(wrongPassword).get("type").asString())
                .isEqualTo("https://courtal.app/problems/invalid-credentials");
    }

    @Test
    void anEmailCanSignUpOnce() throws Exception {
        appPost("/api/v1/auth/sign-up", credentials("ana@example.com", PASSWORD));

        HttpResponse<String> again = appPost("/api/v1/auth/sign-up", credentials("Ana@Example.com", PASSWORD));

        assertThat(again.statusCode()).isEqualTo(409);
        assertThat(body(again).get("type").asString()).isEqualTo("https://courtal.app/problems/email-taken");
    }

    @Test
    void weakPasswordsAreRefusedOnThePasswordField() throws Exception {
        for (String weak : List.of("short", "password123", "1234567890", "aaaaaaaaaaaa", "ana.popescu-2026")) {
            HttpResponse<String> response =
                    appPost("/api/v1/auth/sign-up", credentials("ana.popescu@example.com", weak));
            assertThat(response.statusCode()).as(weak).isEqualTo(400);
            JsonNode error = body(response).get("errors").get(0);
            assertThat(error.get("field").asString()).as(weak).isEqualTo("password");
        }
    }

    @Test
    void passwordsAreStoredAsArgon2idHashes() throws Exception {
        appPost("/api/v1/auth/sign-up", credentials("ana@example.com", PASSWORD));

        String hash = jdbc.queryForObject(
                "SELECT password_hash FROM user_identities WHERE subject = 'ana@example.com'", String.class);
        assertThat(hash).startsWith("$argon2id$").doesNotContain(PASSWORD);
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM refresh_tokens WHERE token_hash LIKE 'rt_%'", Integer.class))
                .as("refresh tokens are stored hashed")
                .isZero();
    }

    @Test
    void protectedEndpointsRejectMissingOrBadTokens() throws Exception {
        HttpResponse<String> none =
                send(HttpRequest.newBuilder(url("/api/v1/test/whoami")).GET().build());
        assertThat(none.statusCode()).isEqualTo(401);
        assertThat(body(none).get("type").asString()).isEqualTo("https://courtal.app/problems/unauthorized");

        assertThat(bearerGet("/api/v1/test/whoami", "not-a-token").statusCode()).isEqualTo(401);
        assertThat(bearerGet("/api/v1/test/whoami", tamperedToken()).statusCode())
                .isEqualTo(401);
    }

    @Test
    void notYetBuiltSignInMethodsSaySo() throws Exception {
        HttpResponse<String> google = appPost("/api/v1/auth/google", "{\"idToken\":\"x\"}");
        assertThat(google.statusCode()).isEqualTo(501);
    }

    private String tamperedToken() throws Exception {
        String token = body(appPost("/api/v1/auth/sign-up", credentials("eve@example.com", PASSWORD)))
                .get("accessToken")
                .asString();
        String[] parts = token.split("\\.");
        return parts[0] + "." + parts[1] + "." + new StringBuilder(parts[2]).reverse();
    }

    /** COURTAL-393. */
    @Test
    void theNameSomebodyGivesIsTheirs() throws Exception {
        String given =
                "{\"firstName\":\" Ion \",\"email\":\"popescu.ion@example.com\",\"password\":\"" + PASSWORD + "\"}";
        assertThat(body(appPost("/api/v1/auth/sign-up", given))
                        .path("user")
                        .path("firstName")
                        .asString())
                .isEqualTo("Ion");
        // A last name typed with it is not shown to other players (COURTAL-400).
        JsonNode whole = body(appPost(
                        "/api/v1/auth/sign-up",
                        "{\"firstName\":\"Dan Marinescu\",\"email\":\"dan@example.com\",\"password\":\"" + PASSWORD
                                + "\"}"))
                .path("user");
        assertThat(whole.path("firstName").asString()).isEqualTo("Dan");
        assertThat(whole.path("lastName").asString()).isEqualTo("Marinescu");
        HttpResponse<String> phone = appPost(
                "/api/v1/auth/sign-up",
                "{\"firstName\":\"0722123456\",\"email\":\"mara@example.com\",\"password\":\"" + PASSWORD + "\"}");
        assertThat(phone.statusCode()).isEqualTo(400);
        assertThat(phone.body()).contains("firstName");
    }

    /** The name other players see is never a phone number or a last name from the email (COURTAL-318, COURTAL-343). */
    @Test
    void onlyTheFirstWordOfTheEmailBecomesTheName() {
        assertThat(AuthService.nameFrom("0722123456@example.com", app.courtal.user.Language.ro))
                .isEqualTo("Jucător");
        assertThat(AuthService.nameFrom("40722.123.456@example.com", app.courtal.user.Language.en))
                .isEqualTo("Player");
        assertThat(AuthService.nameFrom("andrei.pop1990@example.com", app.courtal.user.Language.ro))
                .isEqualTo("Andrei");
        assertThat(AuthService.nameFrom("2ion_popescu+tenis@example.com", app.courtal.user.Language.ro))
                .isEqualTo("Ion");
    }
}
