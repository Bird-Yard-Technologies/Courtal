package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import app.courtal.management.Availability;
import app.courtal.management.Availability.Interval;
import app.courtal.management.CalendarBookings;
import app.courtal.management.CalendarStore;
import app.courtal.management.CourtReminders;
import app.courtal.management.PlayerBookings;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/**
 * Reminders of booked courts (COURTAL-280, decision D35): where each one goes, once each, and never both on WhatsApp and
 * in Courtal. The job is run with "now" moved to each reminder's time; the bookings are made now.
 */
class CourtRemindersTest extends IntegrationTest {

    static final FakeMeta META = new FakeMeta();
    static final String PHONE = "+40733000111";
    static final String DIGITS = "40733000111";

    @DynamicPropertySource
    static void meta(DynamicPropertyRegistry registry) {
        registry.add("courtal.whatsapp.graph-url", META::url);
        registry.add("courtal.whatsapp.templates.reminder", () -> "booking_reminder");
    }

    @AfterAll
    static void stop() {
        META.close();
    }

    @Autowired
    CourtReminders reminders;

    @Autowired
    CalendarStore store;

    @Autowired
    CalendarBookings staff;

    @Autowired
    PlayerBookings players;

    @Autowired
    InAppCalendar calendar;

    @Autowired
    WhatsAppChats chats;

    @Autowired
    JdbcTemplate jdbc;

    private UUID venue;
    private UUID court;
    private UUID ana;
    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(3);
    private final Instant start = at("19:00");
    private final Instant dayBefore =
            day.minusDays(1).atTime(19, 0).atZone(Availability.ZONE).toInstant();
    private final Instant hoursBefore = at("16:00");

    private Instant at(String time) {
        return day.atTime(LocalTime.parse(time)).atZone(Availability.ZONE).toInstant();
    }

    @BeforeEach
    void venue() {
        META.clear();
        jdbc.update("DELETE FROM court_bookings");
        venue = store.createVenue("r-" + UUID.randomUUID().toString().substring(0, 8), "Baza Gheorgheni", null);
        court = store.addCourt(venue, "Teren 1", List.of("tennis"), null, null, 100);
        Map<Integer, List<Interval>> hours = new HashMap<>();
        for (int d = 1; d <= 7; d++) {
            hours.put(d, List.of(new Interval(7 * 60, 22 * 60)));
        }
        store.setOpeningHours(venue, null, hours);
        store.setWhatsApp(venue, true);
        store.setAppBookings(venue, true);
        ana = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO users (id, email, first_name, language) VALUES (?, ?, 'Ana', 'en')",
                ana,
                "ana." + ana + "@example.com");
    }

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM court_bookings");
        jdbc.update("DELETE FROM users WHERE id = ?", ana);
        jdbc.update("DELETE FROM whatsapp_chats");
        jdbc.update("DELETE FROM whatsapp_reminders_off");
    }

    // ---------------------------------------------------------------- helpers

    private UUID onWhatsApp(Instant at) {
        return calendar.book(venue, new VenueCalendar.NewBooking("tennis", at, 60, "Andrei", PHONE), UUID.randomUUID())
                .booking()
                .id();
    }

    private UUID inApp(Instant at) {
        return players.book(
                        venue, players.inApp(ana), new PlayerBookings.Wanted("tennis", at, 60, null), UUID.randomUUID())
                .orProblem()
                .id();
    }

    private void link() {
        jdbc.update("INSERT INTO whatsapp_links (user_id, phone, linked_at) VALUES (?, ?, now())", ana, DIGITS);
    }

    /** The player wrote to the bot this long ago. */
    private void wrote(Duration ago) {
        chats.with(DIGITS, "ro", chat -> {});
        jdbc.update(
                "UPDATE whatsapp_chats SET last_message_at = ? WHERE phone = ?",
                Timestamp.from(Instant.now().minus(ago)),
                DIGITS);
    }

    private JsonNode message() {
        assertThat(META.sent()).hasSize(1);
        return META.sent().getFirst().body();
    }

    private List<String> inCourtal() {
        return jdbc.queryForList(
                "SELECT type || ': ' || text FROM notifications WHERE type <> 'court_booking_made' AND user_id = ? ORDER BY created_at",
                String.class,
                ana);
    }

    // ---------------------------------------------------------------- tests

    @Test
    void aBookingOnWhatsAppIsRemindedTwiceAndOnceEach() {
        UUID id = onWhatsApp(start);
        wrote(Duration.ofHours(1));

        assertThat(reminders.sendDue(dayBefore.minusSeconds(60))).isZero();
        assertThat(reminders.sendDue(dayBefore)).isEqualTo(1);
        // The next run, or the first one after a restart.
        assertThat(reminders.sendDue(dayBefore.plusSeconds(60))).isZero();
        JsonNode i = message().path("interactive");
        assertThat(message().path("to").asString()).isEqualTo(DIGITS);
        assertThat(i.path("body").path("text").asString())
                .startsWith("Reamintire: ai o rezervare la Baza Gheorgheni. Teren 1, ")
                .contains("19:00-20:00");
        List<String> buttons = new ArrayList<>();
        i.path("action")
                .path("buttons")
                .forEach(b -> buttons.add(b.path("reply").path("id").asString()));
        assertThat(buttons).containsExactly("c:" + id, "menu:mine", "roff");

        META.clear();
        assertThat(reminders.sendDue(hoursBefore)).isEqualTo(1);
        assertThat(reminders.sendDue(hoursBefore.plusSeconds(60))).isZero();
        assertThat(META.sent()).hasSize(1);
        assertThat(reminders.sendDue(start)).isZero();
    }

    @Test
    void aDayAfterTheirLastMessageItIsTheApprovedTemplate() {
        UUID id = onWhatsApp(start);
        wrote(Duration.ofHours(25));

        assertThat(reminders.sendDue(dayBefore)).isEqualTo(1);

        JsonNode t = message().path("template");
        assertThat(message().path("type").asString()).isEqualTo("template");
        assertThat(t.path("name").asString()).isEqualTo("booking_reminder");
        assertThat(t.path("language").path("code").asString()).isEqualTo("ro");
        JsonNode body = t.path("components").path(0).path("parameters");
        assertThat(body.path(0).path("text").asString()).isEqualTo("Baza Gheorgheni");
        assertThat(body.path(1).path("text").asString()).startsWith("Teren 1, ").endsWith("19:00-20:00");
        assertThat(t.path("components")
                        .path(1)
                        .path("parameters")
                        .path(0)
                        .path("payload")
                        .asString())
                .isEqualTo("c:" + id);
    }

    @Test
    void aBookingInTheAppIsRemindedInCourtal() {
        inApp(start);
        assertThat(reminders.sendDue(dayBefore)).isEqualTo(1);
        assertThat(reminders.sendDue(dayBefore)).isZero();
        assertThat(META.sent()).isEmpty();
        assertThat(inCourtal())
                .containsExactly(
                        "court_booking_reminder: You have a court tomorrow at 19:00: Teren 1, Baza Gheorgheni");
    }

    @Test
    void withALinkedNumberItIsWhatsAppOnlyUntilTheyTurnItOff() {
        inApp(start);
        link();
        wrote(Duration.ofHours(1));
        // Booked before the number was linked, and still theirs to cancel there.
        assertThat(calendar.upcoming(PHONE)).hasSize(1);

        assertThat(reminders.sendDue(dayBefore)).isEqualTo(1);
        assertThat(META.sent()).hasSize(1);
        assertThat(inCourtal()).isEmpty();

        META.clear();
        chats.setReminders(DIGITS, false);
        assertThat(reminders.sendDue(hoursBefore)).isEqualTo(1);
        assertThat(META.sent()).isEmpty();
        assertThat(inCourtal())
                .containsExactly("court_booking_reminder: You have a court today at 19:00: Teren 1, Baza Gheorgheni");
    }

    @Test
    void turnedOffWithoutAnAccountThereIsNone() {
        onWhatsApp(start);
        chats.setReminders(DIGITS, false);
        assertThat(reminders.sendDue(dayBefore)).isZero();
        chats.setReminders(DIGITS, true);
        // Its time was settled; the next one comes.
        assertThat(reminders.sendDue(dayBefore.plusSeconds(60))).isZero();
        assertThat(reminders.sendDue(hoursBefore)).isEqualTo(1);
    }

    @Test
    void aMessageThatFailsIsTriedAgainAndThenGoesToCourtal() {
        onWhatsApp(start);
        META.refuse(1);
        assertThat(reminders.sendDue(dayBefore)).isZero();
        assertThat(reminders.sendDue(dayBefore.plusSeconds(60))).isEqualTo(1);
        assertThat(reminders.sendDue(dayBefore.plusSeconds(120))).isZero();
        assertThat(META.sent()).hasSize(2);

        link();
        META.clear();
        META.refuse(3);
        assertThat(reminders.sendDue(hoursBefore)).isZero();
        assertThat(reminders.sendDue(hoursBefore.plusSeconds(60))).isZero();
        assertThat(reminders.sendDue(hoursBefore.plusSeconds(120))).isEqualTo(1);
        assertThat(reminders.sendDue(hoursBefore.plusSeconds(180))).isZero();
        assertThat(META.sent()).hasSize(3);
        assertThat(inCourtal()).hasSize(1);
    }

    @Test
    void oneInterruptedByARestartIsNotSentAgain() {
        UUID id = onWhatsApp(start);
        jdbc.update("""
                INSERT INTO court_booking_reminders (booking_id, moment, starts_at, state, attempts, updated_at)
                VALUES (?, 'day', ?, 'sending', 1, now())
                """, id, Timestamp.from(start));
        assertThat(reminders.sendDue(dayBefore)).isZero();
        assertThat(META.sent()).isEmpty();
    }

    @Test
    void aMovedBookingIsRemindedOfItsNewTimeAndACancelledOneNotAtAll() {
        UUID id = onWhatsApp(start);
        assertThat(reminders.sendDue(dayBefore)).isEqualTo(1);
        CalendarStore.Booking b = store.booking(id).orElseThrow();
        CalendarStore.Booking moved = staff.change(
                venue,
                id,
                new CalendarBookings.BookingChange(b.version(), null, null, null, null, at("21:00"), null, null, null));
        META.clear();
        assertThat(reminders.sendDue(hoursBefore)).isZero();
        assertThat(reminders.sendDue(at("18:00"))).isEqualTo(1);

        staff.cancel(venue, id, moved.version());
        META.clear();
        assertThat(reminders.sendDue(at("18:00"))).isZero();
        assertThat(META.sent()).isEmpty();
    }

    @Test
    void oneWhoseTimeHadPassedWhenItWasBookedIsSkipped() {
        UUID id = onWhatsApp(start);
        jdbc.update(
                "UPDATE court_bookings SET time_set_at = ? WHERE id = ?",
                Timestamp.from(dayBefore.plusSeconds(60)),
                id);
        assertThat(reminders.sendDue(dayBefore.plusSeconds(120))).isZero();
        assertThat(reminders.sendDue(hoursBefore)).isEqualTo(1);
    }

    @Test
    void theStaffsOwnBookingsAreRemindedOnlyToALinkedPlayer() {
        staff.add(venue, "Ionescu D.", "0733 000 111", court, null, start, 60, false);
        assertThat(reminders.sendDue(dayBefore)).isZero();
        assertThat(META.sent()).isEmpty();
        link();
        assertThat(reminders.sendDue(dayBefore)).isEqualTo(1);
    }
}
