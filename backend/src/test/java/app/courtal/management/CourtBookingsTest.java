package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.management.CalendarStore.Booking;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Booking a court in the app (COURTAL-274): the free and taken times, one calendar with the bot and the staff, the
 * player's own bookings, and what others never see.
 */
class CourtBookingsTest extends ManagementTestSupport {

    private static final String MINE = "/api/v1/me/court-bookings";

    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(3);

    @Autowired
    PlayerBookings players;

    @Autowired
    CourtPrices prices;

    @Autowired
    CourtMembers members;

    @Autowired
    CalendarBookings staff;

    @Autowired
    CalendarEventDispatcher dispatcher;

    private String listed;
    private Admin club;
    private UUID court;

    /** A club in Courtal's list with one tennis court at 100 an hour, open 08:00 to 22:00, taking app bookings. */
    @BeforeEach
    void club() throws Exception {
        club = admin("mihai");
        court = store.addCourt(club.venueId(), "Teren 1", List.of("tennis"), "clay", false, 100);
        listed = "t-" + UUID.randomUUID().toString().substring(0, 8);
        jdbc.update("""
                INSERT INTO venues SELECT (jsonb_populate_record(v, jsonb_build_object('id', ?::text))).*
                FROM venues v ORDER BY v.id LIMIT 1
                """, listed);
        jdbc.update("UPDATE managed_venues SET courtal_venue_id = ? WHERE id = ?", listed, club.venueId());
        ok(call(
                club.token(),
                "PUT",
                "/api/v1/management/app-bookings",
                json.createObjectNode().put("enabled", true)));
    }

    /** Other tests count the venues in the list. */
    @AfterEach
    void unlist() {
        jdbc.update("UPDATE managed_venues SET courtal_venue_id = NULL WHERE courtal_venue_id = ?", listed);
        jdbc.update("DELETE FROM venues WHERE id = ?", listed);
    }

    private void link(Person p, String digits) {
        jdbc.update("INSERT INTO whatsapp_links (user_id, phone, linked_at) VALUES (?, ?, now())", p.id(), digits);
    }

    private ObjectNode wanted(String time, int minutes, int price) {
        return json.createObjectNode()
                .put("venueId", listed)
                .put("sportId", "tennis")
                .put("startsAt", at(day, time))
                .put("lengthMinutes", minutes)
                .put("priceRon", price)
                .put("idempotencyKey", UUID.randomUUID().toString());
    }

    private JsonNode booked(Person p, String time) throws Exception {
        HttpResponse<String> r = call(p.token(), "POST", MINE, wanted(time, 60, 100));
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }

    private HttpResponse<String> times(Person p, int minutes, String more) throws Exception {
        return call(
                p.token(),
                "GET",
                "/api/v1/venues/" + listed + "/court-times?day=" + day + "&sportId=tennis&lengthMinutes=" + minutes
                        + more,
                null);
    }

    private JsonNode time(HttpResponse<String> r, String time) {
        Instant start = day.atTime(java.time.LocalTime.parse(time))
                .atZone(Availability.ZONE)
                .toInstant();
        for (JsonNode t : ok(r).path("times")) {
            if (Instant.parse(t.path("startsAt").asString()).equals(start)) {
                return t;
            }
        }
        return null;
    }

    private HttpResponse<String> move(Person p, String id, String time, int minutes, int price) throws Exception {
        return call(
                p.token(),
                "POST",
                MINE + "/" + id + "/move",
                json.createObjectNode()
                        .put("startsAt", at(day, time))
                        .put("lengthMinutes", minutes)
                        .put("priceRon", price));
    }

    @Test
    void theTimesShowWhatIsTakenAndNeverByWhom() throws Exception {
        Person ana = person("ana", "ro");
        booked(ana, "19:00");
        HttpResponse<String> r = times(person("vlad", "ro"), 60, "");

        assertThat(time(r, "17:00").path("priceRon").asInt()).isEqualTo(100);
        assertThat(time(r, "18:30").path("priceRon").isNull()).isTrue();
        assertThat(time(r, "19:00").path("priceRon").isNull()).isTrue();
        assertThat(time(r, "20:00").path("priceRon").asInt()).isEqualTo(100);
        assertThat(time(r, "21:30")).as("ends after closing").isNull();
        assertThat(time(r, "07:30")).as("before opening").isNull();
        assertThat(r.body()).doesNotContainIgnoringCase("ana").doesNotContain("Teren");
    }

    @Test
    void myBookingIsACalendarFileAndNobodyElses() throws Exception {
        Person ana = person("ana", "ro");
        String id = booked(ana, "19:00").path("id").asString();
        String path = MINE + "/" + id + "/calendar.ics";
        String file = call(ana.token(), "GET", path, null).body();
        String date = day.toString().replace("-", "");
        assertThat(file)
                .contains("UID:" + id + "@")
                .contains("DTSTART;TZID=Europe/Bucharest:" + date + "T190000")
                .contains("DTEND;TZID=Europe/Bucharest:" + date + "T200000")
                .contains("STATUS:CONFIRMED")
                .doesNotContainIgnoringCase("ana.");
        ok(move(ana, id, "20:00", 60, 100));
        assertThat(call(ana.token(), "GET", path, null).body())
                .as("the same event, moved")
                .contains("UID:" + id + "@")
                .contains(date + "T200000");
        assertProblem(call(person("vlad", "ro").token(), "GET", path, null), 404, "booking-not-found");
        ok(call(ana.token(), "POST", MINE + "/" + id + "/cancel", null));
        assertThat(call(ana.token(), "GET", path, null).body()).contains("STATUS:CANCELLED");
    }

    @Test
    void theVenueInTheListSaysHowItIsBooked() throws Exception {
        Person ana = person("ana", "ro");
        JsonNode v = ok(call(ana.token(), "GET", "/api/v1/venues/" + listed, null));
        assertThat(v.path("courtBooking").path("sportIds").get(0).asString()).isEqualTo("tennis");
        assertThat(v.path("courtBooking").path("rules").path("maxDaysAhead").asInt())
                .isEqualTo(14);
        JsonNode facts = v.path("courtBooking");
        int courts = store.courts(club.venueId(), true).size();
        assertThat(facts.path("courtCount").asInt()).isEqualTo(courts);
        assertThat(facts.path("priceFromRon").asInt()).isEqualTo(100);
        assertThat(facts.path("openingHours").path("days")).hasSize(7);
        assertThat(facts.path("about").isNull()).isTrue();

        // How many are covered is said only once the club has said it for each court.
        jdbc.update("UPDATE managed_courts SET indoor = NULL WHERE venue_id = ?", club.venueId());
        v = ok(call(ana.token(), "GET", "/api/v1/venues/" + listed, null));
        assertThat(v.path("courtBooking").path("coveredCourts").isNull()).isTrue();
        jdbc.update("UPDATE managed_courts SET indoor = true WHERE venue_id = ?", club.venueId());
        v = ok(call(ana.token(), "GET", "/api/v1/venues/" + listed, null));
        assertThat(v.path("courtBooking").path("coveredCourts").asInt()).isEqualTo(courts);

        // A court closed for the whole coming week is not counted, and one closed for a day still is.
        LocalDate today = LocalDate.now(Availability.ZONE);
        UUID outdoor = store.addCourt(club.venueId(), "Teren de vara", List.of("tennis"), null, false, 50);
        for (int i = 0; i < 7; i++) {
            v = ok(call(ana.token(), "GET", "/api/v1/venues/" + listed, null));
            assertThat(v.path("courtBooking").path("courtCount").asInt()).isEqualTo(courts + 1);
            store.addClosedDay(club.venueId(), outdoor, today.plusDays(i), "Iarna");
        }
        v = ok(call(ana.token(), "GET", "/api/v1/venues/" + listed, null));
        assertThat(v.path("courtBooking").path("courtCount").asInt()).isEqualTo(courts);
        assertThat(v.path("courtBooking").path("priceFromRon").asInt()).isEqualTo(100);
        // With all of them closed, it still says how many there are.
        jdbc.update("UPDATE closed_days SET court_id = NULL WHERE court_id = ?", outdoor);
        v = ok(call(ana.token(), "GET", "/api/v1/venues/" + listed, null));
        assertThat(v.path("courtBooking").path("courtCount").asInt()).isEqualTo(courts + 1);
        jdbc.update("DELETE FROM closed_days WHERE venue_id = ?", club.venueId());
        jdbc.update("DELETE FROM managed_courts WHERE id = ?", outdoor);

        // Switched off, its courts are not offered, but a booking made stays and can be cancelled.
        String id = booked(ana, "19:00").path("id").asString();
        store.setAppBookings(club.venueId(), false);
        v = ok(call(ana.token(), "GET", "/api/v1/venues/" + listed, null));
        assertThat(v.path("courtBooking").isNull()).isTrue();
        assertProblem(times(ana, 60, ""), 404, "venue-not-bookable");
        assertProblem(call(ana.token(), "POST", MINE, wanted("10:00", 60, 100)), 404, "venue-not-bookable");
        assertProblem(move(ana, id, "10:00", 60, 100), 409, "app-bookings-off");
        assertThat(ok(call(ana.token(), "POST", MINE + "/" + id + "/cancel", null))
                        .path("status")
                        .asString())
                .isEqualTo("cancelled");
    }

    @Test
    void theClubSeesTheNameAndTheNumberOnlyWhenLinked() throws Exception {
        Person ana = person("ana", "ro");
        Person vlad = person("vlad", "ro");
        link(vlad, "40700000222");
        JsonNode anas = booked(ana, "10:00");
        JsonNode vlads = booked(vlad, "11:00");

        Booking first =
                store.booking(UUID.fromString(anas.path("id").asString())).orElseThrow();
        assertThat(first.source()).isEqualTo("app");
        assertThat(first.customerName()).isEqualToIgnoringCase("ana");
        assertThat(first.customerPhone()).isNull();
        assertThat(store.booking(UUID.fromString(vlads.path("id").asString()))
                        .orElseThrow()
                        .customerPhone())
                .isEqualTo("+40700000222");
        assertThat(vlads.toString()).doesNotContain("700000222");

        HttpResponse<String> schedule =
                call(club.token(), "GET", "/api/v1/management/schedule?from=" + day + "&to=" + day, null);
        assertThat(schedule.body()).contains("\"source\":\"app\"");
    }

    @Test
    void aMemberPaysTheMembersPrice() throws Exception {
        prices.replace(
                club.venueId(),
                List.of(new CourtPrices.Rule(
                        false, List.of(), List.of(1, 2, 3, 4, 5, 6, 7), 0, 1440, null, null, 150, 130)));
        members.add(club.venueId(), "Ionescu", "0700 000 333", day.minusDays(1), day.plusDays(20));
        Person member = person("ioana", "ro");
        link(member, "40700000333");

        HttpResponse<String> r = times(member, 60, "");
        assertThat(time(r, "10:00").path("priceRon").asInt()).isEqualTo(130);
        assertThat(ok(r).path("memberUntil").asString())
                .isEqualTo(day.plusDays(20).toString());
        assertThat(time(times(person("vlad", "ro"), 60, ""), "10:00")
                        .path("priceRon")
                        .asInt())
                .isEqualTo(150);
        assertProblem(call(member.token(), "POST", MINE, wanted("10:00", 60, 150)), 409, "price-changed");
        HttpResponse<String> made = call(member.token(), "POST", MINE, wanted("10:00", 60, 130));
        assertThat(made.statusCode()).as(made.body()).isEqualTo(201);
        assertThat(json.readTree(made.body()).path("member").asBoolean()).isTrue();
    }

    @Test
    void theAppTheBotAndAnAdminAtTheSameMoment() throws Exception {
        Person ana = person("ana", "ro");
        Instant start = Instant.parse(
                java.time.OffsetDateTime.parse(at(day, "19:00")).toInstant().toString());
        store.setWhatsApp(club.venueId(), true);
        for (int round = 0; round < 5; round++) {
            Instant at = start.minusSeconds(round * 7200L);
            String time = at.atZone(Availability.ZONE).toLocalTime().toString();
            List<Callable<Boolean>> tries = new ArrayList<>();
            for (int i = 0; i < 3; i++) {
                String phone = "+4070000055" + i;
                tries.add(() ->
                        call(ana.token(), "POST", MINE, wanted(time, 60, 100)).statusCode() == 201);
                tries.add(() -> players.book(
                                        club.venueId(),
                                        new PlayerBookings.Player("whatsapp", null, "Dan", phone),
                                        new PlayerBookings.Wanted("tennis", at, 60, 100),
                                        UUID.randomUUID())
                                .refusal()
                        == null);
                tries.add(() -> {
                    ObjectNode in = json.createObjectNode()
                            .put("customerName", "Telefon " + phone)
                            .put("courtId", court.toString())
                            .put("startsAt", at(day, time))
                            .put("lengthMinutes", 60);
                    return call(club.token(), "POST", "/api/v1/management/bookings", in)
                                    .statusCode()
                            == 201;
                });
            }
            int won = 0;
            try (ExecutorService pool = Executors.newFixedThreadPool(tries.size())) {
                for (Future<Boolean> f : pool.invokeAll(tries)) {
                    won += f.get() ? 1 : 0;
                }
            }
            assertThat(won).as("round " + round).isEqualTo(1);
        }
    }

    @Test
    void theSameRequestTwiceMakesOneBooking() throws Exception {
        Person ana = person("ana", "ro");
        ObjectNode in = wanted("19:00", 60, 100);
        String id = json.readTree(call(ana.token(), "POST", MINE, in).body())
                .path("id")
                .asString();
        HttpResponse<String> again = call(ana.token(), "POST", MINE, in);
        assertThat(again.statusCode()).isEqualTo(201);
        assertThat(json.readTree(again.body()).path("id").asString()).isEqualTo(id);
        // Someone else with the same key learns nothing about it.
        assertProblem(call(person("vlad", "ro").token(), "POST", MINE, in), 409, "idempotency-key-reused");
        assertProblem(call(ana.token(), "POST", MINE, wanted("19:00", 60, 100)), 409, "slot-taken");
    }

    @Test
    void everyReasonWhyNot() throws Exception {
        Person ana = person("ana", "ro");
        assertProblem(call(ana.token(), "POST", MINE, wanted("21:30", 60, 100)), 409, "closed");
        assertProblem(call(ana.token(), "POST", MINE, wanted("19:10", 60, 100)), 409, "not-on-the-grid");
        assertProblem(call(ana.token(), "POST", MINE, wanted("19:00", 45, 100)), 409, "length-not-offered");
        assertProblem(
                call(ana.token(), "POST", MINE, wanted("19:00", 60, 100).put("sportId", "padel")),
                409,
                "sport-not-offered");
        assertProblem(
                call(
                        ana.token(),
                        "POST",
                        MINE,
                        wanted("19:00", 60, 100).put("startsAt", at(day.plusDays(40), "19:00"))),
                409,
                "too-far-ahead");
        assertProblem(
                call(
                        ana.token(),
                        "POST",
                        MINE,
                        wanted("19:00", 60, 100).put("startsAt", at(day.minusDays(4), "19:00"))),
                409,
                "too-soon");
        assertProblem(times(ana, 45, ""), 400, "validation");
        assertThat(call(null, "GET", MINE + "?when=upcoming", null).statusCode())
                .isEqualTo(401);
        for (int i = 0; i < 10; i++) {
            booked(ana, "%02d:00".formatted(8 + i));
        }
        assertProblem(call(ana.token(), "POST", MINE, wanted("20:00", 60, 100)), 409, "too-many-bookings");
    }

    @Test
    void movingGivesUpTheOldTimeOnlyForTheNewOne() throws Exception {
        Person ana = person("ana", "ro");
        Person vlad = person("vlad", "ro");
        String id = booked(ana, "18:00").path("id").asString();
        booked(vlad, "20:00");

        assertProblem(move(ana, id, "19:30", 60, 100), 409, "slot-taken");
        assertThat(ok(call(ana.token(), "GET", MINE + "/" + id, null))
                        .path("startsAt")
                        .asString())
                .startsWith(java.time.OffsetDateTime.parse(at(day, "18:00"))
                        .toInstant()
                        .toString()
                        .substring(0, 16));

        // Its own time counts as free for its player when moving, and for nobody else.
        assertThat(time(times(ana, 90, ""), "18:30").path("priceRon").isNull()).isTrue();
        assertThat(time(times(ana, 90, "&moving=" + id), "18:30")
                        .path("priceRon")
                        .asInt())
                .isEqualTo(150);
        assertProblem(times(vlad, 90, "&moving=" + id), 404, "booking-not-found");
        JsonNode moved = ok(move(ana, id, "18:30", 90, 150));
        assertThat(moved.path("lengthMinutes").asInt()).isEqualTo(90);
        assertThat(moved.path("priceRon").asInt()).isEqualTo(150);
        assertThat(time(times(vlad, 60, ""), "17:30").path("priceRon").asInt()).isEqualTo(100);

        // The player moved it themself: nobody tells them, but the confirmation is of the new time only.
        dispatcher.dispatch();
        assertThat(notifications(ana)).singleElement().satisfies(n -> {
            assertThat(n.path("type").asString()).isEqualTo("court_booking_made");
            assertThat(n.path("text").asString()).contains(", 18:30-20:00.", "150 RON");
        });
    }

    /** COURTAL-373 */
    @Test
    void whatThePlayerBookedIsConfirmedAMinuteLater() throws Exception {
        Person ana = person("ana", "ro");
        String id = booked(ana, "18:00").path("id").asString();
        assertThat(notifications(ana)).singleElement().satisfies(n -> {
            assertThat(n.path("read").asBoolean()).isTrue();
            assertThat(n.path("courtBookingId").asString()).isEqualTo(id);
            assertThat(n.path("text").asString())
                    .startsWith("Ai rezervat: Teren 1, Baza mihai, ")
                    .contains(", 18:00-19:00.\n100 RON, plătești la bază. O poți muta sau anula până ")
                    .endsWith(", la 14:00.");
        });
        String waiting =
                "SELECT count(*) FROM notification_deliveries d JOIN notifications n ON n.id = d.notification_id"
                        + " WHERE n.user_id = ? AND d.channel = 'email'";
        assertThat(jdbc.queryForObject(
                        waiting + " AND d.due_at > now() + interval '30 seconds'", Integer.class, ana.id()))
                .isEqualTo(1);

        // Cancelled before the email went out: nothing is sent.
        ok(call(ana.token(), "POST", MINE + "/" + id + "/cancel", null));
        assertThat(jdbc.queryForObject(waiting, Integer.class, ana.id())).isZero();
        assertThat(notifications(ana)).isEmpty();
    }

    @Test
    void movingStaysOnItsCourtWhenThatIsFree() throws Exception {
        Person ana = person("ana", "ro");
        UUID second = store.addCourt(club.venueId(), "Teren 2", List.of("tennis"), "clay", false, 100);
        booked(person("vlad", "ro"), "18:00");
        JsonNode mine = booked(ana, "18:00");
        assertThat(mine.path("courtName").asString()).isEqualTo("Teren 2");
        JsonNode moved = ok(move(ana, mine.path("id").asString(), "20:00", 60, 100));
        assertThat(moved.path("courtName").asString()).isEqualTo("Teren 2");
        assertThat(store.booking(UUID.fromString(mine.path("id").asString()))
                        .orElseThrow()
                        .courtId())
                .isEqualTo(second);
    }

    @Test
    void afterTheNoticeOnlyTheVenueCanChangeIt() throws Exception {
        Person ana = person("ana", "ro");
        String id = booked(ana, "19:00").path("id").asString();
        jdbc.update("UPDATE managed_venues SET cancel_notice_minutes = 10080 WHERE id = ?", club.venueId());
        assertProblem(call(ana.token(), "POST", MINE + "/" + id + "/cancel", null), 409, "too-late-to-change");
        assertProblem(move(ana, id, "20:00", 60, 100), 409, "too-late-to-change");
    }

    @Test
    void myBookingsAreMineAndMyNumbers() throws Exception {
        Person ana = person("ana", "ro");
        Person vlad = person("vlad", "ro");
        link(ana, "40700000111");
        store.setWhatsApp(club.venueId(), true);
        String app = booked(ana, "19:00").path("id").asString();
        Booking whatsapp = players.book(
                        club.venueId(),
                        new PlayerBookings.Player("whatsapp", null, "Ana", "+40700000111"),
                        new PlayerBookings.Wanted(
                                "tennis",
                                java.time.OffsetDateTime.parse(at(day, "10:00")).toInstant(),
                                60,
                                100),
                        UUID.randomUUID())
                .booking();
        String gone = booked(ana, "12:00").path("id").asString();
        ok(call(ana.token(), "POST", MINE + "/" + gone + "/cancel", null));
        assertProblem(move(ana, gone, "13:00", 60, 100), 409, "booking-cancelled");

        // Two pages of one, soonest first.
        JsonNode first = ok(call(ana.token(), "GET", MINE + "?when=upcoming&limit=1", null));
        assertThat(ids(first)).containsExactly(whatsapp.id().toString());
        JsonNode second = ok(call(
                ana.token(),
                "GET",
                MINE + "?when=upcoming&limit=1&cursor="
                        + first.path("nextCursor").asString(),
                null));
        assertThat(ids(second)).containsExactly(app);
        assertThat(second.path("nextCursor").isNull()).isTrue();
        JsonNode past = ok(call(ana.token(), "GET", MINE + "?when=past", null));
        assertThat(ids(past)).containsExactly(gone);
        assertThat(past.path("items").get(0).path("cancelledBy").asString()).isEqualTo("me");

        assertThat(ids(ok(call(vlad.token(), "GET", MINE + "?when=upcoming", null))))
                .isEmpty();
        assertProblem(call(vlad.token(), "GET", MINE + "/" + app, null), 404, "booking-not-found");
        assertProblem(call(vlad.token(), "POST", MINE + "/" + app + "/cancel", null), 404, "booking-not-found");
        // The number moves to another account: the bookings made in the app stay with the one who made them.
        jdbc.update("DELETE FROM whatsapp_links WHERE user_id = ?", ana.id());
        link(vlad, "40700000111");
        assertThat(ids(ok(call(vlad.token(), "GET", MINE + "?when=upcoming", null))))
                .containsExactly(whatsapp.id().toString());
    }

    private static List<String> ids(JsonNode page) {
        List<String> out = new ArrayList<>();
        page.path("items").forEach(i -> out.add(i.path("id").asString()));
        return out;
    }

    private List<JsonNode> notifications(Person p) throws Exception {
        List<JsonNode> out = new ArrayList<>();
        ok(call(p.token(), "GET", "/api/v1/me/notifications", null))
                .path("items")
                .forEach(out::add);
        return out;
    }

    @Test
    void thePlayerHearsWhatTheVenueDid() throws Exception {
        Person ana = person("ana", "ro");
        String id = booked(ana, "19:00").path("id").asString();
        Booking b = store.booking(UUID.fromString(id)).orElseThrow();
        b = staff.change(
                club.venueId(),
                b.id(),
                new CalendarBookings.BookingChange(
                        b.version(), null, null, null, null, b.startsAt().plusSeconds(3600), null, null, null));
        dispatcher.dispatch();
        dispatcher.dispatch();
        assertThat(notifications(ana)).singleElement().satisfies(n -> {
            assertThat(n.path("type").asString()).isEqualTo("court_booking_moved");
            assertThat(n.path("text").asString())
                    .startsWith("Baza mihai ți-a mutat rezervarea: ")
                    .endsWith(", la 20:00, Teren 1.");
            assertThat(n.path("courtBookingId").asString()).isEqualTo(id);
        });
        // Paid at reception (COURTAL-390).
        b = staff.change(
                club.venueId(),
                b.id(),
                new CalendarBookings.BookingChange(b.version(), null, null, null, null, null, null, true, null));
        assertThat(ok(call(ana.token(), "GET", MINE + "/" + id, null))
                        .path("paid")
                        .asBoolean())
                .isTrue();
        staff.cancel(club.venueId(), b.id(), b.version());
        dispatcher.dispatch();
        assertThat(notifications(ana))
                .extracting(n -> n.path("type").asString())
                .containsExactlyInAnyOrder("court_booking_moved", "court_booking_cancelled");
        assertThat(notifications(ana))
                .extracting(n -> n.path("text").asString())
                .anyMatch(text -> text.endsWith(", la 20:00. O plătiseși deja. Pentru bani, vorbește cu baza."));
        assertThat(ok(call(ana.token(), "GET", MINE + "/" + id, null))
                        .path("cancelledBy")
                        .asString())
                .isEqualTo("venue");
    }

    @Test
    void deletingTheAccountFreesTheCourtAndForgetsTheName() throws Exception {
        Person ana = person("ana", "ro");
        link(ana, "40700000444");
        UUID coming = UUID.fromString(booked(ana, "19:00").path("id").asString());
        UUID played = UUID.fromString(booked(ana, "10:00").path("id").asString());
        jdbc.update(
                "UPDATE court_bookings SET starts_at = starts_at - interval '5 days', ends_at = ends_at - interval '5 days' WHERE id = ?",
                played);

        HttpResponse<String> r = call(ana.token(), "DELETE", "/api/v1/me?confirm=true", null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(204);

        assertThat(store.booking(coming).orElseThrow().status()).isEqualTo("cancelled");
        assertThat(store.booking(played).orElseThrow().status()).isEqualTo("confirmed");
        for (UUID id : List.of(coming, played)) {
            Booking b = store.booking(id).orElseThrow();
            assertThat(b.customerName()).isNull();
            assertThat(b.customerPhone()).isNull();
            assertThat(b.userId()).isNull();
        }
    }

    @Test
    void forgettingAVenuesCustomersTakesTheirAccountsOffToo() throws Exception {
        Person ana = person("ana", "ro");
        UUID id = UUID.fromString(booked(ana, "19:00").path("id").asString());
        ok(call(team().token(), "POST", "/api/v1/management/venues/" + club.venueId() + "/anonymise", null));
        assertThat(store.booking(id).orElseThrow().userId()).isNull();
        assertThat(store.booking(id).orElseThrow().customerName()).isNull();
    }
}
