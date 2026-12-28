package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.auth.PasswordResetService;
import app.courtal.game.GameTestSupport;
import java.net.URLDecoder;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Management accounts (COURTAL-234): the Courtal team adds a venue and its admin, the admin chooses a password with
 * the invitation and sees only their venue; players, removed admins and other people get nothing.
 */
class ManagementAccountsTest extends GameTestSupport {

    @Autowired
    PasswordResetService passwords;

    @DynamicPropertySource
    static void team(DynamicPropertyRegistry registry) {
        registry.add("courtal.team.emails", () -> "tudor@example.com");
        registry.add("courtal.management-url", () -> "https://management.courtal.test/");
        registry.add("courtal.whatsapp.display-number", () -> "+1 555 196 7102");
    }

    private static String slug() {
        return "baza-" + UUID.randomUUID().toString().substring(0, 8);
    }

    private ObjectNode venue(String slug, String email) {
        ObjectNode in =
                json.createObjectNode().put("name", "Baza Sportivă Test").put("slug", slug);
        in.putObject("admin").put("firstName", "Mihai").put("email", email);
        return in;
    }

    private JsonNode addVenue(Person team, String slug, String email) throws Exception {
        HttpResponse<String> r = call(team.token(), "POST", "/api/v1/management/venues", venue(slug, email));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }

    /** What the invitation link holds: a token for the password page. */
    private String invitationToken(UUID userId, Duration validity) {
        String url = passwords.passwordLink(userId, validity).url();
        assertThat(url).startsWith("https://management.courtal.test/reset-password?token=");
        return URLDecoder.decode(url.substring(url.indexOf("token=") + 6), StandardCharsets.UTF_8);
    }

    private HttpResponse<String> choosePassword(String token) throws Exception {
        // As the apps call it: no cookies, so no CSRF token.
        return send(HttpRequest.newBuilder(url("/api/v1/auth/password-reset/confirm"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(
                        json.createObjectNode().put("token", token).put("newPassword", "the-venue-password-1"))))
                .build());
    }

    private String signIn(String email) throws Exception {
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/auth/sign-in"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(
                        json.createObjectNode().put("email", email).put("password", "the-venue-password-1"))))
                .build());
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        return json.readTree(r.body()).get("accessToken").asString();
    }

    private UUID userIdOf(String email) {
        return jdbc.queryForObject("SELECT id FROM users WHERE email = ?", UUID.class, email);
    }

    @Test
    void theTeamAddsAVenueAndItsAdminWhoChoosesAPasswordAndSeesTheVenue() throws Exception {
        Person tudor = person("tudor", "ro");
        String slug = slug();
        JsonNode venue = addVenue(tudor, slug, "mihai.admin@example.com");

        assertThat(venue.path("slug").asString()).isEqualTo(slug);
        JsonNode admin = venue.path("admins").get(0);
        assertThat(admin.path("status").asString()).isEqualTo("invited");
        assertThat(admin.path("email").asString()).isEqualTo("mihai.admin@example.com");
        assertThat(admin.path("invitationExpiresAt").isNull()).isFalse();

        UUID mihai = userIdOf("mihai.admin@example.com");
        assertThat(choosePassword(invitationToken(mihai, Duration.ofDays(7))).statusCode())
                .isEqualTo(204);
        String token = signIn("mihai.admin@example.com");

        JsonNode mine = ok(call(token, "GET", "/api/v1/management/venue", null));
        assertThat(mine.path("slug").asString()).isEqualTo(slug);
        assertThat(mine.path("courts")).isEmpty();
        assertThat(mine.path("openingHours").path("days")).hasSize(7);
        assertThat(mine.path("bookingRules").path("lengthsMinutes").toString()).isEqualTo("[60,90,120]");
        assertThat(mine.path("whatsapp").path("enabled").asBoolean()).isFalse();
        assertThat(mine.path("whatsapp").path("link").asString())
                .isEqualTo("https://wa.me/15551967102?text=Rezervare%20" + slug);

        JsonNode list = ok(call(tudor.token(), "GET", "/api/v1/management/venues?limit=100", null));
        assertThat(list.path("items").toString()).contains(slug).contains("\"status\":\"active\"");
    }

    @Test
    void playersRemovedAdminsAndOtherPeopleGetNothing() throws Exception {
        Person tudor = person("tudor", "ro");
        Person andrei = person("andrei", "ro");
        JsonNode venue = addVenue(tudor, slug(), "ana.admin@example.com");

        assertProblem(call(andrei.token(), "GET", "/api/v1/management/venue", null), 403, "not-a-venue-admin");
        assertProblem(call(andrei.token(), "GET", "/api/v1/management/venues", null), 403, "forbidden");
        assertProblem(
                call(andrei.token(), "POST", "/api/v1/management/venues", venue(slug(), "x@example.com")),
                403,
                "forbidden");

        UUID ana = userIdOf("ana.admin@example.com");
        choosePassword(invitationToken(ana, Duration.ofDays(7)));
        String token = signIn("ana.admin@example.com");
        ok(call(token, "GET", "/api/v1/management/venue", null));

        String adminId = venue.path("admins").get(0).path("id").asString();
        String venueId = venue.path("id").asString();
        assertThat(call(tudor.token(), "DELETE", "/api/v1/management/venues/" + venueId + "/admins/" + adminId, null)
                        .statusCode())
                .isEqualTo(204);
        assertProblem(call(token, "GET", "/api/v1/management/venue", null), 403, "not-a-venue-admin");
    }

    @Test
    void anExpiredAndAUsedInvitationDoNotWork() throws Exception {
        Person tudor = person("tudor", "ro");
        addVenue(tudor, slug(), "dan.admin@example.com");
        UUID dan = userIdOf("dan.admin@example.com");

        assertProblem(choosePassword(invitationToken(dan, Duration.ofSeconds(-1))), 401, "invalid-token");
        String token = invitationToken(dan, Duration.ofDays(7));
        assertThat(choosePassword(token).statusCode()).isEqualTo(204);
        assertProblem(choosePassword(token), 401, "invalid-token");
    }

    @Test
    void anEmailThatAlreadyHasAnAccountIsOnlyLinked() throws Exception {
        Person tudor = person("tudor", "ro");
        Person maria = person("maria", "en");
        JsonNode venue = addVenue(tudor, slug(), "maria@example.com");

        JsonNode admin = venue.path("admins").get(0);
        assertThat(admin.path("status").asString()).isEqualTo("active");
        assertThat(admin.path("firstName").asString()).isEqualTo("Maria");
        assertThat(admin.path("invitationExpiresAt").isNull()).isTrue();
        // Her own password still works, and she now sees the venue.
        ok(call(maria.token(), "GET", "/api/v1/management/venue", null));

        assertProblem(
                call(tudor.token(), "POST", "/api/v1/management/venues", venue(slug(), "maria@example.com")),
                409,
                "already-venue-admin");
        assertProblem(
                call(
                        tudor.token(),
                        "POST",
                        "/api/v1/management/venues/" + venue.path("id").asString() + "/admins/"
                                + admin.path("id").asString() + "/invite",
                        null),
                409,
                "already-active");
    }

    @Test
    void aLinkNameIsUsedOnce() throws Exception {
        Person tudor = person("tudor", "ro");
        String slug = slug();
        addVenue(tudor, slug, "one.admin@example.com");
        assertProblem(
                call(tudor.token(), "POST", "/api/v1/management/venues", venue(slug, "two.admin@example.com")),
                409,
                "slug-taken");
    }

    @Test
    void theTeamDeletesACustomersNameAndPhone() throws Exception {
        Person tudor = person("tudor", "ro");
        JsonNode venue = addVenue(tudor, slug(), "eva.admin@example.com");
        UUID venueId = UUID.fromString(venue.path("id").asString());
        UUID court = calendar.addCourt(venueId, "Teren 1", java.util.List.of("tennis"), null, null, 100);
        calendar.book(new CalendarStore.NewBooking(
                venueId,
                court,
                "tennis",
                java.time.Instant.now().plus(Duration.ofDays(2)),
                60,
                "whatsapp",
                "Andrei",
                "+40700000124",
                100,
                false,
                null));

        JsonNode done = ok(call(
                tudor.token(),
                "POST",
                "/api/v1/management/customers/anonymise",
                json.createObjectNode().put("customerPhone", "0700 000 124")));
        assertThat(done.path("bookingCount").asInt()).isEqualTo(1);
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM court_bookings WHERE venue_id = ?"
                                + " AND (customer_phone IS NOT NULL OR customer_name IS NOT NULL)",
                        Integer.class,
                        venueId))
                .isZero();
    }

    @Autowired
    CalendarStore calendar;

    @Test
    void phonesAreSavedInTheFormTheBotUses() {
        assertThat(Phones.normalize("0700 000 124")).contains("+40700000124");
        assertThat(Phones.normalize("+40 700 000 124")).contains("+40700000124");
        assertThat(Phones.normalize("0040700000124")).contains("+40700000124");
        // Without its 0, and with one too many (COURTAL-330).
        assertThat(Phones.normalize("700 000 124")).contains("+40700000124");
        assertThat(Phones.normalize("+40 0700 000 124")).contains("+40700000124");
        assertThat(Phones.normalize("0040 0264 123 456")).contains("+40264123456");
        assertThat(Phones.normalize("+36 30 123 4567")).contains("+36301234567");
        assertThat(Phones.normalize("Ionescu")).isEmpty();
        // A digit missing or too many (COURTAL-413).
        assertThat(Phones.normalize("074455536")).isEmpty();
        assertThat(Phones.normalize("0744 555 3611")).isEmpty();
        assertThat(Phones.normalize("+40 744 555 36")).isEmpty();
        assertThat(Phones.normalize("12")).isEmpty();
    }
}
