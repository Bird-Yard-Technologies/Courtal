package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * The calendar's settings (COURTAL-250): courts, their order, opening hours, closed days, booking rules and the
 * WhatsApp switch. Shorter hours never remove bookings; an admin never changes another venue.
 */
class ManagementSettingsTest extends ManagementTestSupport {

    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(3);

    private ObjectNode court(String name) {
        ObjectNode in = json.createObjectNode().put("name", name).put("pricePerHourRon", 120);
        in.putArray("sportIds").add("tennis");
        in.put("surface", "clay");
        return in;
    }

    private ObjectNode hours(String opens, String closes) {
        ObjectNode in = json.createObjectNode();
        ArrayNode days = in.putArray("days");
        for (String d : List.of("mon", "tue", "wed", "thu", "fri", "sat", "sun")) {
            ObjectNode day = days.addObject().put("weekday", d);
            day.putArray("hours").addObject().put("opensAt", opens).put("closesAt", closes);
        }
        return in;
    }

    @Test
    void courtsAreAddedSavedOrderedAndTakenOutOnlyWithoutComingBookings() throws Exception {
        Admin ana = admin("ana");
        HttpResponse<String> r = call(ana.token(), "POST", "/api/v1/management/courts", court("Teren 1"));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        UUID one = UUID.fromString(json.readTree(r.body()).path("id").asString());
        UUID two = UUID.fromString(ok(call(ana.token(), "POST", "/api/v1/management/courts", court("Teren 2")))
                .path("id")
                .asString());
        assertProblem(
                call(
                        ana.token(),
                        "POST",
                        "/api/v1/management/courts",
                        court("X")
                                .put("pricePerHourRon", 10)
                                .set("sportIds", json.createArrayNode().add("chess"))),
                400,
                "validation");

        // Its own hours, 08:00 to 12:00, leave an evening booking outside; the booking stays.
        book(ana, one, day, "19:00", 60, "Ionescu D.");
        ObjectNode saved = court("Teren 1 nou");
        saved.set("openingHours", hours("08:00", "12:00"));
        JsonNode s = ok(call(ana.token(), "PUT", "/api/v1/management/courts/" + one, saved));
        assertThat(s.path("court").path("name").asString()).isEqualTo("Teren 1 nou");
        assertThat(s.path("court").path("openingHours").path("days")).hasSize(7);
        assertThat(s.path("outside").path("count").asInt()).isEqualTo(1);
        assertThat(store.taken(
                        one,
                        day.atStartOfDay(Availability.ZONE).toInstant(),
                        day.plusDays(1).atStartOfDay(Availability.ZONE).toInstant()))
                .hasSize(1);

        ObjectNode order = json.createObjectNode();
        order.putArray("courtIds").add(two.toString()).add(one.toString());
        ok(call(ana.token(), "PUT", "/api/v1/management/court-order", order));
        assertThat(store.courts(ana.venueId(), true))
                .extracting(CalendarStore.Court::id)
                .containsExactly(two, one);
        ObjectNode missing = json.createObjectNode();
        missing.putArray("courtIds").add(two.toString());
        assertProblem(call(ana.token(), "PUT", "/api/v1/management/court-order", missing), 400, "validation");

        HttpResponse<String> refused = call(ana.token(), "DELETE", "/api/v1/management/courts/" + one, null);
        assertProblem(refused, 409, "court-has-bookings");
        assertThat(json.readTree(refused.body()).path("bookingCount").asInt()).isEqualTo(1);
        assertThat(call(ana.token(), "DELETE", "/api/v1/management/courts/" + two, null)
                        .statusCode())
                .isEqualTo(204);
        assertThat(ok(call(ana.token(), "GET", "/api/v1/management/venue", null))
                        .path("courts"))
                .hasSize(1);
    }

    @Test
    void shorterOpeningHoursAndAClosedDayListTheBookingsLeftOutside() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        book(ana, court, day, "20:00", 60, "Late");
        book(ana, court, day, "10:00", 60, "Morning");

        JsonNode saved = ok(call(ana.token(), "PUT", "/api/v1/management/opening-hours", hours("09:00", "18:00")));
        assertThat(saved.path("openingHours")
                        .path("days")
                        .get(0)
                        .path("hours")
                        .get(0)
                        .path("closesAt")
                        .asString())
                .isEqualTo("18:00");
        assertThat(saved.path("outside").path("count").asInt()).isEqualTo(1);
        assertThat(saved.path("outside")
                        .path("bookings")
                        .get(0)
                        .path("customerName")
                        .asString())
                .isEqualTo("Late");

        ObjectNode closed = json.createObjectNode().put("date", day.toString()).put("reason", "Turneu");
        HttpResponse<String> r = call(ana.token(), "POST", "/api/v1/management/closed-days", closed);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        JsonNode c = json.readTree(r.body());
        assertThat(c.path("outside").path("count").asInt()).isEqualTo(2);
        // The same day again keeps one entry, with the new reason.
        JsonNode again = json.readTree(
                call(ana.token(), "POST", "/api/v1/management/closed-days", closed.put("reason", "Revelion"))
                        .body());
        assertThat(again.path("closedDay").path("id").asString())
                .isEqualTo(c.path("closedDay").path("id").asString());
        assertThat(ok(call(ana.token(), "GET", "/api/v1/management/venue", null))
                        .path("closedDays"))
                .hasSize(1);

        assertProblem(
                call(
                        ana.token(),
                        "POST",
                        "/api/v1/management/closed-days",
                        json.createObjectNode()
                                .put(
                                        "date",
                                        LocalDate.now(Availability.ZONE)
                                                .minusDays(1)
                                                .toString())),
                400,
                "validation");
        String id = c.path("closedDay").path("id").asString();
        assertThat(call(ana.token(), "DELETE", "/api/v1/management/closed-days/" + id, null)
                        .statusCode())
                .isEqualTo(204);
        assertProblem(
                call(ana.token(), "DELETE", "/api/v1/management/closed-days/" + id, null), 404, "closed-day-not-found");
    }

    @Test
    void bookingRulesAndTheWhatsAppSwitchAreSaved() throws Exception {
        Admin ana = admin("ana");
        ObjectNode rules = json.createObjectNode()
                .put("slotStepMinutes", 60)
                .put("minNoticeMinutes", 120)
                .put("maxDaysAhead", 7)
                .put("cancelNoticeMinutes", 60);
        rules.putArray("lengthsMinutes").add(90).add(60);
        JsonNode saved = ok(call(ana.token(), "PUT", "/api/v1/management/booking-rules", rules));
        assertThat(saved.path("lengthsMinutes").toString()).isEqualTo("[60,90]");
        CalendarStore.Venue v = store.venue(ana.venueId()).orElseThrow();
        assertThat(v.slotStepMinutes()).isEqualTo(60);
        assertThat(v.maxDaysAhead()).isEqualTo(7);

        JsonNode on = ok(call(
                ana.token(),
                "PUT",
                "/api/v1/management/whatsapp",
                json.createObjectNode().put("enabled", true)));
        assertThat(on.path("enabled").asBoolean()).isTrue();
        assertThat(store.venue(ana.venueId()).orElseThrow().whatsappEnabled()).isTrue();
    }

    @Test
    void anAdminNeverChangesAnotherVenue() throws Exception {
        Admin ana = admin("ana");
        Admin ion = admin("ion");
        UUID theirs = store.addCourt(ion.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        assertProblem(
                call(ana.token(), "PUT", "/api/v1/management/courts/" + theirs, court("Mine")), 404, "court-not-found");
        assertProblem(call(ana.token(), "DELETE", "/api/v1/management/courts/" + theirs, null), 404, "court-not-found");
        UUID closed = store.addClosedDay(ion.venueId(), null, day, "Theirs");
        assertProblem(
                call(ana.token(), "DELETE", "/api/v1/management/closed-days/" + closed, null),
                404,
                "closed-day-not-found");
        Person player = person("vlad", "ro");
        assertProblem(
                call(player.token(), "PUT", "/api/v1/management/opening-hours", hours("08:00", "22:00")),
                403,
                "not-a-venue-admin");
    }
}
