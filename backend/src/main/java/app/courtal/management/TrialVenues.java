package app.courtal.management;

import app.courtal.management.Availability.Interval;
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
 * A trial calendar, with every court free, for each venue in Courtal's list that has not joined (COURTAL-375, decision
 * D38), so that the team can try booking anywhere. Only the team's accounts can book them: the venue knows nothing of
 * it. The courts, hours and prices are placeholders, not the venue's own. Made at start when missing.
 */
@Component
@Order(120)
class TrialVenues implements ApplicationRunner {

    /** Two courts for each sport, at a placeholder price for an hour. */
    private static final Map<String, Integer> PRICES =
            Map.of("tennis", 120, "padel", 150, "football", 200, "volleyball", 150, "basketball", 150);

    private static final int COURTS = 2;

    private final CalendarStore store;
    private final JdbcTemplate jdbc;
    private final boolean enabled;

    TrialVenues(
            CalendarStore store,
            JdbcTemplate jdbc,
            @Value("${courtal.management.trial-venues:false}") boolean enabled) {
        this.store = store;
        this.jdbc = jdbc;
        this.enabled = enabled;
    }

    private record Listed(String id, String name, List<String> sports) {}

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!enabled) {
            return;
        }
        jdbc.query(
                        """
                        SELECT v.id, v.short_name,
                               ARRAY(SELECT s.sport_id FROM venue_sports s WHERE s.venue_id = v.id ORDER BY s.sport_id)
                                   AS sports
                        FROM venues v
                        WHERE NOT EXISTS (
                            SELECT 1 FROM managed_venues m WHERE v.id IN (m.courtal_venue_id, m.trial_of))
                        ORDER BY v.id
                        """,
                        (rs, i) -> new Listed(rs.getString("id"), rs.getString("short_name"), List.of((String[])
                                rs.getArray("sports").getArray())))
                .forEach(this::create);
    }

    private void create(Listed v) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO managed_venues (id, slug, name, trial_of) VALUES (?, ?, ?, ?)",
                id,
                "trial-" + id.toString().substring(0, 13),
                v.name() + " (probă)",
                v.id());
        int number = 0;
        for (String sport : v.sports()) {
            for (int i = 0; i < COURTS; i++) {
                store.addCourt(id, "Teren " + ++number, List.of(sport), null, null, PRICES.getOrDefault(sport, 120));
            }
        }
        Map<Integer, List<Interval>> hours = new HashMap<>();
        for (int day = 1; day <= 7; day++) {
            hours.put(day, List.of(new Interval(8 * 60, 22 * 60)));
        }
        store.setOpeningHours(id, null, hours);
    }
}
