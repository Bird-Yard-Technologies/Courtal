package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameSeries;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.notification.GameReminders;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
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

/** A game and its court, booked, moved and cancelled together (COURTAL-275, decision D35). */
class GamesWithACourtTest extends ManagementTestSupport {

    private static final String MINE = "/api/v1/me/court-bookings";

    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(3);

    @Autowired
    CalendarBookings staff;

    @Autowired
    CalendarEventDispatcher dispatcher;

    @Autowired
    GameSeries series;

    @Autowired
    GameReminders gameReminders;

    @Autowired
    CourtReminders courtReminders;

    private String listed;
    private Admin club;
    private Person ana;
    private Person vlad;

    /** A club in Courtal's list with one tennis court at 100 an hour, open 08:00 to 22:00, taking app bookings. */
    @BeforeEach
    void club() throws Exception {
        club = admin("mihai");
        store.addCourt(club.venueId(), "Teren 1", List.of("tennis"), "clay", false, 100);
        listed = "t-" + UUID.randomUUID().toString().substring(0, 8);
        jdbc.update("""
                INSERT INTO venues SELECT (jsonb_populate_record(v, jsonb_build_object('id', ?::text))).*
                FROM venues v ORDER BY v.id LIMIT 1
                """, listed);
        jdbc.update("INSERT INTO venue_sports (venue_id, sport_id) VALUES (?, 'tennis')", listed);
        jdbc.update("UPDATE managed_venues SET courtal_venue_id = ? WHERE id = ?", listed, club.venueId());
        store.setAppBookings(club.venueId(), true);
        ana = person("ana", "ro");
        vlad = person("vlad", "ro");
    }

    /** Other tests count the venues in the list. */
    @AfterEach
    void unlist() {
        jdbc.update("DELETE FROM games");
        jdbc.update("UPDATE managed_venues SET courtal_venue_id = NULL WHERE courtal_venue_id = ?", listed);
        jdbc.update("DELETE FROM venue_sports WHERE venue_id = ?", listed);
        jdbc.update("DELETE FROM venues WHERE id = ?", listed);
    }

    // ---------------------------------------------------------------- helpers

    private ObjectNode game(String time) {
        return singles(day, time).put("venueId", listed);
    }

    private ObjectNode with(ObjectNode game, String action) {
        ObjectNode court = game.putObject("courtBooking").put("action", action);
        if (action.equals("book") || action.equals("move")) {
            court.put("priceRon", 100);
        }
        if (action.equals("book")) {
            court.put("idempotencyKey", UUID.randomUUID().toString());
        }
        return game;
    }

    private HttpResponse<String> post(Person p, ObjectNode game) throws Exception {
        return call(p.token(), "POST", "/api/v1/games", game);
    }

    private HttpResponse<String> edit(Person p, JsonNode game, ObjectNode body) throws Exception {
        return call(p.token(), "PUT", "/api/v1/games/" + game.path("id").asString(), body);
    }

    private HttpResponse<String> cancel(Person p, JsonNode game, String query) throws Exception {
        return call(p.token(), "POST", "/api/v1/games/" + game.path("id").asString() + "/cancel" + query, null);
    }

    private String booked(Person p, String time) throws Exception {
        ObjectNode in = json.createObjectNode()
                .put("venueId", listed)
                .put("sportId", "tennis")
                .put("startsAt", at(day, time))
                .put("lengthMinutes", 60)
                .put("priceRon", 100)
                .put("idempotencyKey", UUID.randomUUID().toString());
        return ok(call(p.token(), "POST", MINE, in)).path("id").asString();
    }

    private Booking courtOf(JsonNode game) {
        return store.booking(UUID.fromString(
                        game.path("courtBooking").path("bookingId").asString()))
                .orElseThrow();
    }

    private Booking booking(String id) {
        return store.booking(UUID.fromString(id)).orElseThrow();
    }

    private boolean starts(Booking b, String time) {
        return b.startsAt().equals(OffsetDateTime.parse(at(day, time)).toInstant());
    }

    private int count(String table) {
        return jdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class);
    }

    private int coming() {
        return jdbc.queryForObject(
                "SELECT count(*) FROM court_bookings WHERE venue_id = ? AND status = 'confirmed'",
                Integer.class,
                club.venueId());
    }

    private JsonNode notification(Person p) throws Exception {
        JsonNode all =
                ok(call(p.token(), "GET", "/api/v1/me/notifications", null)).path("items");
        assertThat(all).hasSize(1);
        return all.get(0);
    }

    private Booking venueMoves(Booking b, String time) {
        return staff.change(
                club.venueId(),
                b.id(),
                new CalendarBookings.BookingChange(
                        b.version(),
                        null,
                        null,
                        null,
                        null,
                        OffsetDateTime.parse(at(day, time)).toInstant(),
                        null,
                        null,
                        null));
    }

    // ---------------------------------------------------------------- organising

    @Test
    void theGameAndItsCourtInOneStep() throws Exception {
        JsonNode game = create(ana, with(game("19:00"), "book"));
        Booking b = courtOf(game);

        assertThat(b.status()).isEqualTo("confirmed");
        assertThat(b.source()).isEqualTo("app");
        assertThat(b.userId()).isEqualTo(ana.id());
        assertThat(starts(b, "19:00")).isTrue();
        assertThat(game.path("courtBooking").path("courtName").asString()).isEqualTo("Teren 1");
        JsonNode mine = ok(call(ana.token(), "GET", MINE + "/" + b.id(), null));
        assertThat(mine.path("gameId").asString()).isEqualTo(game.path("id").asString());

        // Everyone sees that there is a court; only the organiser sees which booking it is.
        assertThat(ok(detail(ana, game)).path("courtBooking").path("bookingId").asString())
                .isEqualTo(b.id().toString());
        JsonNode seen = ok(detail(vlad, game)).path("courtBooking");
        assertThat(seen.path("courtName").asString()).isEqualTo("Teren 1");
        assertThat(seen.path("bookingId").isNull()).isTrue();
        assertProblem(call(vlad.token(), "POST", MINE + "/" + b.id() + "/cancel", null), 404, "booking-not-found");
    }

    @Test
    void theGameIsRemindedAtTheCourtsTimesAndTheOneWhoBookedOnce() throws Exception {
        JsonNode game = create(ana, with(game("19:00").put("linkJoin", "instant"), "book"));
        ok(joinByLink(vlad, game, null));
        Instant start = OffsetDateTime.parse(at(day, "19:00")).toInstant();
        Instant dayBefore = start.atZone(Availability.ZONE).minusDays(1).toInstant();
        Instant hoursBefore = start.minus(Duration.ofHours(3));
        for (Instant now : List.of(dayBefore, hoursBefore, start.minus(Duration.ofHours(2)))) {
            gameReminders.sendDue(now);
            courtReminders.sendDue(now);
        }
        assertThat(reminders(vlad)).hasSize(2).allMatch(t -> t.startsWith("game_reminder: "));
        assertThat(reminders(vlad).getLast()).endsWith("începe la 19:00, peste 3 ore");
        assertThat(reminders(ana))
                .hasSize(2)
                .allMatch(t -> t.startsWith("court_booking_reminder: Ai teren "))
                .first()
                .asString()
                .contains("mâine la 19:00: Teren 1, ");
    }

    private List<String> reminders(Person who) {
        return jdbc.queryForList(
                "SELECT type || ': ' || text FROM notifications WHERE user_id = ? AND type LIKE '%reminder'"
                        + " ORDER BY created_at",
                String.class, who.id());
    }

    @Test
    void aCourtThatCannotBeHadLeavesNoGame() throws Exception {
        booked(vlad, "19:00");
        assertProblem(post(ana, with(game("19:00").put("repeat", "weekly"), "book")), 409, "slot-taken");
        assertProblem(post(ana, with(game("21:30"), "book")), 409, "closed");
        ObjectNode cheaper = with(game("10:00"), "book");
        ((ObjectNode) cheaper.get("courtBooking")).put("priceRon", 90);
        assertProblem(post(ana, cheaper), 409, "price-changed");
        assertProblem(post(ana, with(game("10:00"), "move")), 400, "validation");
        assertProblem(post(ana, with(singles(day, "10:00"), "book")), 400, "validation");

        assertThat(count("games")).isZero();
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM game_series WHERE organiser_id = ?", Integer.class, ana.id()))
                .isZero();
        assertThat(coming()).isEqualTo(1);
    }

    @Test
    void aGameThatCannotBeMadeBooksNoCourt() throws Exception {
        assertThat(post(ana, with(game("19:00").put("levelId", "nope"), "book")).statusCode())
                .isEqualTo(400);
        assertThat(coming()).isZero();
    }

    @Test
    void theSameRequestTwiceMakesOneGame() throws Exception {
        ObjectNode in = with(game("19:00"), "book");
        String id = create(ana, in).path("id").asString();
        assertThat(create(ana, in).path("id").asString()).isEqualTo(id);
        assertThat(count("games")).isEqualTo(1);
        assertProblem(post(vlad, in), 409, "idempotency-key-reused");
        assertThat(count("games")).isEqualTo(1);
    }

    @Test
    void severalAtOnceGetOneGameForEachCourt() throws Exception {
        store.addCourt(club.venueId(), "Teren 2", List.of("tennis"), "clay", false, 100);
        List<Callable<Integer>> tries = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            Person p = i % 2 == 0 ? ana : vlad;
            tries.add(() -> post(p, with(game("19:00"), "book")).statusCode());
        }
        List<Integer> answers = new ArrayList<>();
        try (ExecutorService pool = Executors.newFixedThreadPool(tries.size())) {
            for (Future<Integer> f : pool.invokeAll(tries)) {
                answers.add(f.get());
            }
        }
        assertThat(answers).containsOnly(201, 409);
        assertThat(answers.stream().filter(a -> a == 201)).hasSize(2);
        assertThat(count("games")).isEqualTo(2);
        assertThat(coming()).isEqualTo(2);
    }

    /** COURTAL-421. */
    @Test
    void whatIHaveAtATimeIsToldOnce() throws Exception {
        JsonNode game = create(ana, with(game("19:00"), "book"));
        String only = game.path("id").asString();
        JsonNode at = plans(ana, "18:30", "");
        assertThat(at).as("a game with its court is one thing").hasSize(1);
        assertThat(at.get(0).path("kind").asString()).isEqualTo("game");
        assertThat(at.get(0).path("title").isNull()).isFalse();
        assertThat(plans(ana, "18:00", "")).as("ends when it starts").isEmpty();
        assertThat(plans(ana, "18:30", "&exceptGameId=" + only)).isEmpty();
        assertThat(plans(ana, "18:30", "&exceptBookingId=" + courtOf(game).id()))
                .isEmpty();
        assertThat(plans(vlad, "18:30", "")).as("somebody else's").isEmpty();

        store.addCourt(club.venueId(), "Teren 2", List.of("tennis"), "clay", false, 100);
        booked(vlad, "19:00");
        JsonNode court = plans(vlad, "19:30", "");
        assertThat(court).hasSize(1);
        assertThat(court.get(0).path("kind").asString()).isEqualTo("court");
        assertThat(court.get(0).path("venueName").asString()).isNotBlank();

        ok(cancel(ana, game, "?cancelCourt=true"));
        assertThat(plans(ana, "19:00", "")).isEmpty();
    }

    private JsonNode plans(Person p, String time, String more) throws Exception {
        return ok(call(
                p.token(),
                "GET",
                "/api/v1/me/same-time?day=" + day + "&startTime=" + time + "&lengthMinutes=60" + more,
                null));
    }

    @Test
    void aBookingAlreadyMadeBecomesAGame() throws Exception {
        String id = booked(ana, "19:00");
        ObjectNode in = with(game("19:00"), "use");
        ((ObjectNode) in.get("courtBooking")).put("bookingId", id);

        ObjectNode other = with(game("18:00"), "use");
        ((ObjectNode) other.get("courtBooking")).put("bookingId", id);
        assertProblem(post(ana, other), 400, "validation");
        assertProblem(post(vlad, in), 400, "validation");
        assertThat(count("games")).isZero();

        JsonNode game = create(ana, in);
        assertThat(game.path("courtBooking").path("bookingId").asString()).isEqualTo(id);
        assertProblem(post(ana, in), 409, "booked-for-a-game");
        assertThat(count("games")).isEqualTo(1);
    }

    @Test
    void theNextGameOfASeriesHasNoCourtYet() throws Exception {
        JsonNode first = create(ana, with(game("19:00").put("repeat", "weekly"), "book"));
        assertThat(series.createDue(day.plusDays(4))).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM games WHERE court_booking_id IS NULL", Integer.class))
                .isEqualTo(1);
        assertThat(courtOf(first).status()).isEqualTo("confirmed");
    }

    // ---------------------------------------------------------------- changing

    @Test
    void movingTheGameMovesTheCourtOnlyWhenTheNewTimeIsFree() throws Exception {
        JsonNode game = create(ana, with(game("19:00"), "book"));
        Booking b = courtOf(game);
        booked(vlad, "10:00");

        // Another time without saying what happens to the court, a taken one, and another place.
        assertProblem(edit(ana, game, game("12:00")), 409, "court-booked");
        assertProblem(edit(ana, game, with(game("10:00"), "move")), 409, "slot-taken");
        assertProblem(edit(ana, game, with(singles(day, "12:00"), "move")), 400, "validation");
        assertProblem(
                call(
                        ana.token(),
                        "POST",
                        MINE + "/" + b.id() + "/move",
                        json.createObjectNode()
                                .put("startsAt", at(day, "12:00"))
                                .put("lengthMinutes", 60)
                                .put("priceRon", 100)),
                409,
                "booked-for-a-game");
        JsonNode same =
                ok(call(ana.token(), "GET", "/api/v1/games/" + game.path("id").asString(), null));
        assertThat(same.path("startsAt")).isEqualTo(game.path("startsAt"));
        assertThat(starts(courtOf(same), "19:00")).isTrue();

        JsonNode moved = ok(edit(ana, game, with(game("12:00"), "move")));
        assertThat(courtOf(moved).id()).isEqualTo(b.id());
        assertThat(starts(courtOf(moved), "12:00")).isTrue();
        assertThat(coming()).isEqualTo(2);

        // An edit that moves nothing needs no word about the court.
        assertThat(courtOf(ok(edit(ana, game, game("12:00").put("levelId", "adv"))))
                        .id())
                .isEqualTo(b.id());
    }

    @Test
    void theGameCanGoOnWithoutTheCourt() throws Exception {
        JsonNode game = create(ana, with(game("19:00"), "book"));
        String id = courtOf(game).id().toString();
        JsonNode left = ok(edit(ana, game, with(game("12:00"), "leave")));
        assertThat(left.path("courtBooking").isMissingNode()
                        || left.path("courtBooking").isNull())
                .isTrue();
        assertThat(booking(id).status()).isEqualTo("confirmed");
        assertThat(ok(call(ana.token(), "GET", MINE + "/" + id, null))
                        .path("gameId")
                        .isNull())
                .isTrue();

        JsonNode again = ok(edit(ana, game, with(game("12:00"), "book")));
        Booking second = courtOf(again);
        ok(edit(ana, game, with(game("13:00"), "cancel")));
        assertThat(booking(second.id().toString()).status()).isEqualTo("cancelled");
    }

    /** COURTAL-368. */
    @Test
    void thePlayersHearThatTheCourtIsCancelled() throws Exception {
        JsonNode game = create(ana, with(game("19:00").put("linkJoin", "instant"), "book"));
        ok(joinByLink(vlad, game, null));
        jdbc.update("DELETE FROM notifications");

        ok(call(ana.token(), "POST", MINE + "/" + courtOf(game).id() + "/cancel", null));
        JsonNode told = notification(vlad);
        assertThat(told.path("type").asString()).isEqualTo("game_changed");
        assertThat(told.path("text").asString())
                .startsWith("Ana a anulat terenul rezervat pentru ")
                .endsWith(" Meciul rămâne.");
        // COURTAL-418: the game says so too, until the organiser changes it.
        String path = "/api/v1/games/" + game.path("id").asString() + "/detail";
        assertThat(ok(call(vlad.token(), "GET", path, null))
                        .path("courtCancelled")
                        .asBoolean())
                .isTrue();
        ok(edit(ana, game, game("19:00").put("linkJoin", "instant")));
        assertThat(ok(call(vlad.token(), "GET", path, null))
                        .path("courtCancelled")
                        .asBoolean())
                .isFalse();

        // A game cancelled with its court says only that.
        JsonNode other = create(ana, with(game("12:00").put("linkJoin", "instant"), "book"));
        ok(joinByLink(vlad, other, null));
        jdbc.update("DELETE FROM notifications");
        ok(cancel(ana, other, "?cancelCourt=true"));
        assertThat(notification(vlad).path("type").asString()).isEqualTo("game_cancelled");
    }

    @Test
    void cancellingTheGameKeepsOrCancelsTheCourt() throws Exception {
        JsonNode keeps = create(ana, with(game("19:00"), "book"));
        String kept = courtOf(keeps).id().toString();
        ok(cancel(ana, keeps, ""));
        assertThat(booking(kept).status()).isEqualTo("confirmed");

        // The court is theirs again: for another game, or to cancel.
        ObjectNode in = with(game("19:00"), "use");
        ((ObjectNode) in.get("courtBooking")).put("bookingId", kept);
        JsonNode both = create(ana, in);
        ok(cancel(ana, both, "?cancelCourt=true"));
        assertThat(booking(kept).status()).isEqualTo("cancelled");
        assertThat(booking(kept).cancelledBy()).isEqualTo("customer");
    }

    @Test
    void tooLateToCancelTheCourtLeavesTheGameToo() throws Exception {
        JsonNode game = create(ana, with(game("19:00"), "book"));
        jdbc.update("UPDATE managed_venues SET cancel_notice_minutes = 10080 WHERE id = ?", club.venueId());
        assertProblem(cancel(ana, game, "?cancelCourt=true"), 409, "too-late-to-change");
        assertThat(ok(call(
                                ana.token(),
                                "GET",
                                "/api/v1/games/" + game.path("id").asString(),
                                null))
                        .path("status")
                        .asString())
                .isEqualTo("scheduled");
        ok(cancel(ana, game, ""));
    }

    // ---------------------------------------------------------------- the venue

    @Test
    void theOrganiserHearsThatTheVenueMovedTheCourt() throws Exception {
        JsonNode game = create(ana, with(game("19:00"), "book"));
        venueMoves(courtOf(game), "20:00");
        dispatcher.dispatch();

        JsonNode n = notification(ana);
        assertThat(n.path("type").asString()).isEqualTo("court_booking_moved");
        assertThat(n.path("text").asString())
                .contains(", 20:00-")
                .endsWith(", Teren 1. Schimbă și ora meciului.");
        assertThat(n.path("gameId").asString()).isEqualTo(game.path("id").asString());

        // The game follows the court: its new time fits, so there is nothing to say about it.
        JsonNode fixed = ok(edit(ana, game, game("20:00")));
        assertThat(starts(courtOf(fixed), "20:00")).isTrue();
    }

    @Test
    void theOrganiserHearsThatTheVenueCancelledTheCourt() throws Exception {
        JsonNode game = create(ana, with(game("19:00"), "book"));
        Booking b = courtOf(game);
        staff.cancel(club.venueId(), b.id(), b.version());
        dispatcher.dispatch();

        assertThat(notification(ana).path("text").asString())
                .startsWith("Baza mihai ți-a anulat rezervarea de ")
                .endsWith(", la 19:00. Meciul tău nu mai are teren.");
        JsonNode now =
                ok(call(ana.token(), "GET", "/api/v1/games/" + game.path("id").asString(), null));
        assertThat(now.path("status").asString()).isEqualTo("scheduled");
        assertThat(now.path("courtBooking").isObject()).isFalse();
        // Another court for the same game.
        assertThat(courtOf(ok(edit(ana, game, with(game("19:00"), "book")))).status())
                .isEqualTo("confirmed");
    }

    @Test
    void deletingTheAccountLeavesNoCourtBehind() throws Exception {
        JsonNode game = create(ana, with(game("19:00"), "book"));
        Booking b = courtOf(game);
        HttpResponse<String> r = call(ana.token(), "DELETE", "/api/v1/me?confirm=true", null);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(204);
        assertThat(booking(b.id().toString()).status()).isEqualTo("cancelled");
    }
}
