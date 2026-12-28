package app.courtal.management;

import app.courtal.common.error.ApiException;
import app.courtal.management.CalendarStore.Venue;
import app.courtal.management.PlayerBookings.Time;
import app.courtal.notification.NotificationTexts;
import app.courtal.notification.Notifications;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Tells a player when a taken hour can be booked again (COURTAL-399). It looks at the calendar itself every half a
 * minute, so it does not matter how the hour became free: a booking cancelled, moved or shortened by anyone, or a block
 * taken away. The hour is kept for nobody, and nobody learns who else is waiting.
 */
@Component
class CourtAlerts {

    private static final Logger log = LoggerFactory.getLogger(CourtAlerts.class);

    /** How many hours a player can wait for at once. */
    static final int MOST_OPEN = 10;

    /** How long a request is kept after its hour, for the notification that opens it. */
    private static final Duration KEPT = Duration.ofDays(30);

    record Alert(UUID id, UUID userId, UUID venueId, String sportId, Instant startsAt, int lengthMinutes) {

        Instant endsAt() {
            return startsAt.plus(Duration.ofMinutes(lengthMinutes));
        }

        LocalDate day() {
            return LocalDate.ofInstant(startsAt, Availability.ZONE);
        }
    }

    private static final RowMapper<Alert> ROW = (rs, i) -> new Alert(
            rs.getObject("id", UUID.class),
            rs.getObject("user_id", UUID.class),
            rs.getObject("venue_id", UUID.class),
            rs.getString("sport_id"),
            rs.getTimestamp("starts_at").toInstant(),
            rs.getInt("length_minutes"));

    private final JdbcTemplate jdbc;
    private final CalendarStore store;
    private final PlayerBookings bookings;
    private final Notifications notifications;
    private final TransactionTemplate transactions;
    private final Clock clock;

    CourtAlerts(
            JdbcTemplate jdbc,
            CalendarStore store,
            PlayerBookings bookings,
            Notifications notifications,
            TransactionTemplate transactions,
            Clock clock) {
        this.jdbc = jdbc;
        this.store = store;
        this.bookings = bookings;
        this.notifications = notifications;
        this.transactions = transactions;
        this.clock = clock;
    }

    /** The hours this player waits for, soonest first. */
    List<Alert> open(UUID userId) {
        return jdbc.query(
                "SELECT * FROM court_alerts WHERE user_id = ? AND told_at IS NULL AND starts_at > ? ORDER BY starts_at, id",
                ROW,
                userId,
                Timestamp.from(clock.instant()));
    }

    /** Waits for an hour that is taken. Asking twice gives the same request. */
    @Transactional
    Alert ask(UUID userId, Venue v, String sportId, Instant startsAt, int lengthMinutes) {
        // One at a time for each player, so the limit holds.
        jdbc.queryForList("SELECT id FROM users WHERE id = ? FOR UPDATE", UUID.class, userId);
        List<Alert> open = open(userId);
        Optional<Alert> same = open.stream()
                .filter(a -> a.venueId().equals(v.id())
                        && a.sportId().equals(sportId)
                        && a.startsAt().equals(startsAt)
                        && a.lengthMinutes() == lengthMinutes)
                .findFirst();
        if (same.isPresent()) {
            return same.get();
        }
        Time time = v.lengthsMinutes().contains(lengthMinutes)
                ? bookings
                        .times(v, LocalDate.ofInstant(startsAt, Availability.ZONE), sportId, lengthMinutes, false, null)
                        .stream()
                        .filter(t -> t.startsAt().equals(startsAt))
                        .findFirst()
                        .orElse(null)
                : null;
        if (time == null) {
            throw new ApiException(
                    HttpStatus.CONFLICT, "time-not-offered", "Time not offered", "The venue does not offer this time.");
        }
        if (time.priceRon() != null) {
            throw new ApiException(HttpStatus.CONFLICT, "time-free", "Time is free", "This time can be booked now.");
        }
        if (open.size() >= MOST_OPEN) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "too-many-alerts",
                    "Too many alerts",
                    "You already wait for " + MOST_OPEN + " times. Take one back first.");
        }
        Alert made = new Alert(UUID.randomUUID(), userId, v.id(), sportId, startsAt, lengthMinutes);
        jdbc.update(
                """
                INSERT INTO court_alerts (id, user_id, venue_id, sport_id, starts_at, length_minutes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                made.id(),
                userId,
                v.id(),
                sportId,
                Timestamp.from(startsAt),
                lengthMinutes,
                Timestamp.from(clock.instant()));
        return made;
    }

    /** Takes a request back. One that is gone already is fine. */
    void takeBack(UUID userId, UUID alertId) {
        jdbc.update("DELETE FROM court_alerts WHERE id = ? AND user_id = ? AND told_at IS NULL", alertId, userId);
    }

    @Scheduled(
            fixedDelayString = "${courtal.management.alerts-every:30s}",
            initialDelayString = "${courtal.management.alerts-every:30s}")
    void run() {
        try {
            int told = tellWhoWaits();
            if (told > 0) {
                log.info("Told {} players of a free court", told);
            }
            jdbc.update(
                    "DELETE FROM court_alerts WHERE starts_at < ?",
                    Timestamp.from(clock.instant().minus(KEPT)));
        } catch (RuntimeException e) {
            log.warn("Looking for freed courts failed: {}", e.getClass().getSimpleName());
        }
    }

    private record Asked(UUID venueId, LocalDate day, String sportId, int lengthMinutes) {}

    /** Tells everyone whose hour can be booked now; returns how many were told. */
    int tellWhoWaits() {
        List<Alert> waiting = jdbc.query(
                "SELECT * FROM court_alerts WHERE told_at IS NULL AND starts_at > ? ORDER BY created_at, id",
                ROW,
                Timestamp.from(clock.instant()));
        if (waiting.isEmpty()) {
            return 0;
        }
        Map<UUID, Venue> venues = store.appVenues().stream().collect(Collectors.toMap(Venue::id, v -> v));
        Map<Asked, Set<Instant>> free = new HashMap<>();
        int told = 0;
        for (Alert a : waiting) {
            Venue v = venues.get(a.venueId());
            if (v == null) {
                // Takes no bookings in the app now; it may again before the hour comes.
                continue;
            }
            try {
                boolean canBook = free.computeIfAbsent(
                                new Asked(v.id(), a.day(), a.sportId(), a.lengthMinutes()),
                                k -> bookings.free(v, k.day(), k.sportId(), k.lengthMinutes()).stream()
                                        .map(Availability.FreeStart::startsAt)
                                        .collect(Collectors.toSet()))
                        .contains(a.startsAt());
                if (canBook && Boolean.TRUE.equals(transactions.execute(status -> tell(a, v)))) {
                    told++;
                }
            } catch (RuntimeException e) {
                // The others still hear of theirs; this one is tried again.
                log.warn("Court alert {} failed: {}", a.id(), e.getClass().getSimpleName());
            }
        }
        return told;
    }

    /** Once: a second server, or a request taken back meanwhile, finds nothing to claim. */
    private boolean tell(Alert a, Venue v) {
        int mine = jdbc.update(
                "UPDATE court_alerts SET told_at = ? WHERE id = ? AND told_at IS NULL",
                Timestamp.from(clock.instant()),
                a.id());
        if (mine == 0) {
            return false;
        }
        notifications.courtIsFree(
                a.userId(),
                a.id(),
                lang -> NotificationTexts.courtFree(
                        lang,
                        v.name(),
                        a.startsAt().atZone(Availability.ZONE),
                        a.endsAt().atZone(Availability.ZONE)));
        return true;
    }
}
