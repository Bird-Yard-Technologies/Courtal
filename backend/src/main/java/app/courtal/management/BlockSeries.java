package app.courtal.management;

import app.courtal.common.error.ProblemHandler;
import app.courtal.management.CalendarStore.Booking;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Blocked times on several courts or days (COURTAL-333): a tournament over a weekend, a lesson every Tuesday. Each one
 * is a blocked time of its own. A booking is never covered: the free time around it is blocked in parts, and the booking
 * is listed (COURTAL-360).
 */
@Component
public class BlockSeries {

    /** The last day is at most this long after the first, for one a day and one a week. */
    static final int MOST_DAYS_DAILY = 62;

    static final int MOST_DAYS_WEEKLY = 366;
    /** Courts times days. */
    static final int MOST = 500;

    public record NewSeries(
            UUID id,
            List<UUID> courtIds,
            String reason,
            Instant startsAt,
            int lengthMinutes,
            boolean weekly,
            LocalDate until) {}

    /** A stretch of the wanted time on one court and day: free, so it would be blocked, or held by something else. */
    public record Time(UUID courtId, LocalDate day, Instant startsAt, Instant endsAt, boolean free) {}

    public record Saved(List<Booking> blocks, List<Time> taken) {}

    private final CalendarStore store;
    private final CalendarBookings bookings;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    BlockSeries(CalendarStore store, CalendarBookings bookings, JdbcTemplate jdbc, Clock clock) {
        this.store = store;
        this.bookings = bookings;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** What would be blocked and what is taken, by day, then by court, then by hour. Nothing is saved. */
    public List<Time> times(UUID venueId, NewSeries s) {
        List<UUID> courts = new ArrayList<>(new LinkedHashSet<>(s.courtIds()));
        courts.forEach(court -> bookings.activeCourt(venueId, court, "court-not-found"));
        LocalDateTime start = LocalDateTime.ofInstant(s.startsAt(), Availability.ZONE);
        LocalDate first = start.toLocalDate();
        if (first.isBefore(LocalDate.now(clock.withZone(Availability.ZONE)))) {
            throw ProblemHandler.fieldProblem("startsAt", "It cannot start on a day that has passed.");
        }
        if (s.until().isBefore(first)
                || s.until().isAfter(first.plusDays(s.weekly() ? MOST_DAYS_WEEKLY : MOST_DAYS_DAILY))) {
            throw ProblemHandler.fieldProblem("until", "Choose a last day that is not so far.");
        }
        long days = ChronoUnit.DAYS.between(first, s.until()) / (s.weekly() ? 7 : 1) + 1;
        if (days * courts.size() > MOST) {
            throw ProblemHandler.fieldProblem("until", "That is too many at once. Choose an earlier last day.");
        }
        List<Time> times = new ArrayList<>();
        for (LocalDate day = first; !day.isAfter(s.until()); day = day.plusDays(s.weekly() ? 7 : 1)) {
            LocalDateTime from = day.atTime(start.toLocalTime());
            // The same local times on every day, also when the clocks change.
            Instant starts = from.atZone(Availability.ZONE).toInstant();
            Instant ends = from.plusMinutes(s.lengthMinutes())
                    .atZone(Availability.ZONE)
                    .toInstant();
            for (UUID court : courts) {
                times.addAll(parts(s.id(), court, day, starts, ends));
            }
        }
        return times;
    }

    /** The time cut at everything that holds the court, other than this series itself. */
    private List<Time> parts(UUID series, UUID court, LocalDate day, Instant from, Instant to) {
        List<Time> parts = new ArrayList<>();
        Instant at = from;
        List<Time> held = jdbc.query(
                """
                SELECT greatest(starts_at, ?) AS from_at, least(ends_at, ?) AS to_at FROM court_bookings
                WHERE court_id = ? AND status = 'confirmed' AND starts_at < ? AND ends_at > ?
                  AND NOT (kind = 'block' AND series_id IS NOT DISTINCT FROM ?)
                ORDER BY starts_at
                """,
                (rs, i) -> new Time(
                        court,
                        day,
                        rs.getTimestamp("from_at").toInstant(),
                        rs.getTimestamp("to_at").toInstant(),
                        false),
                Timestamp.from(from),
                Timestamp.from(to),
                court,
                Timestamp.from(to),
                Timestamp.from(from),
                series);
        for (Time t : held) {
            if (t.startsAt().isAfter(at)) {
                parts.add(new Time(court, day, at, t.startsAt(), true));
            }
            parts.add(t);
            at = t.endsAt();
        }
        if (at.isBefore(to)) {
            parts.add(new Time(court, day, at, to, true));
        }
        return parts;
    }

    /** Blocks every time that is free, and says which are not. The same series sent again gives what it saved. */
    @Transactional
    public Saved add(UUID venueId, NewSeries s) {
        List<Booking> before = series(venueId, s.id());
        List<Time> taken = new ArrayList<>();
        for (Time t : times(venueId, s)) {
            if (!t.free()) {
                taken.add(t);
            } else if (before.isEmpty()) {
                block(venueId, s, t, taken, 3);
            }
        }
        return new Saved(before.isEmpty() ? series(venueId, s.id()) : before, taken);
    }

    private void block(UUID venueId, NewSeries s, Time t, List<Time> taken, int tries) {
        try {
            Booking b = store.block(
                    venueId,
                    t.courtId(),
                    t.startsAt(),
                    (int) ((t.endsAt().getEpochSecond() - t.startsAt().getEpochSecond()) / 60),
                    s.reason());
            jdbc.update("UPDATE court_bookings SET series_id = ?, block_day = ? WHERE id = ?", s.id(), t.day(), b.id());
        } catch (CalendarStore.SlotTaken e) {
            if (tries == 0) {
                taken.add(t);
                return;
            }
            // A player booked some of it in the same instant: the time around that booking.
            for (Time part : parts(s.id(), t.courtId(), t.day(), t.startsAt(), t.endsAt())) {
                if (part.free()) {
                    block(venueId, s, part, taken, tries - 1);
                } else {
                    taken.add(part);
                }
            }
        }
    }

    /** Opens a blocked time and the rest of its series from then on, on all its courts. */
    @Transactional
    public void unblockFollowing(UUID venueId, UUID blockId) {
        Booking first = bookings.own(venueId, blockId, "block", "block-not-found");
        if (first.seriesId() == null) {
            bookings.unblock(venueId, blockId);
            return;
        }
        // By day: another court's part, or an earlier one on the same court, can start before this one.
        jdbc.update("""
                DELETE FROM court_bookings
                WHERE venue_id = ? AND series_id = ? AND kind = 'block'
                  AND coalesce(block_day, (starts_at AT TIME ZONE 'Europe/Bucharest')::date) >= (
                      SELECT coalesce(block_day, (starts_at AT TIME ZONE 'Europe/Bucharest')::date)
                      FROM court_bookings WHERE id = ?)
                """, venueId, first.seriesId(), blockId);
    }

    private List<Booking> series(UUID venueId, UUID id) {
        List<Booking> all = jdbc.query(
                "SELECT " + CalendarStore.BOOKING_COLUMNS
                        + " FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id"
                        + " WHERE b.series_id = ? ORDER BY b.starts_at, c.sort_order",
                CalendarStore.BOOKING,
                id);
        if (all.stream().anyMatch(b -> !b.venueId().equals(venueId) || !b.kind().equals("block"))) {
            throw ProblemHandler.fieldProblem("seriesId", "This id is taken.");
        }
        return all;
    }
}
