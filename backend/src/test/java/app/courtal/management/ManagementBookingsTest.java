package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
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
        // It was paid at the other court's price, so 20 are still to collect (COURTAL-349).
        assertMoney(moved, false, 0, 0, 100);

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
            {"laszlo  kovacs", "Kovács László"},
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

        // A cancelled one is found too, after those that are on (COURTAL-405).
        JsonNode off = book(ana, court, day, "10:00", 60, "Mureșan Dan");
        ok(call(
                ana.token(),
                "POST",
                "/api/v1/management/bookings/" + off.path("id").asString() + "/cancel",
                json.createObjectNode().put("version", off.path("version").asInt())));
        JsonNode both = ok(call(
                        ana.token(),
                        "POST",
                        "/api/v1/management/bookings/search",
                        json.createObjectNode().put("text", "muresan")))
                .path("items");
        assertThat(both).hasSize(2);
        assertThat(both.get(0).path("status").asString()).isEqualTo("confirmed");
        assertThat(both.get(1).path("status").asString()).isEqualTo("cancelled");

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

    // ---------------------------------------------------------------- what happened (COURTAL-332)

    @Autowired
    private PlayerBookings players;

    @Autowired
    private PlayersToCall toCall;

    @Autowired
    private CalendarBookings calendarBookings;

    @Test
    void moneyCountsOnTheDayItWasTakenAlsoForOtherDays() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        LocalDate today = LocalDate.now(Availability.ZONE);
        String path = "/api/v1/management/bookings/"
                + book(ana, court, day, "19:00", 60, "Pop A.").path("id").asString();
        ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 1).put("paidWith", "cash")));
        assertTaken(ana, today, 100, 0);
        assertThat(schedule(ana).path("taken")).isEmpty();

        // Changed to card, then not paid after all.
        ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 2).put("paidWith", "card")));
        assertTaken(ana, today, 0, 100);
        ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 3).put("paid", false)));
        assertTaken(ana, today, 0, 0);
        assertThat(ok(call(
                                admin("ion").token(),
                                "GET",
                                "/api/v1/management/schedule?from=" + today + "&to=" + today,
                                null))
                        .path("taken"))
                .isEmpty();
    }

    /** COURTAL-413. */
    @Test
    void moneyTakenByCardCanGoBackInCash() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        String path = "/api/v1/management/bookings/"
                + book(ana, court, day, "19:00", 120, "Pop A.").path("id").asString();
        ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 1).put("paidWith", "card")));
        ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 2).put("lengthMinutes", 60)));
        JsonNode b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 3).put("gaveBack", true).put("gaveBackWith", "cash")));
        assertMoney(b, true, -100, 200, 0);
        assertTaken(ana, LocalDate.now(Availability.ZONE), -100, 200);
        ok(call(ana.token(), "POST", path + "/cancel", json.createObjectNode().put("version", 4)));
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 5).put("gaveBack", true).put("gaveBackWith", "card")));
        assertMoney(b, false, -100, 100, 0);
    }

    /** COURTAL-432. */
    @Test
    void moneyTakenInBothWaysGoesBackTheWayItCame() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        String path = "/api/v1/management/bookings/"
                + book(ana, court, day, "19:00", 60, "Pop A.").path("id").asString();
        ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 1).put("paidWith", "cash")));
        ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 2).put("lengthMinutes", 120)));
        assertMoney(
                ok(call(
                        ana.token(),
                        "PATCH",
                        path,
                        json.createObjectNode().put("version", 3).put("paidWith", "card"))),
                true,
                100,
                100,
                0);
        ok(call(ana.token(), "POST", path + "/cancel", json.createObjectNode().put("version", 4)));
        JsonNode b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 5).put("gaveBack", true)));
        assertMoney(b, false, 0, 0, 0);
        assertTaken(ana, LocalDate.now(Availability.ZONE), 0, 0);
        // The list of the cancelled ones says who gave it back.
        JsonNode last = b.path("money").path(b.path("money").size() - 1);
        assertThat(last.path("cashRon").asInt()).isEqualTo(-100);
        assertThat(last.path("cardRon").asInt()).isEqualTo(-100);
        assertThat(last.path("by").asString()).isNotBlank();
    }

    /** COURTAL-413. */
    @Test
    void theLastDigitsOfANumberFindItsBooking() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        String id = book(ana, court, day, "19:00", 60, "Pop A.").path("id").asString();
        jdbc.update("UPDATE court_bookings SET customer_phone = '+40744550042' WHERE id = ?::uuid", id);
        for (String typed : new String[] {"042", "0042", "0744 550 042", "+40 744 550 042"}) {
            assertThat(calendarBookings.search(ana.venueId(), typed, 0, 5))
                    .as(typed)
                    .hasSize(1);
        }
        assertThat(calendarBookings.search(ana.venueId(), "0043", 0, 5)).isEmpty();
    }

    /** COURTAL-412. */
    @Test
    void aBookingSavedAsPaidCountsOnce() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        LocalDate today = LocalDate.now(Availability.ZONE);
        for (String how : new String[] {"cash", "card", null}) {
            ObjectNode body = json.createObjectNode()
                    .put("courtId", court.toString())
                    .put("sportId", "tennis")
                    .put("startsAt", at(day, how == null ? "12:00" : how.equals("cash") ? "10:00" : "11:00"))
                    .put("lengthMinutes", 60)
                    .put("customerName", "Pop A.")
                    .put("paid", true);
            if (how != null) {
                body.put("paidWith", how);
            }
            HttpResponse<String> r = call(ana.token(), "POST", "/api/v1/management/bookings", body);
            assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        }
        assertTaken(ana, today, 100, 100);
        assertThat(ok(call(ana.token(), "GET", "/api/v1/management/schedule?from=" + today + "&to=" + today, null))
                        .path("taken")
                        .get(0)
                        .path("otherRon")
                        .asInt())
                .isEqualTo(100);
    }

    /** What V80 wrote down wrong until COURTAL-412 is put right where it went wrong, and the rest stays. */
    @Test
    void moneyWrittenDownWrongIsPutRight() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        LocalDate today = LocalDate.now(Availability.ZONE);
        UUID cash = UUID.fromString(
                book(ana, court, day, "10:00", 60, "Pop A.").path("id").asString());
        UUID other = UUID.fromString(
                book(ana, court, day, "11:00", 60, "Dan P.").path("id").asString());
        jdbc.update("UPDATE court_bookings SET paid = TRUE, collected_cash_ron = 100 WHERE id = ?", cash);
        jdbc.update("UPDATE court_bookings SET paid = TRUE, collected_other_ron = 100 WHERE id = ?", other);
        jdbc.update("""
                INSERT INTO court_money (booking_id, venue_id, cash_ron, card_ron, other_ron) VALUES (?, ?, 100, 0, -100)
                """, cash, ana.venueId());
        String repair = new String(
                getClass()
                        .getResourceAsStream("/db/migration/V81__money_of_bookings_saved_as_paid.sql")
                        .readAllBytes(),
                StandardCharsets.UTF_8);
        jdbc.execute(repair);
        assertThat(jdbc.update(repair)).isZero();

        assertTaken(ana, today, 100, 0);
        assertThat(jdbc.queryForObject(
                        "SELECT sum(other_ron) FROM court_money WHERE venue_id = ?", Integer.class, ana.venueId()))
                .isEqualTo(100);
    }

    /** COURTAL-427: a note added by somebody else does not hide who took the money. */
    @Test
    void whoTookTheMoneyStaysWritten() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        JsonNode b = book(ana, court, day, "10:00", 60, "Pop A.");
        assertThat(b.path("money").isEmpty()).isTrue();
        String url = "/api/v1/management/bookings/" + b.path("id").asString();
        b = ok(call(
                ana.token(),
                "PATCH",
                url,
                json.createObjectNode()
                        .put("version", b.path("version").asInt())
                        .put("paidWith", "cash")));
        b = ok(call(
                ana.token(),
                "PATCH",
                url,
                json.createObjectNode()
                        .put("version", b.path("version").asInt())
                        .put("paid", false)));
        b = ok(call(
                ana.token(),
                "PATCH",
                url,
                json.createObjectNode()
                        .put("version", b.path("version").asInt())
                        .put("note", "Sună")));

        assertThat(b.path("money")).hasSize(2);
        assertThat(b.path("money").get(0).path("cashRon").asInt()).isEqualTo(100);
        assertThat(b.path("money").get(1).path("cashRon").asInt()).isEqualTo(-100);
        String by = b.path("changedBy").asString();
        assertThat(by).isNotBlank();
        for (JsonNode one : b.path("money")) {
            assertThat(one.path("by").asString()).isEqualTo(by);
            assertThat(one.path("at").asString()).isNotBlank();
        }
    }

    private void assertTaken(Admin a, LocalDate on, int cash, int card) throws Exception {
        JsonNode taken = ok(call(a.token(), "GET", "/api/v1/management/schedule?from=" + on + "&to=" + on, null))
                .path("taken");
        assertThat(taken).hasSize(1);
        assertThat(taken.get(0).path("day").asString()).isEqualTo(on.toString());
        assertThat(taken.get(0).path("cashRon").asInt()).isEqualTo(cash);
        assertThat(taken.get(0).path("cardRon").asInt()).isEqualTo(card);
    }

    private JsonNode schedule(Admin a) throws Exception {
        return ok(call(a.token(), "GET", "/api/v1/management/schedule?from=" + day + "&to=" + day, null));
    }

    private CalendarStore.Booking onWhatsApp(Admin a, String time) {
        store.setWhatsApp(a.venueId(), true);
        return players.book(
                        a.venueId(),
                        new PlayerBookings.Player(PlayerBookings.WHATSAPP, null, "Maria P.", "+40700000150"),
                        new PlayerBookings.Wanted(
                                "tennis",
                                java.time.OffsetDateTime.parse(at(day, time)).toInstant(),
                                60,
                                null),
                        UUID.randomUUID())
                .booking();
    }

    @Test
    void aBookingSaysWhoAddedAndChangedItAndKeepsTheStaffsNote() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        ObjectNode in = json.createObjectNode()
                .put("customerName", "Ionescu D.")
                .put("courtId", court.toString())
                .put("startsAt", at(day, "18:00"))
                .put("lengthMinutes", 60)
                .put("note", "  Vine cu copiii ");
        JsonNode b = json.readTree(
                call(ana.token(), "POST", "/api/v1/management/bookings", in).body());
        assertThat(b.path("note").asString()).isEqualTo("Vine cu copiii");
        assertThat(b.path("addedBy").asString()).isEqualTo("Ana");
        assertThat(b.path("addedAt").asString()).isNotEmpty();
        assertThat(b.path("changedAt").isNull()).isTrue();
        // The same one again, when the first answer was lost, is not a second booking.
        assertThat(json.readTree(call(ana.token(), "POST", "/api/v1/management/bookings", in)
                                .body())
                        .path("id"))
                .isEqualTo(b.path("id"));

        String path = "/api/v1/management/bookings/" + b.path("id").asString();
        JsonNode changed = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 1).put("paid", true)));
        assertThat(changed.path("changedBy").asString()).isEqualTo("Ana");
        assertThat(changed.path("changedByPlayer").asBoolean()).isFalse();
        assertThat(changed.path("note").asString()).isEqualTo("Vine cu copiii");
        assertThat(ok(call(
                                ana.token(),
                                "PATCH",
                                path,
                                json.createObjectNode().put("version", 2).put("note", "")))
                        .path("note")
                        .isNull())
                .isTrue();
        assertProblem(
                call(
                        ana.token(),
                        "PATCH",
                        path,
                        json.createObjectNode().put("version", 3).put("note", "x".repeat(301))),
                400,
                "validation");
    }

    @Test
    void whatAPlayerDidIsNewsUntilSomeoneSawThatVeryThing() throws Exception {
        Admin ana = admin("ana");
        Admin dan = admin("dan");
        store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        CalendarStore.Booking b = onWhatsApp(ana, "18:00");

        JsonNode news = schedule(ana).path("playerChanges");
        assertThat(news).hasSize(1);
        assertThat(news.get(0).path("change").asString()).isEqualTo("booked");
        assertThat(news.get(0).path("booking").path("customerName").asString()).isEqualTo("Maria P.");
        assertThat(news.get(0).path("booking").path("addedBy").isNull()).isTrue();
        assertThat(schedule(dan).path("playerChanges")).isEmpty();

        // The player cancels before anyone looked: what was on the screen is not what happened last.
        players.cancel(b);
        see(ana, b.id(), news.get(0).path("at").asString());
        news = schedule(ana).path("playerChanges");
        assertThat(news.get(0).path("change").asString()).isEqualTo("cancelled");
        assertThat(news.get(0).path("booking").path("changedByPlayer").asBoolean())
                .isTrue();

        // Another venue's admin cannot say it was seen.
        see(dan, b.id(), news.get(0).path("at").asString());
        assertThat(schedule(ana).path("playerChanges")).hasSize(1);
        see(ana, b.id(), news.get(0).path("at").asString());
        assertThat(schedule(ana).path("playerChanges")).isEmpty();

        // Whoever changes a booking has seen it, and what the staff add is no news.
        CalendarStore.Booking next = onWhatsApp(ana, "20:00");
        ok(call(
                ana.token(),
                "PATCH",
                "/api/v1/management/bookings/" + next.id(),
                json.createObjectNode().put("version", next.version()).put("paid", true)));
        assertThat(schedule(ana).path("playerChanges")).isEmpty();
    }

    private void see(Admin a, UUID bookingId, String at) throws Exception {
        ObjectNode in = json.createObjectNode();
        in.putArray("changes")
                .addObject()
                .put("bookingId", bookingId.toString())
                .put("at", at);
        assertThat(call(a.token(), "POST", "/api/v1/management/player-changes/seen", in)
                        .statusCode())
                .isEqualTo(204);
    }

    @Test
    void aCancelledBookingComesBackWhileItsTimeIsFree() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        CalendarStore.Booking b = onWhatsApp(ana, "18:00");
        String path = "/api/v1/management/bookings/" + b.id();
        ok(call(ana.token(), "POST", path + "/cancel", json.createObjectNode().put("version", 1)));

        JsonNode day = schedule(ana);
        assertThat(day.path("bookings")).isEmpty();
        assertThat(day.path("cancelled")).hasSize(1);
        assertThat(day.path("cancelled").get(0).path("changedBy").asString()).isEqualTo("Ana");

        JsonNode other = book(ana, court, this.day, "18:30", 60, "Pop A.");
        ObjectNode version = json.createObjectNode().put("version", 2);
        assertProblem(call(ana.token(), "POST", path + "/restore", version), 409, "slot-taken");
        ok(call(
                ana.token(),
                "POST",
                "/api/v1/management/bookings/" + other.path("id").asString() + "/cancel",
                json.createObjectNode().put("version", 1)));
        assertProblem(
                call(
                        ana.token(),
                        "POST",
                        path + "/restore",
                        json.createObjectNode().put("version", 1)),
                409,
                "booking-changed");
        assertProblem(call(admin("dan").token(), "POST", path + "/restore", version), 404, "booking-not-found");

        JsonNode back = ok(call(ana.token(), "POST", path + "/restore", version));
        assertThat(back.path("status").asString()).isEqualTo("confirmed");
        assertThat(back.path("version").asInt()).isEqualTo(3);
        assertThat(ok(call(ana.token(), "POST", path + "/restore", version))
                        .path("version")
                        .asInt())
                .isEqualTo(3);
        assertThat(jdbc.queryForList(
                        "SELECT type FROM calendar_events WHERE booking_id = ? ORDER BY created_at",
                        String.class,
                        b.id()))
                .containsExactly("booking_cancelled", "booking_restored");
        assertThat(toCall.of(ana.venueId())).isEmpty();
    }

    // ---------------------------------------------------------------- a real day (COURTAL-333)

    private ObjectNode series(LocalDate first, String every, LocalDate until, UUID... courts) {
        ObjectNode in = json.createObjectNode()
                .put("seriesId", UUID.randomUUID().toString())
                .put("reason", "other")
                .put("startsAt", at(first, "17:00"))
                .put("lengthMinutes", 60)
                .put("every", every)
                .put("until", until.toString());
        var ids = in.putArray("courtIds");
        for (UUID court : courts) {
            ids.add(court.toString());
        }
        return in;
    }

    @Test
    void aRepeatingBlockLeavesBookingsAloneAndListsTheirDays() throws Exception {
        Admin ana = admin("ana");
        UUID one = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        book(ana, one, day.plusWeeks(1), "17:30", 60, "Pop A.");
        String path = "/api/v1/management/blocks/series";
        // Over a change of the clocks too: the local time stays.
        ObjectNode in = series(day, "week", day.plusWeeks(30), one);

        JsonNode checked = ok(call(ana.token(), "POST", path + "/check", in)).path("times");
        // The week with a booking from 17:30 is free until then.
        assertThat(checked).hasSize(32);
        assertThat(checked.get(0).path("free").asBoolean()).isTrue();
        assertThat(checked.get(1).path("free").asBoolean()).isTrue();
        assertThat(checked.get(2).path("free").asBoolean()).isFalse();
        assertThat(schedule(ana).path("blocks")).isEmpty();

        HttpResponse<String> r = call(ana.token(), "POST", path, in);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        JsonNode saved = json.readTree(r.body());
        assertThat(saved.path("blocks"))
                .hasSize(31)
                .allSatisfy(b -> assertThat(java.time.OffsetDateTime.parse(
                                        b.path("startsAt").asString())
                                .atZoneSameInstant(Availability.ZONE)
                                .toLocalTime())
                        .hasToString("17:00"));
        assertThat(saved.path("taken")).hasSize(1);
        assertThat(saved.path("taken").get(0).path("day").asString())
                .isEqualTo(day.plusWeeks(1).toString());
        // Sent again, when the answer was lost, it blocks nothing twice.
        JsonNode again = json.readTree(call(ana.token(), "POST", path, in).body());
        assertThat(again.path("blocks")).isEqualTo(saved.path("blocks"));
        assertThat(again.path("taken")).hasSize(1);

        // From the third on, the rest opens again; the first stays.
        String third = saved.path("blocks").get(1).path("id").asString();
        assertThat(call(ana.token(), "DELETE", "/api/v1/management/blocks/" + third + "?following=true", null)
                        .statusCode())
                .isEqualTo(204);
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM court_bookings WHERE venue_id = ? AND kind = 'block'",
                        Integer.class,
                        ana.venueId()))
                .isEqualTo(1);
    }

    @Test
    void aTournamentBlocksWholeDaysOnEveryCourt() throws Exception {
        Admin ana = admin("ana");
        UUID one = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        UUID two = store.addCourt(ana.venueId(), "Teren 2", List.of("tennis"), null, null, 100);
        String path = "/api/v1/management/blocks/series";
        ObjectNode in = series(day, "day", day.plusDays(2), one, two)
                .put("startsAt", at(day, "00:00"))
                .put("lengthMinutes", 1440);
        JsonNode saved = json.readTree(call(ana.token(), "POST", path, in).body());
        assertThat(saved.path("blocks")).hasSize(6);
        assertThat(saved.path("taken")).isEmpty();

        assertProblem(call(ana.token(), "POST", path, series(day, "day", day.plusDays(63), one)), 400, "validation");
        assertProblem(call(ana.token(), "POST", path, series(day, "day", day.minusDays(1), one)), 400, "validation");
        UUID other = store.addCourt(admin("dan").venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        assertProblem(call(ana.token(), "POST", path, series(day, "day", day, other)), 404, "court-not-found");
    }

    /** COURTAL-360. */
    @Test
    void aWholeDayIsBlockedAroundItsBookingsAndOpenedInOneGo() throws Exception {
        Admin ana = admin("ana");
        UUID one = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        UUID two = store.addCourt(ana.venueId(), "Teren 2", List.of("tennis"), null, null, 100);
        book(ana, two, day, "10:00", 60, "Pop A.");
        book(ana, two, day, "11:00", 60, "Vlad M.");
        String path = "/api/v1/management/blocks/series";
        ObjectNode in = series(day, "day", day.plusDays(1), one, two)
                .put("startsAt", at(day, "00:00"))
                .put("lengthMinutes", 1440);

        JsonNode saved = json.readTree(call(ana.token(), "POST", path, in).body());
        assertThat(saved.path("blocks")).hasSize(5);
        assertThat(saved.path("taken")).hasSize(2);
        assertThat(saved.path("taken").get(0).path("startsAt").asString()).isEqualTo(utc("10:00"));
        assertThat(saved.path("taken").get(0).path("endsAt").asString()).isEqualTo(utc("11:00"));
        assertThat(store.free(store.venue(ana.venueId()).orElseThrow(), day, "tennis", 60, java.time.Instant.EPOCH))
                .isEmpty();
        JsonNode again = json.readTree(call(ana.token(), "POST", path, in).body());
        assertThat(again.path("blocks")).isEqualTo(saved.path("blocks"));
        assertThat(again.path("taken")).isEqualTo(saved.path("taken"));

        // The afternoon's part opens the morning's too, but no other court or day.
        String afternoon = null;
        for (JsonNode b : saved.path("blocks")) {
            if (b.path("startsAt").asString().equals(utc("12:00"))) {
                afternoon = b.path("id").asString();
            }
        }
        assertThat(call(ana.token(), "DELETE", "/api/v1/management/blocks/" + afternoon, null)
                        .statusCode())
                .isEqualTo(204);
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM court_bookings WHERE venue_id = ? AND kind = 'block'",
                        Integer.class,
                        ana.venueId()))
                .isEqualTo(3);
    }

    /** As the API writes a time on the tests' day. */
    private String utc(String time) {
        return java.time.OffsetDateTime.parse(at(day, time)).toInstant().toString();
    }

    /** COURTAL-349: money in the till stays there when the booking changes or goes. */
    @Test
    void whatWasCollectedStaysWhenTheBookingChanges() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        JsonNode b = json.readTree(call(
                        ana.token(),
                        "POST",
                        "/api/v1/management/bookings",
                        json.createObjectNode()
                                .put("customerName", "Pop A.")
                                .put("courtId", court.toString())
                                .put("startsAt", at(day, "18:00"))
                                .put("lengthMinutes", 60)
                                .put("paidWith", "cash"))
                .body());
        assertMoney(b, true, 100, 0, 0);
        String path = "/api/v1/management/bookings/" + b.path("id").asString();

        // Longer: the difference is still to collect, and it can come in another way.
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 1).put("lengthMinutes", 120)));
        assertThat(b.path("priceRon").asInt()).isEqualTo(200);
        assertMoney(b, false, 100, 0, 0);
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 2).put("paidWith", "card")));
        assertMoney(b, true, 100, 100, 0);
        assertThat(b.path("paidWith").isNull()).isTrue();

        // Shorter: there is money to give back, until someone says that it was.
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 3).put("lengthMinutes", 60)));
        assertMoney(b, true, 100, 100, 0);
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 4).put("gaveBack", true)));
        assertMoney(b, true, 0, 100, 0);
        // Pressed the wrong one: all of it was in cash.
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 5).put("paidWith", "cash")));
        assertMoney(b, true, 100, 0, 0);

        // Cancelled: the money is still there, and nothing else can change.
        b = ok(call(
                ana.token(), "POST", path + "/cancel", json.createObjectNode().put("version", 6)));
        assertMoney(b, true, 100, 0, 0);
        assertProblem(
                call(
                        ana.token(),
                        "PATCH",
                        path,
                        json.createObjectNode().put("version", 7).put("paid", false)),
                409,
                "booking-cancelled");
        assertProblem(
                call(
                        ana.token(),
                        "PATCH",
                        path,
                        json.createObjectNode().put("version", 6).put("gaveBack", true)),
                409,
                "booking-changed");
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 7).put("gaveBack", true)));
        assertMoney(b, false, 0, 0, 0);
        assertThat(b.path("status").asString()).isEqualTo("cancelled");

        // Brought back, it is to be paid again.
        b = ok(call(
                ana.token(), "POST", path + "/restore", json.createObjectNode().put("version", 8)));
        assertMoney(b, false, 0, 0, 0);
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 9).put("paid", true)));
        assertMoney(b, true, 0, 0, 100);
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 10).put("paid", false)));
        assertMoney(b, false, 0, 0, 0);
    }

    /** COURTAL-390. */
    @Test
    void aFreeBookingCanBeMarkedAsPaid() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        JsonNode b = json.readTree(call(
                        ana.token(),
                        "POST",
                        "/api/v1/management/bookings",
                        json.createObjectNode()
                                .put("customerName", "Pop A.")
                                .put("courtId", court.toString())
                                .put("startsAt", at(day, "18:00"))
                                .put("lengthMinutes", 60)
                                .put("priceRon", 0)
                                .put("paidWith", "cash"))
                .body());
        assertMoney(b, true, 0, 0, 0);
        b = ok(call(
                ana.token(),
                "PATCH",
                "/api/v1/management/bookings/" + b.path("id").asString(),
                json.createObjectNode().put("version", 1).put("paidWith", "card")));
        assertMoney(b, true, 0, 0, 0);
    }

    private static void assertMoney(JsonNode b, boolean paid, int cash, int card, int other) {
        assertThat(b.path("paid").asBoolean()).isEqualTo(paid);
        JsonNode collected = b.path("collected");
        assertThat(List.of(
                        collected.path("cashRon").asInt(-1),
                        collected.path("cardRon").asInt(-1),
                        collected.path("otherRon").asInt(-1)))
                .containsExactly(cash, card, other);
    }

    /** COURTAL-377. */
    @Test
    void aBookingFromBeforeTheMembershipTakesItsPriceWhenAsked() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 150);
        String prices = """
                {"prices": [{"courtIds": [], "weekdays": ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], "fromTime": "00:00",
                 "toTime": "24:00", "perHourRon": 150, "memberPerHourRon": 130}], "extras": []}""";
        ok(call(ana.token(), "PUT", "/api/v1/management/prices", (ObjectNode) json.readTree(prices)));
        JsonNode b = json.readTree(call(
                        ana.token(),
                        "POST",
                        "/api/v1/management/bookings",
                        json.createObjectNode()
                                .put("customerName", "Pop A.")
                                .put("customerPhone", "0700 000 199")
                                .put("courtId", court.toString())
                                .put("startsAt", at(day, "18:00"))
                                .put("lengthMinutes", 60))
                .body());
        assertThat(b.path("priceRon").asInt()).isEqualTo(150);
        assertThat(call(
                                ana.token(),
                                "POST",
                                "/api/v1/management/members",
                                json.createObjectNode()
                                        .put("name", "Pop A.")
                                        .put("phone", "0700 000 199")
                                        .put("firstDay", day.toString())
                                        .put("lastDay", day.plusDays(30).toString()))
                        .statusCode())
                .isEqualTo(201);
        String path = "/api/v1/management/bookings/" + b.path("id").asString();
        assertThat(ok(call(ana.token(), "GET", path, null)).path("priceRon").asInt())
                .as("stays")
                .isEqualTo(150);
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 1).put("usualPrice", true)));
        assertThat(b.path("priceRon").asInt()).isEqualTo(130);
        assertThat(b.path("member").asBoolean()).isTrue();

        // Also once it is cancelled, and never another venue's.
        ok(call(ana.token(), "POST", path + "/cancel", json.createObjectNode().put("version", 2)));
        assertThat(ok(call(ana.token(), "GET", path, null)).path("status").asString())
                .isEqualTo("cancelled");
        assertProblem(call(admin("dan").token(), "GET", path, null), 404, "booking-not-found");
    }

    @Test
    void theStaffsOwnPriceStaysUntilTheyOrThePlayerChangeIt() throws Exception {
        Admin ana = admin("ana");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        ObjectNode in = json.createObjectNode()
                .put("customerName", "Pop A.")
                .put("courtId", court.toString())
                .put("startsAt", at(day, "18:00"))
                .put("lengthMinutes", 60)
                .put("priceRon", 70)
                .put("paidWith", "card");
        JsonNode b = json.readTree(
                call(ana.token(), "POST", "/api/v1/management/bookings", in).body());
        assertThat(b.path("priceRon").asInt()).isEqualTo(70);
        assertThat(b.path("ownPrice").asBoolean()).isTrue();
        assertThat(b.path("paid").asBoolean()).isTrue();
        assertThat(b.path("paidWith").asString()).isEqualTo("card");

        String path = "/api/v1/management/bookings/" + b.path("id").asString();
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode().put("version", 1).put("lengthMinutes", 120)));
        assertThat(b.path("priceRon").asInt()).isEqualTo(70);
        assertThat(b.path("paidWith").asString()).isEqualTo("card");
        b = ok(call(
                ana.token(),
                "PATCH",
                path,
                json.createObjectNode()
                        .put("version", 2)
                        .put("usualPrice", true)
                        .put("paid", false)));
        assertThat(b.path("priceRon").asInt()).isEqualTo(200);
        assertThat(b.path("ownPrice").asBoolean()).isFalse();
        assertThat(b.path("paidWith").isNull()).isTrue();
        assertProblem(
                call(
                        ana.token(),
                        "PATCH",
                        path,
                        json.createObjectNode().put("version", 3).put("priceRon", -1)),
                400,
                "validation");

        // A player who moves it takes the venue's price, which is the one they are shown.
        CalendarStore.Booking maria = onWhatsApp(ana, "10:00");
        ok(call(
                ana.token(),
                "PATCH",
                "/api/v1/management/bookings/" + maria.id(),
                json.createObjectNode().put("version", 1).put("priceRon", 0)));
        maria = store.booking(maria.id()).orElseThrow();
        assertThat(maria.priceRon()).isZero();
        CalendarStore.Booking moved = players.move(
                        maria,
                        new PlayerBookings.Player(PlayerBookings.WHATSAPP, null, "Maria P.", "+40700000150"),
                        new PlayerBookings.Wanted(
                                "tennis",
                                java.time.OffsetDateTime.parse(at(day, "12:00")).toInstant(),
                                60,
                                null))
                .booking();
        assertThat(moved.priceRon()).isEqualTo(100);
    }
}
