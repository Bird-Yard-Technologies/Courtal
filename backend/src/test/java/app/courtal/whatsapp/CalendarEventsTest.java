package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.IntegrationTest;
import app.courtal.common.error.ApiException;
import app.courtal.management.Availability;
import app.courtal.management.Availability.Interval;
import app.courtal.management.CalendarBookings;
import app.courtal.management.CalendarEventDispatcher;
import app.courtal.management.CalendarStore;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * An admin's change to a WhatsApp booking reaches the player (COURTAL-244): cancelling and moving, once each; nothing
 * for other changes or for a change that failed; and an event waiting through a restart is delivered after it.
 */
class CalendarEventsTest extends IntegrationTest {

    static final FakeMeta META = new FakeMeta();

    @DynamicPropertySource
    static void meta(DynamicPropertyRegistry registry) {
        registry.add("courtal.whatsapp.graph-url", META::url);
    }

    @AfterAll
    static void stop() {
        META.close();
    }

    @Autowired
    CalendarStore store;

    @Autowired
    CalendarBookings bookings;

    @Autowired
    CalendarEventDispatcher dispatcher;

    @Autowired
    InAppCalendar calendar;

    @Autowired
    JdbcTemplate jdbc;

    private UUID venue;
    private UUID one;
    private UUID two;
    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(3);

    private Instant at(String time) {
        return day.atTime(LocalTime.parse(time)).atZone(Availability.ZONE).toInstant();
    }

    @BeforeEach
    void venue() {
        META.clear();
        venue = store.createVenue("e-" + UUID.randomUUID().toString().substring(0, 8), "Baza Gheorgheni", null);
        one = store.addCourt(venue, "Teren 1", List.of("tennis"), null, null, 100);
        two = store.addCourt(venue, "Teren 2", List.of("tennis"), null, null, 100);
        Map<Integer, List<Interval>> hours = new HashMap<>();
        for (int d = 1; d <= 7; d++) {
            hours.put(d, List.of(new Interval(8 * 60, 22 * 60)));
        }
        store.setOpeningHours(venue, null, hours);
        store.setWhatsApp(venue, true);
    }

    private CalendarStore.Booking whatsappBooking(String time) {
        VenueCalendar.Outcome o = calendar.book(
                venue,
                new VenueCalendar.NewBooking("tennis", at(time), 60, "Andrei", "+40700000001"),
                UUID.randomUUID());
        return store.booking(o.booking().id()).orElseThrow();
    }

    private List<String> texts() {
        return META.sent().stream()
                .map(s -> s.body().path("interactive").path("body").path("text").asString())
                .toList();
    }

    @Test
    void aCancelReachesThePlayerOnce() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.cancel(venue, b.id(), b.version());

        dispatcher.dispatch();
        dispatcher.dispatch();

        assertThat(texts()).hasSize(1);
        assertThat(texts().getFirst()).startsWith("Baza Gheorgheni a anulat rezervarea pentru Teren 1");
        assertThat(META.sent().getFirst().body().path("to").asString()).isEqualTo("40700000001");
        // The next step is one tap away: another time there, or what they still have.
        assertThat(buttons()).containsExactly("v:" + venue, "menu:mine");
    }

    @Test
    void aMoveSaysWhenItIsNowAndWhenItWas() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.change(
                venue,
                b.id(),
                new CalendarBookings.BookingChange(b.version(), null, null, two, null, at("20:00"), null, null, null));

        dispatcher.dispatch();

        assertThat(texts())
                .singleElement()
                .satisfies(t -> assertThat(t)
                        .startsWith("Baza Gheorgheni a mutat rezervarea: acum Teren 2,")
                        .contains("20:00-21:00")
                        .contains("Înainte era Teren 1,")
                        .contains("19:00-20:00"));
        assertThat(buttons()).containsExactly("c:" + b.id(), "menu:mine");
    }

    private List<String> buttons() {
        List<String> ids = new java.util.ArrayList<>();
        META.sent()
                .getFirst()
                .body()
                .path("interactive")
                .path("action")
                .path("buttons")
                .forEach(x -> ids.add(x.path("reply").path("id").asString()));
        return ids;
    }

    @Test
    void aNameAPaymentOrAnAdminsOwnBookingSendNothing() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        CalendarStore.Booking named = bookings.change(
                venue,
                b.id(),
                new CalendarBookings.BookingChange(b.version(), "Andrei P.", null, null, null, null, null, true, null));
        CalendarStore.Booking manual =
                bookings.add(venue, "Ionescu D.", "0700 000 222", one, null, at("10:00"), 60, false);
        bookings.cancel(venue, manual.id(), manual.version());

        dispatcher.dispatch();

        assertThat(named.paid()).isTrue();
        assertThat(texts()).isEmpty();
    }

    @Test
    void aChangeThatFailsMakesNoEvent() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.add(venue, "Taken", null, two, null, at("19:00"), 60, false);
        assertThatThrownBy(() -> bookings.change(
                        venue,
                        b.id(),
                        new CalendarBookings.BookingChange(b.version(), null, null, two, null, null, null, null, null)))
                .isInstanceOf(ApiException.class);

        dispatcher.dispatch();

        assertThat(texts()).isEmpty();
        assertThat(waiting()).isZero();
    }

    @Test
    void anEventWaitingThroughARestartIsDeliveredAfterIt() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.cancel(venue, b.id(), b.version());
        // The change is saved with its event; the app stops before handing it on.
        assertThat(waiting()).isEqualTo(1);

        dispatcher.dispatch();

        assertThat(texts()).hasSize(1);
        assertThat(waiting()).isZero();
    }

    private int waiting() {
        return jdbc.queryForObject(
                "SELECT count(*) FROM calendar_events e JOIN court_bookings b ON b.id = e.booking_id"
                        + " WHERE b.venue_id = ? AND e.delivered_at IS NULL",
                Integer.class,
                venue);
    }
}
