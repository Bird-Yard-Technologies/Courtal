package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.IntegrationTest;
import app.courtal.management.Availability.Interval;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.NewBooking;
import app.courtal.management.CalendarStore.SlotTaken;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * The venue calendar's data against PostgreSQL (COURTAL-233): the overlap rule in the database, cancelled bookings and
 * blocks, opening hours, closed days and the free times.
 */
class CalendarStoreTest extends IntegrationTest {

    @Autowired
    CalendarStore store;

    private UUID venue;
    private UUID court;
    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(2);

    private Instant at(String time) {
        return day.atTime(LocalTime.parse(time)).atZone(Availability.ZONE).toInstant();
    }

    private NewBooking booking(String time, int minutes) {
        return new NewBooking(
                venue, court, "tennis", at(time), minutes, "manual", "Ionescu D.", null, 120, false, null);
    }

    @BeforeEach
    void venue() {
        venue = store.createVenue("t" + UUID.randomUUID().toString().substring(0, 12), "Baza test", null);
        court = store.addCourt(venue, "Teren 1", List.of("tennis"), "clay", false, 120);
        Map<Integer, List<Interval>> everyDay = new java.util.HashMap<>();
        for (int d = 1; d <= 7; d++) {
            everyDay.put(d, List.of(new Interval(8 * 60, 22 * 60)));
        }
        store.setOpeningHours(venue, null, everyDay);
    }

    @Test
    void aNewVenueHasTheDefaultRules() {
        CalendarStore.Venue v = store.venue(venue).orElseThrow();
        assertThat(v.whatsappEnabled()).isFalse();
        assertThat(v.lengthsMinutes()).containsExactly(60, 90, 120);
        assertThat(v.slotStepMinutes()).isEqualTo(30);
        assertThat(v.minNoticeMinutes()).isEqualTo(60);
        assertThat(v.maxDaysAhead()).isEqualTo(14);
        assertThat(v.cancelNoticeMinutes()).isEqualTo(240);
    }

    @Test
    void twoBookingsAtTheSameInstantForTheSameCourtAndTime_oneIsSaved() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        List<Callable<Boolean>> both = List.of(() -> tryBook(), () -> tryBook());
        List<Boolean> results = new ArrayList<>();
        for (Future<Boolean> f : pool.invokeAll(both)) {
            results.add(f.get());
        }
        pool.shutdown();
        assertThat(results).containsExactlyInAnyOrder(true, false);
        assertThat(store.taken(court, at("00:00"), at("23:30"))).hasSize(1);
    }

    private boolean tryBook() {
        try {
            store.book(booking("19:00", 60));
            return true;
        } catch (SlotTaken e) {
            return false;
        }
    }

    @Test
    void aBookingThatEndsWhenTheNextStartsIsFineButAnOverlapIsNot() {
        store.book(booking("18:00", 60));
        store.book(booking("19:00", 90));
        assertThatThrownBy(() -> store.book(booking("20:00", 60))).isInstanceOf(SlotTaken.class);
    }

    @Test
    void aCancelledBookingFreesTheCourtAndABlockHoldsIt() {
        Booking b = store.book(booking("19:00", 60));
        assertThat(store.cancel(b.id(), "venue").orElseThrow().status()).isEqualTo("cancelled");
        store.book(booking("19:00", 60));

        store.block(venue, court, at("10:00"), 120, "rain");
        assertThatThrownBy(() -> store.book(booking("11:00", 60))).isInstanceOf(SlotTaken.class);
        assertThatThrownBy(() -> store.block(venue, court, at("19:30"), 60, "maintenance"))
                .isInstanceOf(SlotTaken.class);
    }

    @Test
    void freeTimesFollowHoursAMiddayBreakAndClosedDays() {
        CalendarStore.Venue v = store.venue(venue).orElseThrow();
        store.book(booking("09:00", 60));
        List<String> starts = store.free(v, day, "tennis", 60, Instant.EPOCH).stream()
                .map(f -> f.startsAt().atZone(Availability.ZONE).toLocalTime().toString())
                .toList();
        assertThat(starts)
                .startsWith("08:00", "10:00")
                .doesNotContain("08:30", "09:00", "09:30")
                .endsWith("21:00");
        assertThat(store.free(v, day, "padel", 60, Instant.EPOCH)).isEmpty();

        // The court gets its own hours: a midday break.
        store.setOpeningHours(
                venue,
                court,
                Map.of(
                        day.getDayOfWeek().getValue(),
                        List.of(new Interval(8 * 60, 10 * 60), new Interval(16 * 60, 18 * 60))));
        // 08:00 (08:30 would overlap the 09:00 booking), then 16:00, 16:30 and 17:00.
        assertThat(store.free(v, day, "tennis", 60, Instant.EPOCH)).hasSize(4);

        store.addClosedDay(venue, null, day, "Revelion");
        assertThat(store.free(v, day, "tennis", 60, Instant.EPOCH)).isEmpty();
        assertThat(store.free(v, day.plusDays(7), "tennis", 60, Instant.EPOCH)).hasSize(6);
    }

    @Test
    void theSameIdempotencyKeyFindsTheSameBooking() {
        UUID key = UUID.randomUUID();
        Booking b = store.book(new NewBooking(
                venue, court, "tennis", at("19:00"), 60, "whatsapp", "Andrei", "+40700000001", 120, false, key));
        assertThat(store.bookingByIdempotencyKey(key)).contains(b);
        assertThat(b.priceRon()).isEqualTo(120);
        assertThat(b.lengthMinutes()).isEqualTo(60);
        assertThat(b.courtName()).isEqualTo("Teren 1");
    }
}
