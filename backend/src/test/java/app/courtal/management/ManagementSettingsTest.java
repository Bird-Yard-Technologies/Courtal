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

        // Two courts with one name cannot be told apart; saving one with its own name is fine.
        assertProblem(call(ana.token(), "POST", "/api/v1/management/courts", court(" teren 2")), 400, "validation");
        // COURTAL-362: spaces make no difference either.
        assertProblem(call(ana.token(), "POST", "/api/v1/management/courts", court("Teren  2")), 400, "validation");
        assertProblem(call(ana.token(), "POST", "/api/v1/management/courts", court("Teren2")), 400, "validation");
        // Players find the venue only once it is in Courtal's list.
        assertThat(ok(call(ana.token(), "GET", "/api/v1/management/venue", null))
                        .path("listed")
                        .asBoolean(true))
                .isFalse();
        assertProblem(
                call(ana.token(), "PUT", "/api/v1/management/courts/" + one, court("TEREN 2")), 400, "validation");
        ok(call(ana.token(), "PUT", "/api/v1/management/courts/" + one, court("teren 1")));

        // Its own hours, 08:00 to 12:00, leave an evening booking outside; the booking stays.
        book(ana, one, day, "19:00", 60, "Ionescu D.");
        ObjectNode saved = court("Teren 1 nou");
        saved.put("surface", "artificial_grass");
        saved.set("openingHours", hours("08:00", "12:00"));
        JsonNode s = ok(call(ana.token(), "PUT", "/api/v1/management/courts/" + one, saved));
        assertThat(s.path("court").path("name").asString()).isEqualTo("Teren 1 nou");
        assertThat(s.path("court").path("surface").asString()).isEqualTo("artificial_grass");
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
        assertThat(json.readTree(refused.body())
                        .path("bookings")
                        .path(0)
                        .path("startsAt")
                        .asString())
                .as("which one, so that it can be moved")
                .isNotEmpty();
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
        // Another closed day has nothing to do with these two (COURTAL-391).
        JsonNode later = json.readTree(call(
                        ana.token(),
                        "POST",
                        "/api/v1/management/closed-days",
                        json.createObjectNode().put("date", day.plusDays(1).toString()))
                .body());
        assertThat(later.path("outside").path("count").asInt()).isZero();
        call(
                ana.token(),
                "DELETE",
                "/api/v1/management/closed-days/"
                        + later.path("closedDays").path(0).path("id").asString(),
                null);
        // The same day again keeps one entry, with the new reason.
        JsonNode again = json.readTree(
                call(ana.token(), "POST", "/api/v1/management/closed-days", closed.put("reason", "Revelion"))
                        .body());
        String id = c.path("closedDays").path(0).path("id").asString();
        assertThat(again.path("closedDays").path(0).path("id").asString()).isEqualTo(id);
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
        assertThat(call(ana.token(), "DELETE", "/api/v1/management/closed-days/" + id, null)
                        .statusCode())
                .isEqualTo(204);
        assertProblem(
                call(ana.token(), "DELETE", "/api/v1/management/closed-days/" + id, null), 404, "closed-day-not-found");
    }

    @Test
    void aSeasonIsClosedAndOpenedAtOnce() throws Exception {
        Admin ana = admin("ana");
        Admin ion = admin("ion");
        String path = "/api/v1/management/closed-days";
        LocalDate last = day.plusDays(150);
        ObjectNode winter = json.createObjectNode().put("date", day.toString()).put("reason", "Iarna");
        // A day in the middle is closed already: it stays one entry.
        store.addClosedDay(ana.venueId(), null, day.plusDays(3), "Turneu");
        for (String bad : List.of(
                day.minusDays(1).toString(), day.plusYears(1).plusDays(1).toString())) {
            assertProblem(call(ana.token(), "POST", path, winter.put("until", bad)), 400, "validation");
        }
        HttpResponse<String> r = call(ana.token(), "POST", path, winter.put("until", last.toString()));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        JsonNode closed = json.readTree(r.body()).path("closedDays");
        assertThat(closed).hasSize(151);
        assertThat(closed.path(150).path("date").asString()).isEqualTo(last.toString());
        assertThat(closedDays(ana)).isEqualTo(151);

        // Another venue's days stay closed, whoever asks.
        ObjectNode ids = json.createObjectNode();
        closed.forEach(one -> ids.withArray("closedDayIds").add(one.path("id").asString()));
        assertThat(call(ion.token(), "POST", path + "/reopen", ids).statusCode())
                .isEqualTo(204);
        assertThat(closedDays(ana)).isEqualTo(151);
        assertThat(call(ana.token(), "POST", path + "/reopen", ids).statusCode())
                .isEqualTo(204);
        assertThat(closedDays(ana)).isZero();
    }

    private int closedDays(Admin of) throws Exception {
        return ok(call(of.token(), "GET", "/api/v1/management/venue", null))
                .path("closedDays")
                .size();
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

    private ObjectNode price(List<String> weekdays, String from, String to, LocalDate last, int perHour) {
        ObjectNode p = json.createObjectNode().put("fromTime", from).put("toTime", to);
        p.putArray("courtIds");
        ArrayNode days = p.putArray("weekdays");
        weekdays.forEach(days::add);
        p.putNull("firstDay");
        p.put("lastDay", last == null ? null : last.toString());
        return p.put("perHourRon", perHour);
    }

    @Test
    void pricesByHourAndSeasonAreKeptWithTheBookingAndCountedAgainWhenItMoves() throws Exception {
        List<String> all = List.of("mon", "tue", "wed", "thu", "fri", "sat", "sun");
        Admin ana = admin("ana");
        UUID court = UUID.fromString(ok(call(ana.token(), "POST", "/api/v1/management/courts", court("Teren 1")))
                .path("id")
                .asString());
        ObjectNode in = json.createObjectNode();
        // Until the day of the booking; the court's own price, 120, from the day after.
        in.putArray("prices")
                .add(price(all, "16:00", "22:00", day, 70).put("memberPerHourRon", 60))
                .add(price(all, "08:00", "22:00", day, 60).putNull("memberPerHourRon"));
        in.putArray("extras").add(price(all, "20:00", "22:00", null, 10));
        JsonNode saved = ok(call(ana.token(), "PUT", "/api/v1/management/prices", in));
        assertThat(saved.path("prices")).isEqualTo(in.path("prices"));
        assertThat(saved.path("extras")).isEqualTo(in.path("extras"));
        assertThat(ok(call(ana.token(), "GET", "/api/v1/management/venue", null))
                        .path("prices"))
                .isEqualTo(saved);

        JsonNode b = book(ana, court, day, "15:00", 120, "Ionescu D.");
        assertThat(b.path("priceRon").asInt()).isEqualTo(60 + 70);
        String booking = "/api/v1/management/bookings/" + b.path("id").asString();
        JsonNode late = ok(call(
                ana.token(),
                "PATCH",
                booking,
                json.createObjectNode().put("version", 1).put("startsAt", at(day, "19:30"))));
        assertThat(late.path("priceRon").asInt()).isEqualTo(70 * 2 + 15);
        JsonNode paid = ok(call(
                ana.token(),
                "PATCH",
                booking,
                json.createObjectNode().put("version", 2).put("paid", true)));
        assertThat(paid.path("priceRon").asInt()).isEqualTo(155);
        assertThat(book(ana, court, day.plusDays(1), "19:00", 90, "Marin C.")
                        .path("priceRon")
                        .asInt())
                .isEqualTo(180 + 5);

        // New prices leave bookings already made as they were.
        ObjectNode none = json.createObjectNode();
        none.putArray("prices");
        none.putArray("extras");
        ok(call(ana.token(), "PUT", "/api/v1/management/prices", none));
        JsonNode same = ok(call(
                ana.token(),
                "PATCH",
                booking,
                json.createObjectNode().put("version", 3).put("customerName", "Ionescu Dan")));
        assertThat(same.path("priceRon").asInt()).isEqualTo(155);

        // Another venue's court, hours that end before they start.
        ObjectNode wrong = in.deepCopy();
        ((ObjectNode) wrong.path("prices").get(0))
                .putArray("courtIds")
                .add(UUID.randomUUID().toString());
        assertProblem(call(ana.token(), "PUT", "/api/v1/management/prices", wrong), 400, "validation");
        wrong = in.deepCopy();
        ((ObjectNode) wrong.path("extras").get(0)).put("toTime", "19:00");
        assertProblem(call(ana.token(), "PUT", "/api/v1/management/prices", wrong), 400, "validation");
    }

    @Test
    void pricesAColleagueChangedMeanwhileAreNotLost() throws Exception {
        String prices = "/api/v1/management/prices";
        List<String> all = List.of("mon", "tue", "wed", "thu", "fri", "sat", "sun");
        Admin ana = admin("ana");
        JsonNode read =
                ok(call(ana.token(), "GET", "/api/v1/management/venue", null)).path("prices");
        ObjectNode first = (ObjectNode) read.deepCopy();
        first.withArray("prices").add(price(all, "16:00", "22:00", null, 70).putNull("memberPerHourRon"));
        JsonNode saved = ok(call(ana.token(), "PUT", prices, first));
        assertThat(saved.path("version")).isNotEqualTo(read.path("version"));

        // Read before the first was saved.
        ObjectNode second = (ObjectNode) read.deepCopy();
        second.withArray("prices").add(price(all, "08:00", "10:00", null, 50).putNull("memberPerHourRon"));
        assertProblem(call(ana.token(), "PUT", prices, second), 409, "prices-changed");
        assertThat(ok(call(ana.token(), "GET", "/api/v1/management/venue", null))
                        .path("prices"))
                .isEqualTo(saved);
        ok(call(
                ana.token(),
                "PUT",
                prices,
                second.put("version", saved.path("version").asString())));
    }

    private JsonNode venue(Admin a) throws Exception {
        return ok(call(a.token(), "GET", "/api/v1/management/venue", null));
    }

    /** COURTAL-376: two admins with the same page open; the second to save is told, and nothing is lost. */
    private void onlyOverWhatWasRead(Admin a, String path, ObjectNode first, ObjectNode second, String code)
            throws Exception {
        ok(call(a.token(), "PUT", path, first));
        JsonNode saved = venue(a);
        assertProblem(call(a.token(), "PUT", path, second), 409, code);
        assertThat(venue(a)).isEqualTo(saved);
    }

    @Test
    void whatAColleagueSavedMeanwhileIsNotUndone() throws Exception {
        Admin ana = admin("ana");
        ok(call(ana.token(), "PUT", "/api/v1/management/opening-hours", hours("08:00", "22:00")));
        ok(call(ana.token(), "POST", "/api/v1/management/courts", court("Teren 1")));
        JsonNode read = venue(ana);

        String hours = read.path("openingHours").path("version").asString();
        onlyOverWhatWasRead(
                ana,
                "/api/v1/management/opening-hours",
                hours("07:00", "22:00").put("version", hours),
                hours("08:00", "23:00").put("version", hours),
                "opening-hours-changed");
        String now = venue(ana).path("openingHours").path("version").asString();
        ok(call(
                ana.token(),
                "PUT",
                "/api/v1/management/opening-hours",
                hours("07:00", "23:00").put("version", now)));

        JsonNode one = read.path("courts").path(0);
        String court = one.path("version").asString();
        onlyOverWhatWasRead(
                ana,
                "/api/v1/management/courts/" + one.path("id").asString(),
                court("Teren 1").put("pricePerHourRon", 140).put("version", court),
                court("Terenul mare").put("version", court),
                "court-changed");

        ObjectNode rules = (ObjectNode) read.path("bookingRules").deepCopy();
        onlyOverWhatWasRead(
                ana,
                "/api/v1/management/booking-rules",
                rules.deepCopy().put("maxDaysAhead", 30),
                rules.deepCopy().put("minNoticeMinutes", 120),
                "booking-rules-changed");
        // Saved again exactly as it is, it keeps its version.
        JsonNode kept = venue(ana).path("bookingRules");
        assertThat(ok(call(ana.token(), "PUT", "/api/v1/management/booking-rules", kept)))
                .isEqualTo(kept);
    }

    @Test
    void theVenueSaysWhatPlayersShouldKnow() throws Exception {
        Admin ana = admin("ana");
        String about = "/api/v1/management/about";
        ok(call(ana.token(), "PUT", about, json.createObjectNode().put("about", "  Parcare gratuită. ")));
        assertThat(ok(call(ana.token(), "GET", "/api/v1/management/venue", null))
                        .path("about")
                        .asString())
                .isEqualTo("Parcare gratuită.");
        assertProblem(
                call(ana.token(), "PUT", about, json.createObjectNode().put("about", "x".repeat(1001))),
                400,
                "validation");
        ok(call(ana.token(), "PUT", about, json.createObjectNode().put("about", " ")));
        assertThat(ok(call(ana.token(), "GET", "/api/v1/management/venue", null))
                        .path("about")
                        .isNull())
                .isTrue();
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
