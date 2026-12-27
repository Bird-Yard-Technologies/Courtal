package app.courtal.management;

import app.courtal.management.Availability.Interval;
import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Baza demo Courtal" (slug {@code demo}), a real venue in the calendar for pitches (COURTAL-243): three courts, open
 * 08:00 to 22:00 every day, WhatsApp on, and a few made-up bookings with no phone numbers for the next week. Made at
 * start when it is missing; {@code infra/scripts/reset-demo.sh} deletes it, so the next start puts it back as new.
 */
@Component
@Order(100)
public class DemoVenue implements ApplicationRunner {

    /** The demo venue's id, the same one the bot's tests and examples use. */
    public static final UUID ID = UUID.fromString("0b9c6f5e-4a51-4d8e-9a3f-5d0a1c2e7b10");

    private final CalendarStore store;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final boolean enabled;

    DemoVenue(
            CalendarStore store,
            JdbcTemplate jdbc,
            Clock clock,
            @Value("${courtal.management.demo-venue:true}") boolean enabled) {
        this.store = store;
        this.jdbc = jdbc;
        this.clock = clock;
        this.enabled = enabled;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (enabled && store.venueBySlug("demo").isEmpty()) {
            create();
        }
    }

    @Transactional
    void create() {
        jdbc.update(
                "INSERT INTO managed_venues (id, slug, name, whatsapp_enabled) VALUES (?, 'demo', 'Baza demo Courtal', TRUE)"
                        + " ON CONFLICT DO NOTHING",
                ID);
        UUID one = store.addCourt(ID, "Teren 1", List.of("tennis"), "clay", false, 120);
        UUID two = store.addCourt(ID, "Teren 2", List.of("tennis", "padel"), "hard", true, 150);
        UUID three = store.addCourt(ID, "Teren 3", List.of("football"), "grass", false, 200);
        Map<Integer, List<Interval>> hours = new HashMap<>();
        for (int d = 1; d <= 7; d++) {
            hours.put(d, List.of(new Interval(8 * 60, 22 * 60)));
        }
        store.setOpeningHours(ID, null, hours);
        LocalDate today = LocalDate.now(clock.withZone(Availability.ZONE));
        for (int i = 1; i <= 7; i++) {
            LocalDate day = today.plusDays(i);
            booking(three, "football", day, 18 * 60, 90, "Club juniori", 300);
            booking(one, "tennis", day, 10 * 60, 60, "Antrenament", 120);
            if (i % 2 == 0) {
                booking(two, "padel", day, 19 * 60, 90, "Turneu padel", 225);
            }
        }
    }

    private void booking(UUID court, String sport, LocalDate day, int minute, int length, String name, int price) {
        store.book(new CalendarStore.NewBooking(
                ID, court, sport, Availability.at(day, minute), length, "manual", name, null, price, false, null));
    }
}
