package app.courtal.auth;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.convention.TestBean;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Google sign-in with ID tokens signed by a test key, standing in for Google's keys. */
@TestPropertySource(properties = "courtal.auth.google-client-ids=courtal-web.apps.googleusercontent.com")
class GoogleSignInTest extends IntegrationTest {

    static final String CLIENT_ID = "courtal-web.apps.googleusercontent.com";
    static final KeyPair GOOGLE_KEYS = rsa();
    static final KeyPair OTHER_KEYS = rsa();

    @TestBean
    GoogleTokenDecoder googleTokenDecoder;

    static GoogleTokenDecoder googleTokenDecoder() {
        NimbusJwtDecoder nimbus = NimbusJwtDecoder.withPublicKey((RSAPublicKey) GOOGLE_KEYS.getPublic())
                .build();
        return nimbus::decode;
    }

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM users");
    }

    static KeyPair rsa() {
        try {
            KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
            gen.initialize(2048);
            return gen.generateKeyPair();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static String token(KeyPair keys, Map<String, Object> overrides) throws Exception {
        JWTClaimsSet.Builder claims = new JWTClaimsSet.Builder()
                .issuer("https://accounts.google.com")
                .audience(CLIENT_ID)
                .subject("google-sub-1001")
                .claim("email", "ioana.m@example.com")
                .claim("email_verified", true)
                .claim("given_name", "Ioana")
                .claim("family_name", "Marin")
                .issueTime(new Date())
                .expirationTime(Date.from(Instant.now().plusSeconds(600)));
        overrides.forEach(claims::claim);
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), claims.build());
        jwt.sign(new RSASSASigner(keys.getPrivate()));
        return jwt.serialize();
    }

    HttpResponse<String> google(String idToken) throws Exception {
        return send(HttpRequest.newBuilder(url("/api/v1/auth/google"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .header("Accept-Language", "ro")
                .POST(HttpRequest.BodyPublishers.ofString("{\"idToken\":\"" + idToken + "\"}"))
                .build());
    }

    JsonNode body(HttpResponse<String> response) {
        return json.readTree(response.body());
    }

    @Test
    void aNewGoogleUserGetsAnAccountNamedAfterTheirProfile() throws Exception {
        HttpResponse<String> response = google(token(GOOGLE_KEYS, Map.of()));

        assertThat(response.statusCode()).isEqualTo(200);
        JsonNode session = body(response);
        assertThat(session.get("newUser").asBoolean()).isTrue();
        assertThat(session.get("accessToken").asString()).isNotBlank();
        JsonNode user = session.get("user");
        assertThat(user.get("firstName").asString()).isEqualTo("Ioana");
        assertThat(user.get("lastName").asString()).isEqualTo("Marin");
        assertThat(user.get("email").asString()).isEqualTo("ioana.m@example.com");
        assertThat(user.get("language").asString()).isEqualTo("ro");
        assertThat(user.get("signInMethods").get(0).asString()).isEqualTo("google");
        // Google has verified the email, so it counts as confirmed from the start.
        assertThat(user.get("emailConfirmedAt").isNull()).isFalse();

        // The same Google user again signs in to the same account.
        JsonNode again = body(google(token(GOOGLE_KEYS, Map.of())));
        assertThat(again.get("newUser").asBoolean()).isFalse();
        assertThat(again.get("user").get("id").asString())
                .isEqualTo(user.get("id").asString());
    }

    HttpResponse<String> signUp(String email) throws Exception {
        return send(HttpRequest.newBuilder(url("/api/v1/auth/sign-up"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString(
                        "{\"email\":\"" + email + "\",\"password\":\"a-long-enough-secret\"}"))
                .build());
    }

    @Test
    void anExistingEmailAccountWithAConfirmedEmailGetsGoogleLinked() throws Exception {
        String userId =
                body(signUp("IOANA.M@example.com")).get("user").get("id").asString();
        jdbc.update("UPDATE users SET email_confirmed_at = now() WHERE id = ?::uuid", userId);

        JsonNode session = body(google(token(GOOGLE_KEYS, Map.of())));

        assertThat(session.get("newUser").asBoolean()).isFalse();
        assertThat(session.get("user").get("id").asString()).isEqualTo(userId);
        assertThat(session.get("user").get("signInMethods"))
                .extracting(JsonNode::asString)
                .containsExactly("email", "google");
        // The name the person had stays; Google does not overwrite it.
        assertThat(session.get("user").get("firstName").asString()).isEqualTo("ioana.m");
    }

    @Test
    void anAccountWhoseEmailIsNotConfirmedIsNotLinked() throws Exception {
        String userId =
                body(signUp("ioana.m@example.com")).get("user").get("id").asString();

        HttpResponse<String> response = google(token(GOOGLE_KEYS, Map.of()));

        assertThat(response.statusCode()).as(response.body()).isEqualTo(409);
        JsonNode problem = body(response);
        assertThat(problem.get("type").asString()).isEqualTo("https://courtal.app/problems/email-not-confirmed");
        assertThat(problem.get("title").asString()).isEqualTo("Confirm your email first");
        assertThat(problem.get("detail").asString())
                .isEqualTo("An account with this email exists, but the email is not confirmed yet. Open the link we"
                        + " sent you, or reset your password, then sign in with Google again.");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_identities WHERE provider = 'google'", Integer.class))
                .isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users", Integer.class))
                .isEqualTo(1);

        // Once the email is confirmed, Google sign-in links as before.
        jdbc.update("UPDATE users SET email_confirmed_at = now() WHERE id = ?::uuid", userId);
        JsonNode session = body(google(token(GOOGLE_KEYS, Map.of())));
        assertThat(session.get("user").get("id").asString()).isEqualTo(userId);
        assertThat(session.get("user").get("signInMethods"))
                .extracting(JsonNode::asString)
                .containsExactly("email", "google");
    }

    @Test
    void signingInWithALinkedGoogleAccountConfirmsTheSameEmail() throws Exception {
        String userId =
                body(google(token(GOOGLE_KEYS, Map.of()))).get("user").get("id").asString();
        // An account from before COURTAL-167 starts unconfirmed.
        jdbc.update("UPDATE users SET email_confirmed_at = NULL");

        JsonNode user = body(google(token(GOOGLE_KEYS, Map.of()))).get("user");

        assertThat(user.get("id").asString()).isEqualTo(userId);
        assertThat(user.get("emailConfirmedAt").isNull()).isFalse();
    }

    @Test
    void anUnverifiedGoogleEmailDoesNotTakeOverAnAccount() throws Exception {
        signUp("ioana.m@example.com");

        HttpResponse<String> response = google(token(GOOGLE_KEYS, Map.of("email_verified", false)));

        assertThat(response.statusCode()).isEqualTo(409);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_identities WHERE provider = 'google'", Integer.class))
                .isZero();
    }

    @Test
    void invalidTokensAreRefused() throws Exception {
        String[] bad = {
            "not-a-jwt",
            token(OTHER_KEYS, Map.of()), // signed by someone else
            token(GOOGLE_KEYS, Map.of("aud", "another-app.apps.googleusercontent.com")),
            token(GOOGLE_KEYS, Map.of("iss", "https://evil.example.com")),
            token(GOOGLE_KEYS, Map.of("exp", Date.from(Instant.now().minusSeconds(3600)))),
        };
        for (String idToken : bad) {
            HttpResponse<String> response = google(idToken);
            assertThat(response.statusCode()).as(idToken).isEqualTo(401);
            assertThat(body(response).get("type").asString()).isEqualTo("https://courtal.app/problems/invalid-token");
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users", Integer.class))
                .isZero();
    }
}
