package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * The calendar's bookings API (COURTAL-236): adding, changing, marking, cancelling, blocking and searching, each
 * refusal, two admins at once, and a venue never seeing another's bookings.
 */
class ManagementBookingsTest extends ManagementTestSupport {

    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(3);

    @Test
    void anAdminAddsABookingAtTheCourtsPriceAndNothingCanOverlapIt() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), "clay", false, 100);

        ObjectNode in = json.createObjectNode()
                .put("customerName", "Mureșan V.")
                .put("customerPhone", "0700 000 124")
                .put("courtId", court.toString())
                .put("startsAt", at(day, "19:00"))
                .put("lengthMinutes", 90);
        HttpResponse<String> r = call(ana.token(), "POST", "/api/v1/management/bookings", in);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        JsonNode b = json.readTree(r.body());
        assertThat(b.path("priceRon").asInt()).isEqualTo(150);
        assertThat(b.path("customerPhone").asString()).isEqualTo("+40700000124");
        assertThat(b.path("sportId").asString()).isEqualTo("tennis");
        assertThat(b.path("paid").asBoolean()).isFalse();
        assertThat(b.path("source").asString()).isEqualTo("manual");
        assertThat(b.path("version").asInt()).isEqualTo(1);

        // Ends when the next starts: fine. Overlapping: refused.
        book(ana, court, day, "20:30", 60, "Pop A.");
        assertProblem(
                call(ana.token(), "POST", "/api/v1/management/bookings", in.put("startsAt", at(day, "20:00"))),
                409,
                "slot-taken");
        // An admin may go past opening hours, but not before today.
        book(ana, court, day, "23:00", 60, "Late");
        assertProblem(
                call(
                        ana.token(),
                        "POST",
                        "/api/v1/management/bookings",
                        in.put("startsAt", at(LocalDate.now(Availability.ZONE).minusDays(1), "10:00"))),
                400,
                "validation");
        assertProblem(
                call(ana.token(), "POST", "/api/v1/management/bookings", in.put("customerPhone", "Ionescu")),
                400,
                "validation");
    }

    @Test
    void aCourtWithSeveralSportsNeedsTheSport() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 2", List.of("tennis", "padel"), null, true, 80);
        ObjectNode in = json.createObjectNode()
                .put("customerName", "Club juniori")
                .put("courtId", court.toString())
                .put("startsAt", at(day, "10:00"))
                .put("lengthMinutes", 60);
        assertProblem(call(ana.token(), "POST", "/api/v1/management/bookings", in), 400, "validation");
        HttpResponse<String> r = call(ana.token(), "POST", "/api/v1/management/bookings", in.put("sportId", "padel"));
        assertThat(json.readTree(r.body()).path("sportId").asString()).isEqualTo("padel");
    }

    @Test
    void changingMarkingAndMovingFollowTheRulesAndTwoAdminsNeverOverwriteEachOther() throws Exception {
        Admin ana = admin("ana");
        UUID one = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        UUID two = store.addCourt(ana.venueId(), "Teren 2", List.of("tennis"), null, null, 120);
        JsonNode b = book(ana, one, day, "18:00", 60, "Ionescu D.");
        book(ana, two, day, "18:00", 60, "Taken");
        String path = "/api/v1/management/bookings/" + b.path("id").asString();

        JsonNode paid = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 1).put("paid", true)));
        assertThat(paid.path("paid").asBoolean()).isTrue();
        assertThat(paid.path("version").asInt()).isEqualTo(2);

        // The second admin still has version 1.
        assertProblem(
                call(
                        ana.token(),
                        "PATCH",
                        path,
                        json.createObjectNode().put("version", 1).put("noShow", true)),
                409,
                "booking-changed");
        // Moving onto a taken time is refused; onto a free one, the price is worked out again.
        assertProblem(
                call(
                        ana.token(),
                        "PATCH",
                        path,
                        json.createObjectNode().put("version", 2).put("courtId", two.toString())),
                409,
                "slot-taken");
        JsonNode moved = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode()
                        .put("version", 2)
                        .put("courtId", two.toString())
                        .put("startsAt", at(day, "19:00"))));
        assertThat(moved.path("courtName").asString()).isEqualTo("Teren 2");
        assertThat(moved.path("priceRon").asInt()).isEqualTo(120);
        assertThat(moved.path("paid").asBoolean()).isTrue();

        JsonNode cancelled = ok(call(
                ana.token(), "POST", path + "/cancel", json.createObjectNode().put("version", 3)));
        assertThat(cancelled.path("status").asString()).isEqualTo("cancelled");
        ok(call(ana.token(), "POST", path + "/cancel", json.createObjectNode().put("version", 1)));
        assertProblem(
                call(
                        ana.token(),
                        "PATCH",
                        path,
                        json.createObjectNode().put("version", 4).put("paid", false)),
                409,
                "booking-cancelled");
        // The court is free again.
        book(ana, two, day, "19:00", 60, "Next");
    }

    @Test
    void blockedTimesHoldTheCourtAndOpenAgain() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        ObjectNode in = json.createObjectNode()
                .put("courtId", court.toString())
                .put("reason", "rain")
                .put("startsAt", at(day, "10:00"))
                .put("lengthMinutes", 180);
        HttpResponse<String> r = call(ana.token(), "POST", "/api/v1/management/blocks", in);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        String block = json.readTree(r.body()).path("id").asString();

        assertProblem(
                call(
                        ana.token(),
                        "POST",
                        "/api/v1/management/bookings",
                        json.createObjectNode()
                                .put("customerName", "X")
                                .put("courtId", court.toString())
                                .put("startsAt", at(day, "11:00"))
                                .put("lengthMinutes", 60)),
                409,
                "slot-taken");
        JsonNode changed = ok(call(
                ana.token(),
                "PATCH",
                "/api/v1/management/blocks/" + block,
                json.createObjectNode()
                        .put("version", 1)
                        .put("reason", "maintenance")
                        .put("lengthMinutes", 60)));
        assertThat(changed.path("reason").asString()).isEqualTo("maintenance");
        book(ana, court, day, "11:00", 60, "After the block");

        assertThat(call(ana.token(), "DELETE", "/api/v1/management/blocks/" + block, null)
                        .statusCode())
                .isEqualTo(204);
        book(ana, court, day, "10:00", 60, "Where the block was");
    }

    @Test
    void theScheduleHasTheCourtsTheirHoursAClosedDayAndWhatIsOnThem() throws Exception {
        Admin ana = admin("ana");
        UUID one = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        UUID two = store.addCourt(ana.venueId(), "Teren 2", List.of("tennis"), null, null, 100);
        book(ana, one, day, "18:00", 60, "Ionescu D.");
        store.block(
                ana.venueId(),
                two,
                java.time.OffsetDateTime.parse(at(day, "09:00")).toInstant(),
                60,
                "rain");
        store.addClosedDay(ana.venueId(), two, day.plusDays(1), "Turneu");

        JsonNode s = ok(
                call(ana.token(), "GET", "/api/v1/management/schedule?from=" + day + "&to=" + day.plusDays(1), null));
        assertThat(s.path("courts")).hasSize(2);
        assertThat(s.path("days")).hasSize(4);
        assertThat(s.path("bookings")).hasSize(1);
        assertThat(s.path("bookings").get(0).path("customerName").asString()).isEqualTo("Ionescu D.");
        assertThat(s.path("blocks")).hasSize(1);
        JsonNode closed = null;
        for (JsonNode d : s.path("days")) {
            if (d.path("courtId").asString().equals(two.toString())
                    && d.path("date").asString().equals(day.plusDays(1).toString())) {
                closed = d;
            }
        }
        assertThat(closed.path("hours")).isEmpty();
        assertThat(closed.path("closedReason").asString()).isEqualTo("Turneu");
        assertProblem(
                call(ana.token(), "GET", "/api/v1/management/schedule?from=" + day + "&to=" + day.plusDays(9), null),
                400,
                "validation");
    }

    /** COURTAL-330: the connection dropped after the first try was saved. */
    @Test
    void theScheduleSaysWhomToCallWhateverTheDayUntilTheyWereCalled() throws Exception {
        Admin ana = admin("ana");
        Admin other = admin("other");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        JsonNode b = book(ana, court, day, "18:00", 60, "Ionescu D.");
        UUID id = UUID.fromString(b.path("id").asString());
        jdbc.update("UPDATE court_bookings SET customer_phone = '+40700000124' WHERE id = ?", id);
        jdbc.update(
                "INSERT INTO calendar_events (id, booking_id, type, delivered_at, not_told_at)"
                        + " VALUES (?, ?, 'booking_moved', now(), now())",
                UUID.randomUUID(),
                id);
        String schedule = "/api/v1/management/schedule?from=" + day.plusDays(3) + "&to=" + day.plusDays(3);

        JsonNode call = ok(call(ana.token(), "GET", schedule, null)).path("playersToCall");
        assertThat(call).hasSize(1);
        assertThat(call.path(0).path("bookingId").asString()).isEqualTo(id.toString());
        assertThat(call.path(0).path("change").asString()).isEqualTo("moved");
        assertThat(call.path(0).path("customerPhone").asString()).isEqualTo("+40700000124");
        assertThat(ok(call(other.token(), "GET", schedule, null)).path("playersToCall"))
                .isEmpty();

        String called = "/api/v1/management/bookings/" + id + "/called";
        ok(call(other.token(), "POST", called, null));
        assertThat(ok(call(ana.token(), "GET", schedule, null)).path("playersToCall"))
                .hasSize(1);
        ok(call(ana.token(), "POST", called, null));
        assertThat(ok(call(ana.token(), "GET", schedule, null)).path("playersToCall"))
                .isEmpty();
    }

    @Test
    void savingTheSameThingAgainFindsTheFirstOne() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        JsonNode first = book(ana, court, day, "10:00", 60, "Pop A.");
        JsonNode again = book(ana, court, day, "10:00", 60, "Pop A.");
        assertThat(again.path("id")).isEqualTo(first.path("id"));

        // Someone else then, or the same person for longer, is another booking.
        for (ObjectNode other : List.of(
                booking(court, "10:00", 60, "Pop B."),
                booking(court, "10:00", 90, "Pop A."),
                booking(court, "10:00", 60, "Pop A.").put("customerPhone", "0700 000 124"))) {
            assertProblem(call(ana.token(), "POST", "/api/v1/management/bookings", other), 409, "slot-taken");
        }

        ObjectNode block = json.createObjectNode()
                .put("courtId", court.toString())
                .put("reason", "rain")
                .put("startsAt", at(day, "12:00"))
                .put("lengthMinutes", 60);
        JsonNode blocked = ok(call(ana.token(), "POST", "/api/v1/management/blocks", block));
        assertThat(ok(call(ana.token(), "POST", "/api/v1/management/blocks", block))
                        .path("id"))
                .isEqualTo(blocked.path("id"));
        assertProblem(
                call(ana.token(), "POST", "/api/v1/management/blocks", block.put("reason", "other")),
                409,
                "slot-taken");
    }

    private ObjectNode booking(UUID court, String time, int minutes, String name) {
        return json.createObjectNode()
                .put("customerName", name)
                .put("courtId", court.toString())
                .put("startsAt", at(day, time))
                .put("lengthMinutes", minutes);
    }

    @Test
    void aBookingPastMidnightIsOnBothItsDays() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        book(ana, court, day, "23:30", 120, "Pop A.");
        for (int after = -1; after <= 2; after++) {
            LocalDate on = day.plusDays(after);
            JsonNode schedule =
                    ok(call(ana.token(), "GET", "/api/v1/management/schedule?from=" + on + "&to=" + on, null));
            assertThat(schedule.path("bookings")).as(on.toString()).hasSize(after == 0 || after == 1 ? 1 : 0);
        }
    }

    /** COURTAL-325: names in Cluj are also Hungarian and German. */
    @Test
    void searchIgnoresEveryAccentOnBothSides() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        String[] names = {"Kovács László", "Müller Jürgen", "Szőke Gergő", "Weiß Anna", "Țîrlea Șerban", "Pop 100%"};
        for (int i = 0; i < names.length; i++) {
            book(ana, court, day, "%02d:00".formatted(9 + i), 60, names[i]);
        }
        String[][] searches = {
            {"kovacs", "Kovács László"},
            {"Kovács László", "Kovács László"},
            {"MULLER", "Müller Jürgen"},
            {"Müller", "Müller Jürgen"},
            {"gergo", "Szőke Gergő"},
            {"weiss", "Weiß Anna"},
            {"Weiß", "Weiß Anna"},
            {"tirlea", "Țîrlea Șerban"},
            {"Şerban", "Țîrlea Șerban"},
            {"0%", "Pop 100%"},
        };
        for (String[] search : searches) {
            JsonNode found = ok(call(
                    ana.token(),
                    "POST",
                    "/api/v1/management/bookings/search",
                    json.createObjectNode().put("text", search[0])));
            assertThat(found.path("items").findValuesAsString("customerName"))
                    .as(search[0])
                    .containsExactly(search[1]);
        }
    }

    @Test
    void searchFindsANameWithoutDiacriticsOrAPhoneAndNothingFromAnotherVenue() throws Exception {
        Admin ana = admin("ana");
        Admin ion = admin("ion");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        UUID other = store.addCourt(ion.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        ObjectNode in = json.createObjectNode()
                .put("customerName", "Mureșan Vlad")
                .put("customerPhone", "+40 700 000 124")
                .put("courtId", court.toString())
                .put("startsAt", at(day, "19:00"))
                .put("lengthMinutes", 60);
        call(ana.token(), "POST", "/api/v1/management/bookings", in);
        JsonNode theirs = book(ion, other, day, "19:00", 60, "Mureșan Ion");

        JsonNode byName = ok(call(
                ana.token(),
                "POST",
                "/api/v1/management/bookings/search",
                json.createObjectNode().put("text", "muresan")));
        assertThat(byName.path("items")).hasSize(1);
        assertThat(byName.path("items").get(0).path("customerName").asString()).isEqualTo("Mureșan Vlad");
        JsonNode byPhone = ok(call(
                ana.token(),
                "POST",
                "/api/v1/management/bookings/search",
                json.createObjectNode().put("text", "0700 000")));
        assertThat(byPhone.path("items")).hasSize(1);

        // Another venue's booking does not exist for Ana.
        String theirPath = "/api/v1/management/bookings/" + theirs.path("id").asString();
        assertProblem(
                call(
                        ana.token(),
                        "PATCH",
                        theirPath,
                        json.createObjectNode().put("version", 1).put("paid", true)),
                404,
                "booking-not-found");
        assertProblem(
                call(
                        ana.token(),
                        "POST",
                        theirPath + "/cancel",
                        json.createObjectNode().put("version", 1)),
                404,
                "booking-not-found");
        assertProblem(
                call(
                        ana.token(),
                        "GET",
                        "/api/v1/management/schedule?from=" + day + "&to=" + day + "&courtId=" + other,
                        null),
                404,
                "court-not-found");
    }
}
