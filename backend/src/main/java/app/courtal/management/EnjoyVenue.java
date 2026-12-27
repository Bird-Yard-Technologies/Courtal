package app.courtal.management;

import app.courtal.management.Availability.Interval;
import app.courtal.management.CourtPrices.Rule;
import java.time.Clock;
import java.time.LocalDate;
import java.time.Month;
import java.util.ArrayList;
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
 * Clubul de Tenis Enjoy, the first real venue in the calendar (COURTAL-268, decision D35): five clay courts, three of
 * them covered and open in winter, 08:00 to 22:00 every day, with the club's prices. Made once, at start, when it is
 * missing; after that its staff change it in the calendar and nothing here touches it again.
 *
 * <p>WhatsApp starts off: players can book once the staff have entered the bookings they already have, or a court
 * would be booked twice. Its first admin is invited with {@code infra/scripts/add-venue.py --venue-id}.
 */
@Component
@Order(110)
class EnjoyVenue implements ApplicationRunner {

    static final UUID ID = UUID.fromString("e2b1f0a4-7c3d-4f6e-8a95-1d2c3b4a5f60");

    private static final int WINTER = 150;
    private static final int WINTER_MEMBER = 130;

    private static final List<Integer> WEEKDAYS = List.of(1, 2, 3, 4, 5);
    private static final List<Integer> EVERY_DAY = List.of(1, 2, 3, 4, 5, 6, 7);
    private static final int OPENS = 8 * 60;
    private static final int CLOSES = 22 * 60;

    /** From when the floodlights are on, about when the sun sets in Cluj-Napoca, for May to October. */
    private static final Map<Month, Integer> DARK_FROM = Map.of(
            Month.MAY, 21 * 60,
            Month.JUNE, 21 * 60 + 30,
            Month.JULY, 21 * 60 + 30,
            Month.AUGUST, 20 * 60 + 30,
            Month.SEPTEMBER, 19 * 60 + 30,
            Month.OCTOBER, 18 * 60 + 30);

    private final CalendarStore store;
    private final CourtPrices prices;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final boolean enabled;

    EnjoyVenue(
            CalendarStore store,
            CourtPrices prices,
            JdbcTemplate jdbc,
            Clock clock,
            @Value("${courtal.management.enjoy-venue:false}") boolean enabled) {
        this.store = store;
        this.prices = prices;
        this.jdbc = jdbc;
        this.clock = clock;
        this.enabled = enabled;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (enabled && store.venue(ID).isEmpty() && store.venueBySlug("enjoy").isEmpty()) {
            create();
        }
    }

    private void create() {
        jdbc.update("""
                INSERT INTO managed_venues (id, slug, name, courtal_venue_id)
                VALUES (?, 'enjoy', 'Clubul de Tenis „Enjoy”', (SELECT id FROM venues WHERE id = 'enjoy'))
                """, ID);
        List<UUID> summerOnly = new ArrayList<>();
        for (int n = 1; n <= 5; n++) {
            UUID court = store.addCourt(ID, "Teren " + n, List.of("tennis"), "clay", null, WINTER);
            if (n > 3) {
                summerOnly.add(court);
            }
        }
        Map<Integer, List<Interval>> hours = new HashMap<>();
        EVERY_DAY.forEach(d -> hours.put(d, List.of(new Interval(OPENS, CLOSES))));
        store.setOpeningHours(ID, null, hours);

        LocalDate today = LocalDate.now(clock.withZone(Availability.ZONE));
        LocalDate summer = LocalDate.of(today.getYear(), Month.MAY, 1);
        if (!today.isBefore(LocalDate.of(today.getYear(), Month.NOVEMBER, 1))) {
            summer = summer.plusYears(1);
        }
        // Two courts have no cover: closed until the summer season starts.
        for (LocalDate day = today; day.isBefore(summer); day = day.plusDays(1)) {
            for (UUID court : summerOnly) {
                store.addClosedDay(ID, court, day, "Doar vara");
            }
        }
        prices.replace(ID, rules(summer));
    }

    /** The club's 2026 summer list for the coming summer, and its winter price for every other day. */
    static List<Rule> rules(LocalDate summer) {
        LocalDate end = LocalDate.of(summer.getYear(), Month.OCTOBER, 31);
        List<Rule> rules = new ArrayList<>();
        rules.add(new Rule(false, List.of(), WEEKDAYS, 16 * 60, CLOSES, summer, end, 70, 60));
        rules.add(new Rule(false, List.of(), EVERY_DAY, 0, 24 * 60, summer, end, 60, 60));
        rules.add(new Rule(false, List.of(), EVERY_DAY, 0, 24 * 60, null, null, WINTER, WINTER_MEMBER));
        for (int m = 5; m <= 10; m++) {
            LocalDate first = LocalDate.of(summer.getYear(), m, 1);
            rules.add(new Rule(
                    true,
                    List.of(),
                    EVERY_DAY,
                    DARK_FROM.get(first.getMonth()),
                    24 * 60,
                    first,
                    first.withDayOfMonth(first.lengthOfMonth()),
                    10,
                    null));
        }
        return rules;
    }
}
