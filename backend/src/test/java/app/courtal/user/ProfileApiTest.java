package app.courtal.user;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** {@code /api/v1/me}: read, change, sports and deletion, with a bearer token like the apps. */
class ProfileApiTest extends IntegrationTest {

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    String token;
    String refreshToken;
    String userId;

    @BeforeEach
    void signUp() throws Exception {
        JsonNode session = json.readTree(send(HttpRequest.newBuilder(url("/api/v1/auth/sign-up"))
                        .header("Content-Type", "application/json")
                        .header("Courtal-Session", "body")
                        .POST(HttpRequest.BodyPublishers.ofString(
                                "{\"email\":\"andrei.pop@example.com\",\"password\":\"a-long-enough-secret\"}"))
                        .build())
                .body());
        token = session.get("accessToken").asString();
        refreshToken = session.get("refreshToken").asString();
        userId = session.get("user").get("id").asString();
    }

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM users");
    }

    HttpResponse<String> call(String method, String path, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(url(path)).header("Authorization", "Bearer " + token);
        if (body != null) {
            b.header("Content-Type", "application/json");
        }
        return send(b.method(
                        method,
                        body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body))
                .build());
    }

    JsonNode ok(HttpResponse<String> response) {
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        return json.readTree(response.body());
    }

    void assertFieldError(HttpResponse<String> response, String field) {
        assertThat(response.statusCode()).as(response.body()).isEqualTo(400);
        assertThat(json.readTree(response.body())
                        .get("errors")
                        .get(0)
                        .get("field")
                        .asString())
                .isEqualTo(field);
    }

    @Test
    void linkingWhatsAppIsUnavailableWithoutABotNumber() throws Exception {
        HttpResponse<String> r = call("POST", "/api/v1/me/whatsapp/link", null);
        assertThat(r.statusCode()).isEqualTo(503);
        assertThat(r.body()).contains("whatsapp-unavailable");
        var mine = ok(call("GET", "/api/v1/me/whatsapp", null));
        assertThat(mine.get("linkedAt").isNull()).isTrue();
        assertThat(mine.get("available").asBoolean()).isFalse();
    }

    /** COURTAL-400: a whole name typed as the first name. */
    @Test
    void onlyTheFirstWordOfANameIsTheFirstName() throws Exception {
        JsonNode me = ok(call("PATCH", "/api/v1/me", "{\"firstName\":\"Dan Marinescu\"}"));
        assertThat(me.get("firstName").asString()).isEqualTo("Dan");
        assertThat(me.get("lastName").asString()).isEqualTo("Marinescu");
        me = ok(call("PATCH", "/api/v1/me", "{\"firstName\":\"Dan Popescu\"}"));
        assertThat(me.get("firstName").asString()).isEqualTo("Dan");
        assertThat(me.get("lastName").asString()).as("the one they have").isEqualTo("Marinescu");
    }

    /** COURTAL-400: a whole name typed as the first name. */
    @Test
    void onlyTheFirstWordOfANameIsTheFirstName() throws Exception {
        JsonNode me = ok(call("PATCH", "/api/v1/me", "{\"firstName\":\"Dan Marinescu\"}"));
        assertThat(me.get("firstName").asString()).isEqualTo("Dan");
        assertThat(me.get("lastName").asString()).isEqualTo("Marinescu");
        me = ok(call("PATCH", "/api/v1/me", "{\"firstName\":\"Dan Popescu\"}"));
        assertThat(me.get("firstName").asString()).isEqualTo("Dan");
        assertThat(me.get("lastName").asString()).as("the one they have").isEqualTo("Marinescu");
    }

    @Test
    void aNameWithContactDetailsIsRefused() throws Exception {
        for (String name : new String[] {"0722 123 456", "tom@gmail.com", "wa.me/40722123456", "Tom +40 722 123 456"}) {
            assertFieldError(call("PATCH", "/api/v1/me", "{\"firstName\":\"" + name + "\"}"), "firstName");
            assertFieldError(call("PATCH", "/api/v1/me", "{\"lastName\":\"" + name + "\"}"), "lastName");
        }
        for (String name : new String[] {"Ana-Maria", "Ștefan 2", "J.P.", "Andrei P."}) {
            assertThat(ok(call("PATCH", "/api/v1/me", "{\"firstName\":\"" + name + "\"}"))
                            .get("firstName")
                            .asString())
                    .isEqualTo(name);
        }
    }

    @Test
    void readsTheSignedInUser() throws Exception {
        JsonNode me = ok(call("GET", "/api/v1/me", null));

        assertThat(me.get("id").asString()).isEqualTo(userId);
        assertThat(me.get("firstName").asString()).isEqualTo("Andrei");
        assertThat(me.get("cityId").asString()).isEqualTo("cluj");
        assertThat(me.get("mainSport").asString()).isEqualTo("all");
        assertThat(me.get("sports")).isEmpty();
    }

    @Test
    void changesOnlyTheFieldsSent() throws Exception {
        JsonNode me = ok(call(
                "PATCH",
                "/api/v1/me",
                "{\"firstName\":\" Andrei \",\"lastName\":\"Pop\",\"cityId\":\"buc\",\"mainSport\":\"football\","
                        + "\"language\":\"ro\"}"));
        assertThat(me.get("firstName").asString()).isEqualTo("Andrei");
        assertThat(me.get("lastName").asString()).isEqualTo("Pop");
        assertThat(me.get("cityId").asString()).isEqualTo("buc");
        assertThat(me.get("mainSport").asString()).isEqualTo("football");
        assertThat(me.get("language").asString()).isEqualTo("ro");

        JsonNode cleared = ok(call("PATCH", "/api/v1/me", "{\"lastName\":\"\",\"mainSport\":\"all\"}"));
        assertThat(cleared.get("lastName").isNull()).isTrue();
        assertThat(cleared.get("mainSport").asString()).isEqualTo("all");
        assertThat(cleared.get("firstName").asString()).isEqualTo("Andrei");
        assertThat(cleared.get("cityId").asString()).isEqualTo("buc");
    }

    /** Photos are uploaded, never loaded from an address someone typed (COURTAL-204). */
    @Test
    void anAddressIsNotAcceptedAsPhoto() throws Exception {
        call("PATCH", "/api/v1/me", "{\"firstName\":\"Andrei\",\"avatarUrl\":\"https://cdn.example.com/a.jpg\"}");
        assertThat(ok(call("GET", "/api/v1/me", null)).get("avatarUrl").isNull())
                .isTrue();
    }

    @Test
    void refusesValuesOutsideTheReferenceData() throws Exception {
        assertFieldError(call("PATCH", "/api/v1/me", "{\"cityId\":\"paris\"}"), "cityId");
        assertFieldError(call("PATCH", "/api/v1/me", "{\"mainSport\":\"chess\"}"), "mainSport");
        assertFieldError(call("PATCH", "/api/v1/me", "{\"firstName\":\"   \"}"), "firstName");
        assertThat(call("PATCH", "/api/v1/me", "{\"language\":\"fr\"}").statusCode())
                .isEqualTo(400);
    }

    @Test
    void setsSportsWithOptionalLevelAndPosition() throws Exception {
        JsonNode me = ok(call(
                "PUT",
                "/api/v1/me/sports",
                "{\"sports\":[{\"sportId\":\"football\",\"levelId\":\"int\",\"preferredPositionId\":\"def\"},"
                        + "{\"sportId\":\"padel\",\"levelId\":null,\"preferredPositionId\":null}]}"));
        assertThat(me.get("sports")).hasSize(2);
        assertThat(me.get("sports").get(0).get("sportId").asString()).isEqualTo("football");
        assertThat(me.get("sports").get(0).get("levelId").asString()).isEqualTo("int");
        assertThat(me.get("sports").get(1).get("levelId").isNull()).isTrue();

        // The whole list is replaced: padel goes, tennis comes, football changes level.
        JsonNode replaced = ok(call(
                "PUT",
                "/api/v1/me/sports",
                "{\"sports\":[{\"sportId\":\"football\",\"levelId\":\"adv\",\"preferredPositionId\":null},"
                        + "{\"sportId\":\"tennis\",\"levelId\":\"beg\",\"preferredPositionId\":null}]}"));
        assertThat(replaced.get("sports")).hasSize(2);
        assertThat(replaced.get("sports").findValuesAsString("sportId"))
                .containsExactlyInAnyOrder("football", "tennis");
        assertThat(jdbc.queryForObject("SELECT level_id FROM sport_profiles WHERE sport_id = 'football'", String.class))
                .isEqualTo("adv");

        assertThat(ok(call("PUT", "/api/v1/me/sports", "{\"sports\":[]}")).get("sports"))
                .isEmpty();
    }

    @Test
    void refusesUnknownSportsLevelsAndPositions() throws Exception {
        assertFieldError(
                call(
                        "PUT",
                        "/api/v1/me/sports",
                        "{\"sports\":[{\"sportId\":\"chess\",\"levelId\":null," + "\"preferredPositionId\":null}]}"),
                "sports[0].sportId");
        assertFieldError(
                call(
                        "PUT",
                        "/api/v1/me/sports",
                        "{\"sports\":[{\"sportId\":\"football\",\"levelId\":null,"
                                + "\"preferredPositionId\":null},{\"sportId\":\"football\",\"levelId\":null,"
                                + "\"preferredPositionId\":null}]}"),
                "sports[1].sportId");
        assertFieldError(
                call(
                        "PUT",
                        "/api/v1/me/sports",
                        "{\"sports\":[{\"sportId\":\"football\",\"levelId\":null,"
                                + "\"preferredPositionId\":\"setter\"}]}"),
                "sports[0].preferredPositionId");
        assertThat(call(
                                "PUT",
                                "/api/v1/me/sports",
                                "{\"sports\":[{\"sportId\":\"football\",\"levelId\":\"expert\","
                                        + "\"preferredPositionId\":null}]}")
                        .statusCode())
                .isEqualTo(400);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sport_profiles", Integer.class))
                .isZero();
    }

    @Test
    void deletingTheAccountNeedsConfirmationAndRemovesEverything() throws Exception {
        call(
                "PUT",
                "/api/v1/me/sports",
                "{\"sports\":[{\"sportId\":\"tennis\",\"levelId\":null," + "\"preferredPositionId\":null}]}");

        assertThat(call("DELETE", "/api/v1/me", null).statusCode()).isEqualTo(400);
        assertFieldError(call("DELETE", "/api/v1/me?confirm=false", null), "confirm");

        HttpResponse<String> deleted = call("DELETE", "/api/v1/me?confirm=true", null);
        assertThat(deleted.statusCode()).isEqualTo(204);
        assertThat(deleted.headers().allValues("Set-Cookie"))
                .anySatisfy(c -> assertThat(c).startsWith("courtal_session=;").contains("Max-Age=0"));

        for (String table : new String[] {"users", "user_identities", "sport_profiles"}) {
            assertThat(jdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class))
                    .as(table)
                    .isZero();
        }
        // The token is still well signed, but the account is gone.
        assertThat(call("GET", "/api/v1/me", null).statusCode()).isEqualTo(401);
        HttpResponse<String> refresh = send(HttpRequest.newBuilder(url("/api/v1/auth/refresh"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString("{\"refreshToken\":\"" + refreshToken + "\"}"))
                .build());
        assertThat(refresh.statusCode()).isEqualTo(401);
    }

    @Test
    void needsASignedInUser() throws Exception {
        HttpResponse<String> response =
                send(HttpRequest.newBuilder(url("/api/v1/me")).GET().build());
        assertThat(response.statusCode()).isEqualTo(401);
    }
}
