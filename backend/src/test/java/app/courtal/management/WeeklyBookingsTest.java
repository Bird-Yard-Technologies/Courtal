package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Bookings that repeat every week (COURTAL-249). */
class WeeklyBookingsTest extends ManagementTestSupport {

    private static final String BOOKINGS = "/api/v1/management/bookings";

    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(3);

    @Test
    void theTakenWeeksAreListedAndTheOthersCanStillBeSaved() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana, "Teren 1");
        book(ana, court, day.plusWeeks(1), "19:30", 60, "Pop A.");

        ObjectNode check = json.createObjectNode()
                .put("courtId", court.toString())
                .put("startsAt", at(day, "19:00"))
                .put("lengthMinutes", 60)
                .put("until", day.plusWeeks(3).toString());
        JsonNode weeks =
                ok(call(ana.token(), "POST", BOOKINGS + "/weeks", check)).path("weeks");
        assertThat(days(weeks, "day")).containsExactly(day, day.plusWeeks(1), day.plusWeeks(2), day.plusWeeks(3));
        assertThat(weeks.valueStream().map(w -> w.path("free").asBoolean())).containsExactly(true, false, true, true);

        ObjectNode series = series(court, day, day.plusWeeks(3));
        assertProblem(call(ana.token(), "POST", BOOKINGS + "/weekly", series), 409, "slot-taken");
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM court_bookings WHERE venue_id = ?", Integer.class, ana.venueId()))
                .as("nothing is saved")
                .isEqualTo(1);

        series.putArray("skip").add(day.plusWeeks(1).toString());
        JsonNode saved = save(ana, series);
        assertThat(days(saved, "startsAt")).containsExactly(day, day.plusWeeks(2), day.plusWeeks(3));
        assertThat(saved.path(0).path("priceRon").asInt()).isEqualTo(100);
        assertThat(saved.path(0).path("seriesId").asString())
                .isEqualTo(series.path("seriesId").asString());

        // The answer was lost on the way and it is sent again.
        assertThat(save(ana, series)).isEqualTo(saved);
        // Another venue cannot read it with its id.
        Admin other = admin("other");
        series.put("courtId", court(other, "Teren 1").toString());
        assertProblem(call(other.token(), "POST", BOOKINGS + "/weekly", series), 400, "validation");
    }

    /** COURTAL-390: the money for one week was taken, not for the whole season. */
    @Test
    void onlyTheFirstWeekOfANewOneIsPaid() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana, "Teren 1");
        ObjectNode series = series(court, day, day.plusWeeks(3)).put("paidWith", "cash");
        series.putArray("skip").add(day.toString());
        JsonNode saved = save(ana, series);
        assertThat(saved.valueStream().map(b -> b.path("paid").asBoolean())).containsExactly(true, false, false);
        assertThat(saved.valueStream()
                        .map(b -> b.path("collected").path("cashRon").asInt()))
                .containsExactly(100, 0, 0);
        assertThat(save(ana, series)).as("sent again").isEqualTo(saved);
    }

    @Test
    void eachWeekIsItsOwnBooking() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana, "Teren 1");
        JsonNode saved = save(ana, series(court, day, day.plusWeeks(2)));

        change(ana, saved.path(1), json.createObjectNode().put("paid", true));
        change(ana, saved.path(1), 2, json.createObjectNode().put("startsAt", at(day.plusWeeks(1), "10:00")));
        ok(call(
                ana.token(),
                "POST",
                path(saved.path(0)) + "/cancel",
                json.createObjectNode().put("version", 1)));

        assertThat(now(saved.path(0)).status()).isEqualTo("cancelled");
        assertThat(now(saved.path(1)).startsAt()).isEqualTo(instant(day.plusWeeks(1), "10:00"));
        assertThat(now(saved.path(1)).paid()).isTrue();
        assertThat(now(saved.path(2)).startsAt()).isEqualTo(instant(day.plusWeeks(2), "19:00"));
        assertThat(now(saved.path(2)).paid()).isFalse();
    }

    @Test
    void aChangeFromOneWeekOnLeavesTheOnesBeforeAndTheTakenOnesTheAdminSaw() throws Exception {
        Admin ana = admin("ana");
        UUID one = court(ana, "Teren 1");
        UUID two = court(ana, "Teren 2");
        JsonNode saved = save(ana, series(one, day, day.plusWeeks(4)));
        // A day later, on the other court, half an hour later: taken in one of the weeks.
        book(ana, two, day.plusWeeks(3).plusDays(1), "19:00", 60, "Pop A.");

        ObjectNode check = json.createObjectNode()
                .put("bookingId", saved.path(1).path("id").asString())
                .put("courtId", two.toString())
                .put("startsAt", at(day.plusWeeks(1).plusDays(1), "19:30"))
                .put("lengthMinutes", 60);
        JsonNode weeks =
                ok(call(ana.token(), "POST", BOOKINGS + "/weeks", check)).path("weeks");
        assertThat(weeks.valueStream().map(w -> w.path("free").asBoolean())).containsExactly(true, true, false, true);

        ObjectNode change = json.createObjectNode()
                .put("version", 1)
                .put("courtId", two.toString())
                .put("startsAt", at(day.plusWeeks(1).plusDays(1), "19:30"))
                .put("customerName", "Club seniori")
                .put("paid", true)
                .put("following", true);
        assertProblem(call(ana.token(), "PATCH", path(saved.path(1)), change), 409, "slot-taken");
        assertThat(now(saved.path(1)).startsAt()).as("all or none").isEqualTo(instant(day.plusWeeks(1), "19:00"));

        change.putArray("skip").add(day.plusWeeks(3).plusDays(1).toString());
        JsonNode changed = ok(call(ana.token(), "PATCH", path(saved.path(1)), change));
        assertThat(changed.path("courtName").asString()).isEqualTo("Teren 2");
        for (int week : List.of(1, 2, 4)) {
            CalendarStore.Booking b = now(saved.path(week));
            assertThat(b.startsAt()).isEqualTo(instant(day.plusWeeks(week).plusDays(1), "19:30"));
            assertThat(b.courtId()).isEqualTo(two);
            assertThat(b.customerName()).isEqualTo("Club seniori");
            assertThat(b.paid()).as("only this one is paid").isEqualTo(week == 1);
        }
        for (int week : List.of(0, 3)) {
            CalendarStore.Booking b = now(saved.path(week));
            assertThat(b.startsAt()).isEqualTo(instant(day.plusWeeks(week), "19:00"));
            assertThat(b.customerName()).isEqualTo("Club juniori");
        }
    }

    /** COURTAL-359. */
    @Test
    void theWeeksSayWhenTheCourtIsClosedAndWhatWasCollected() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana, "Teren 1");
        // Two opening times that touch are one.
        java.util.Map<Integer, List<Availability.Interval>> hours = new java.util.HashMap<>();
        for (DayOfWeek d : DayOfWeek.values()) {
            hours.put(
                    d.getValue(),
                    List.of(
                            new Availability.Interval(8 * 60, 19 * 60 + 30),
                            new Availability.Interval(19 * 60 + 30, 22 * 60)));
        }
        store.setOpeningHours(ana.venueId(), null, hours);
        store.addClosedDay(ana.venueId(), null, day.plusWeeks(1), null);
        ObjectNode check = json.createObjectNode()
                .put("courtId", court.toString())
                .put("startsAt", at(day, "19:00"))
                .put("lengthMinutes", 60)
                .put("until", day.plusWeeks(2).toString());
        JsonNode weeks =
                ok(call(ana.token(), "POST", BOOKINGS + "/weeks", check)).path("weeks");
        assertThat(weeks.valueStream().map(w -> w.path("open").asBoolean())).containsExactly(true, false, true);
        assertThat(weeks.valueStream().map(w -> w.path("collectedRon").asInt())).containsOnly(0);

        JsonNode saved = save(ana, series(court, day, day.plusWeeks(2)));
        change(ana, saved.path(1), json.createObjectNode().put("paid", true));
        check.remove("until");
        check.put("bookingId", saved.path(0).path("id").asString());
        weeks = ok(call(ana.token(), "POST", BOOKINGS + "/weeks", check)).path("weeks");
        assertThat(weeks.valueStream().map(w -> w.path("collectedRon").asInt())).containsExactly(0, 100, 0);
        check.put("startsAt", at(day, "21:30"));
        weeks = ok(call(ana.token(), "POST", BOOKINGS + "/weeks", check)).path("weeks");
        assertThat(weeks.valueStream().map(w -> w.path("open").asBoolean())).containsOnly(false);
    }

    @Test
    void theWholeRestCanMoveAWeekOrAFewMinutesOntoItsOwnTimes() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana, "Teren 1");
        JsonNode saved = save(ana, series(court, day, day.plusWeeks(2)));

        ok(call(ana.token(), "PATCH", path(saved.path(0)), move(1, day.plusWeeks(1), "19:00")));
        assertThat(now(saved.path(0)).startsAt()).isEqualTo(instant(day.plusWeeks(1), "19:00"));
        assertThat(now(saved.path(2)).startsAt()).isEqualTo(instant(day.plusWeeks(3), "19:00"));
        ok(call(ana.token(), "PATCH", path(saved.path(0)), move(2, day, "18:30")));
        assertThat(now(saved.path(0)).startsAt()).isEqualTo(instant(day, "18:30"));
        assertThat(now(saved.path(2)).startsAt()).isEqualTo(instant(day.plusWeeks(2), "18:30"));
    }

    @Test
    void cancellingFromOneWeekOnKeepsTheOnesBefore() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana, "Teren 1");
        JsonNode saved = save(ana, series(court, day, day.plusWeeks(3)));
        ObjectNode cancel = json.createObjectNode().put("version", 1).put("following", true);

        assertProblem(
                call(admin("other").token(), "POST", path(saved.path(1)) + "/cancel", cancel),
                404,
                "booking-not-found");
        ok(call(ana.token(), "POST", path(saved.path(1)) + "/cancel", cancel));
        assertThat(saved.valueStream().map(b -> now(b).status()))
                .containsExactly("confirmed", "cancelled", "cancelled", "cancelled");
        // Their times are free again.
        book(ana, court, day.plusWeeks(2), "19:00", 60, "Pop A.");
    }

    @Test
    void aSeriesCancelledTogetherComesBackTogetherButForTheTakenWeeks() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana, "Teren 1");
        JsonNode saved = save(ana, series(court, day, day.plusWeeks(4)));
        // The last week was cancelled on its own before, so it stays cancelled.
        ObjectNode one = json.createObjectNode().put("version", 1);
        assertThat(ok(call(ana.token(), "POST", path(saved.path(4)) + "/cancel", one))
                        .path("nextCancelled")
                        .isNull())
                .isTrue();
        JsonNode gone = ok(call(
                ana.token(),
                "POST",
                path(saved.path(1)) + "/cancel",
                json.createObjectNode().put("version", 1).put("following", true)));
        assertThat(gone.path("nextCancelled").asInt()).isEqualTo(2);
        book(ana, court, day.plusWeeks(2), "19:00", 60, "Pop A.");

        ObjectNode restore =
                json.createObjectNode().put("version", gone.path("version").asInt());
        String path = path(saved.path(1)) + "/restore-following";
        assertProblem(call(admin("other").token(), "POST", path, restore), 404, "booking-not-found");
        JsonNode back = ok(call(ana.token(), "POST", path, restore));
        assertThat(back.path("bookings").valueStream().map(b -> b.path("id").asString()))
                .containsExactly(
                        saved.path(1).path("id").asString(),
                        saved.path(3).path("id").asString());
        assertThat(back.path("taken").valueStream().map(JsonNode::asString))
                .containsExactly(day.plusWeeks(2).toString());
        assertThat(saved.valueStream().map(b -> now(b).status()))
                .containsExactly("confirmed", "confirmed", "cancelled", "confirmed", "cancelled");
    }

    @Test
    void theLocalTimeStaysWhenTheClocksChange() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana, "Teren 1");
        for (int month : List.of(3, 10)) {
            LocalDate changes = lastSunday(month);
            JsonNode saved = save(ana, series(court, changes.minusWeeks(1), changes.plusWeeks(1)));
            assertThat(saved.valueStream()
                            .map(b -> OffsetDateTime.parse(b.path("startsAt").asString())
                                    .toInstant()
                                    .atZone(Availability.ZONE)
                                    .toLocalTime()
                                    .toString()))
                    .containsExactly("19:00", "19:00", "19:00");
            // The change goes on across it as well.
            ok(call(ana.token(), "PATCH", path(saved.path(0)), move(1, changes.minusWeeks(1), "20:00")));
            assertThat(now(saved.path(2)).startsAt()).isEqualTo(instant(changes.plusWeeks(1), "20:00"));
        }
    }

    @Test
    void theLastDayIsFromAWeekToAYearAfterTheFirst() throws Exception {
        Admin ana = admin("ana");
        UUID court = court(ana, "Teren 1");
        for (LocalDate until : List.of(day.plusDays(6), day.plusDays(367))) {
            assertProblem(
                    call(ana.token(), "POST", BOOKINGS + "/weekly", series(court, day, until)), 400, "validation");
        }
        LocalDate past = LocalDate.now(Availability.ZONE).minusDays(1);
        assertProblem(
                call(ana.token(), "POST", BOOKINGS + "/weekly", series(court, past, day.plusWeeks(1))),
                400,
                "validation");
        assertThat(save(ana, series(court, day, day.plusDays(366)))).hasSize(53);
    }

    // ---------------------------------------------------------------- helpers

    private UUID court(Admin a, String name) {
        return store.addCourt(a.venueId(), name, List.of("tennis"), null, null, 100);
    }

    private ObjectNode series(UUID court, LocalDate first, LocalDate until) {
        return json.createObjectNode()
                .put("seriesId", UUID.randomUUID().toString())
                .put("customerName", "Club juniori")
                .put("courtId", court.toString())
                .put("startsAt", at(first, "19:00"))
                .put("lengthMinutes", 60)
                .put("until", until.toString());
    }

    private JsonNode save(Admin a, ObjectNode series) throws Exception {
        HttpResponse<String> r = call(a.token(), "POST", BOOKINGS + "/weekly", series);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body()).path("bookings");
    }

    private ObjectNode move(int version, LocalDate to, String time) {
        return json.createObjectNode()
                .put("version", version)
                .put("startsAt", at(to, time))
                .put("following", true);
    }

    private void change(Admin a, JsonNode booking, ObjectNode change) throws Exception {
        change(a, booking, 1, change);
    }

    private void change(Admin a, JsonNode booking, int version, ObjectNode change) throws Exception {
        ok(call(a.token(), "PATCH", path(booking), change.put("version", version)));
    }

    private static String path(JsonNode booking) {
        return BOOKINGS + "/" + booking.path("id").asString();
    }

    private CalendarStore.Booking now(JsonNode booking) {
        return store.booking(UUID.fromString(booking.path("id").asString())).orElseThrow();
    }

    private static java.time.Instant instant(LocalDate day, String time) {
        return OffsetDateTime.parse(at(day, time)).toInstant();
    }

    private static List<LocalDate> days(JsonNode list, String field) {
        List<LocalDate> days = new ArrayList<>();
        for (JsonNode one : list) {
            days.add(LocalDate.parse(one.path(field).asString().substring(0, 10)));
        }
        return days;
    }

    /** The next one that a series of three weeks around it can still be on. */
    private static LocalDate lastSunday(int month) {
        LocalDate today = LocalDate.now(Availability.ZONE);
        LocalDate sunday =
                today.withDayOfMonth(1).withMonth(month).with(TemporalAdjusters.lastInMonth(DayOfWeek.SUNDAY));
        return sunday.minusWeeks(1).isBefore(today)
                ? sunday.plusYears(1).with(TemporalAdjusters.lastInMonth(DayOfWeek.SUNDAY))
                : sunday;
    }
}
