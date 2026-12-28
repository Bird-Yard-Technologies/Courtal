package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Memberships ("abonament", COURTAL-298): who pays the member's price, on which days, and that venues stay apart. */
class ManagementMembersTest extends ManagementTestSupport {

    private static final String MEMBERS = "/api/v1/management/members";

    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(3);

    @Autowired
    CourtPrices prices;

    /** A court at 150 an hour, 130 for members. */
    private UUID court(Admin a) {
        prices.replace(
                a.venueId(),
                List.of(new CourtPrices.Rule(
                        false, List.of(), List.of(1, 2, 3, 4, 5, 6, 7), 0, 1440, null, null, 150, 130)));
        return store.addCourt(a.venueId(), "Teren 1", List.of("tennis"), "clay", false, 150);
    }

    private ObjectNode member(String phone, LocalDate first, LocalDate last) {
        return json.createObjectNode()
                .put("name", "Ionescu D.")
                .put("phone", phone)
                .put("firstDay", first.toString())
                .put("lastDay", last.toString());
    }

    private JsonNode book(Admin a, UUID court, String phone, LocalDate on, String time) throws Exception {
        ObjectNode in = json.createObjectNode()
                .put("customerName", "Ionescu")
                .put("courtId", court.toString())
                .put("startsAt", at(on, time))
                .put("lengthMinutes", 60);
        if (phone != null) {
            in.put("customerPhone", phone);
        }
        HttpResponse<String> r = call(a.token(), "POST", "/api/v1/management/bookings", in);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }

    private static void costs(JsonNode booking, int price, boolean member) {
        assertThat(booking.path("priceRon").asInt()).isEqualTo(price);
        assertThat(booking.path("member").asBoolean()).isEqualTo(member);
    }

    @Test
    void aMemberPaysTheirPriceOnTheDaysTheMembershipIsValid() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana);
        HttpResponse<String> added = call(ana.token(), "POST", MEMBERS, member("0700 000 124", day.minusDays(30), day));
        assertThat(added.statusCode()).as(added.body()).isEqualTo(201);
        assertThat(json.readTree(added.body()).path("phone").asString()).isEqualTo("+40700000124");

        JsonNode valid = book(ana, court, "+40 700 000 124", day, "10:00");
        costs(valid, 130, true);
        costs(book(ana, court, "0700 000 125", day, "11:00"), 150, false);
        costs(book(ana, court, null, day, "12:00"), 150, false);
        costs(book(ana, court, "0700 000 124", day.plusDays(1), "10:00"), 150, false);

        // Moved to a day after the membership ends, and back; then given to someone else.
        String booking = "/api/v1/management/bookings/" + valid.path("id").asString();
        costs(
                ok(call(
                        ana.token(),
                        "PATCH",
                        booking,
                        json.createObjectNode().put("version", 1).put("startsAt", at(day.plusDays(1), "15:00")))),
                150,
                false);
        costs(
                ok(call(
                        ana.token(),
                        "PATCH",
                        booking,
                        json.createObjectNode().put("version", 2).put("startsAt", at(day, "15:00")))),
                130,
                true);

        // A membership that ends leaves the booking's price; another phone number does not.
        String id = json.readTree(added.body()).path("id").asString();
        ok(call(ana.token(), "PUT", MEMBERS + "/" + id, member("0700 000 124", day.minusDays(30), day.minusDays(1))));
        costs(
                ok(call(
                        ana.token(),
                        "PATCH",
                        booking,
                        json.createObjectNode().put("version", 3).put("paid", true))),
                130,
                true);
        costs(
                ok(call(
                        ana.token(),
                        "PATCH",
                        booking,
                        json.createObjectNode().put("version", 4).put("customerPhone", "0700 000 125"))),
                150,
                false);
    }

    @Test
    void theStaffCanGiveTheBookingsAlreadyMadeTheNewPrice() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana);
        String phone = "0700 000 124";
        JsonNode first = book(ana, court, phone, day, "10:00");
        JsonNode paid = book(ana, court, phone, day, "11:00");
        ok(call(
                ana.token(),
                "PATCH",
                "/api/v1/management/bookings/" + paid.path("id").asString(),
                json.createObjectNode().put("version", 1).put("paid", true)));
        JsonNode own = book(ana, court, phone, day, "12:00");
        ok(call(
                ana.token(),
                "PATCH",
                "/api/v1/management/bookings/" + own.path("id").asString(),
                json.createObjectNode().put("version", 1).put("priceRon", 50)));
        book(ana, court, "0700 000 125", day, "13:00");
        book(ana, court, phone, day.plusDays(20), "10:00");
        JsonNode m = json.readTree(call(ana.token(), "POST", MEMBERS, member(phone, day, day.plusDays(7)))
                .body());

        ObjectNode check = json.createObjectNode();
        check.putArray("phones").add(phone);
        assertPrices(ana, check, 1, 150, 130);
        assertPrices(admin("mihai"), check, 0, 0, 0);
        assertPrices(ana, check.deepCopy().put("change", true), 1, 150, 130);
        assertPrices(ana, check, 0, 0, 0);

        // Deleted, the member's price is no longer theirs.
        assertThat(call(ana.token(), "DELETE", MEMBERS + "/" + m.path("id").asString(), null)
                        .statusCode())
                .isEqualTo(204);
        assertPrices(ana, check.put("change", true), 1, 130, 150);
        assertThat(store.booking(UUID.fromString(first.path("id").asString()))
                        .orElseThrow()
                        .priceRon())
                .isEqualTo(150);
    }

    private void assertPrices(Admin a, ObjectNode check, int bookings, int now, int then) throws Exception {
        JsonNode old = ok(call(a.token(), "POST", "/api/v1/management/member-prices", check));
        assertThat(old.path("bookings").asInt()).isEqualTo(bookings);
        assertThat(old.path("nowRon").asInt()).isEqualTo(now);
        assertThat(old.path("newRon").asInt()).isEqualTo(then);
    }

    @Test
    void membersAreListedChangedAndDeletedByTheirOwnVenueOnly() throws Exception {
        Admin ana = admin("ana");
        Admin mihai = admin("mihai");
        UUID court = court(mihai);
        JsonNode m = json.readTree(call(ana.token(), "POST", MEMBERS, member("0700 000 124", day, day.plusDays(30)))
                .body());
        String one = MEMBERS + "/" + m.path("id").asString();
        assertProblem(call(ana.token(), "POST", MEMBERS, member("+40700000124", day, day)), 409, "already-a-member");
        assertProblem(call(ana.token(), "POST", MEMBERS, member("abc", day, day)), 400, "validation");
        assertProblem(
                call(ana.token(), "POST", MEMBERS, member("0700 000 126", day, day.minusDays(1))), 400, "validation");
        assertThat(ok(call(ana.token(), "GET", MEMBERS, null)).path("members")).hasSize(1);

        // Another venue neither sees them nor gives them its member's price.
        assertThat(ok(call(mihai.token(), "GET", MEMBERS, null)).path("members"))
                .isEmpty();
        costs(book(mihai, court, "0700 000 124", day, "10:00"), 150, false);
        assertProblem(call(mihai.token(), "PUT", one, member("0700 000 124", day, day)), 404, "member-not-found");
        assertProblem(call(mihai.token(), "DELETE", one, null), 404, "member-not-found");
        assertProblem(call(team().token(), "GET", MEMBERS, null), 403, "not-a-venue-admin");

        assertThat(call(ana.token(), "DELETE", one, null).statusCode()).isEqualTo(204);
        assertThat(ok(call(ana.token(), "GET", MEMBERS, null)).path("members")).isEmpty();
    }

    @Test
    void aRenewalAColleagueSavedMeanwhileIsNotUndone() throws Exception {
        Admin ana = admin("ana");
        JsonNode read = json.readTree(call(ana.token(), "POST", MEMBERS, member("0700 000 124", day, day.plusDays(30)))
                .body());
        String one = MEMBERS + "/" + read.path("id").asString();
        String version = read.path("version").asString();
        JsonNode renewed = ok(call(
                ana.token(),
                "PUT",
                one,
                member("0700 000 124", day, day.plusDays(90)).put("version", version)));
        ObjectNode renamed = member("0700 000 124", day, day.plusDays(30)).put("name", "Ionescu Dan");
        assertProblem(call(ana.token(), "PUT", one, renamed.put("version", version)), 409, "member-changed");
        assertThat(ok(call(ana.token(), "GET", MEMBERS, null)).path("members").path(0))
                .isEqualTo(renewed);
        ok(call(
                ana.token(),
                "PUT",
                one,
                renamed.put("lastDay", day.plusDays(90).toString())
                        .put("version", renewed.path("version").asString())));
    }

    @Test
    void deletingACustomersDataDeletesTheirMemberships() throws Exception {
        Admin ana = admin("ana");
        Admin mihai = admin("mihai");
        for (String phone : List.of("0700 000 124", "0700 000 125")) {
            call(ana.token(), "POST", MEMBERS, member(phone, day, day));
            call(mihai.token(), "POST", MEMBERS, member(phone, day, day));
        }

        ok(call(
                team().token(),
                "POST",
                "/api/v1/management/customers/anonymise",
                json.createObjectNode().put("customerPhone", "0700 000 124")));
        for (Admin a : List.of(ana, mihai)) {
            JsonNode left = ok(call(a.token(), "GET", MEMBERS, null)).path("members");
            assertThat(left).hasSize(1);
            assertThat(left.path(0).path("phone").asString()).isEqualTo("+40700000125");
        }

        ok(call(team().token(), "POST", "/api/v1/management/venues/" + ana.venueId() + "/anonymise", null));
        assertThat(ok(call(ana.token(), "GET", MEMBERS, null)).path("members")).isEmpty();
        assertThat(ok(call(mihai.token(), "GET", MEMBERS, null)).path("members"))
                .hasSize(1);
    }
}
