package app.courtal.management;

import app.courtal.common.error.ProblemHandler;
import app.courtal.management.CalendarBookings.BookingChange;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.Court;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Bookings that repeat every week (COURTAL-249), such as a club's training. Each week is a booking of its own, at the
 * same local time also when the clocks change, so one can be moved, paid or cancelled without the others. What belongs
 * together has the same {@code series_id}, so a change can go on to the next ones. The weeks that are taken are listed
 * first, and left out only when the admin saw them.
 */
@Component
public class WeeklyBookings {

    /** As far as a series can go, from its first week. */
    static final int MOST_DAYS = 366;

    /**
     * One week of a series: its day, when it starts, and whether the court is free and open then.
     *
     * @param collectedRon what was collected for the booking of this week, and 0 for a new one
     */
    public record Week(LocalDate day, Instant startsAt, boolean free, boolean open, int collectedRon) {}

    /** {@code id} is the caller's own, so sending the same series twice saves it once. */
    public record NewSeries(
            UUID id,
            String customerName,
            String customerPhone,
            UUID courtId,
            String sportId,
            Instant startsAt,
            int lengthMinutes,
            boolean paid,
            LocalDate until,
            CalendarBookings.Extras extras) {}

    private final CalendarStore store;
    private final CalendarBookings bookings;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    WeeklyBookings(CalendarStore store, CalendarBookings bookings, JdbcTemplate jdbc, Clock clock) {
        this.store = store;
        this.bookings = bookings;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** The weeks a new series would have. */
    public List<Week> weeks(UUID venueId, UUID courtId, Instant startsAt, int lengthMinutes, LocalDate until) {
        Court court = bookings.activeCourt(venueId, courtId, "court-not-found");
        return starts(startsAt, until).stream()
                .map(start -> week(court, start, lengthMinutes, null, null))
                .toList();
    }

    /** The weeks of a series from one of its bookings on, as they would be with that booking at another time or court. */
    public List<Week> weeksFrom(UUID venueId, UUID bookingId, UUID courtId, Instant startsAt, int lengthMinutes) {
        Booking first = bookings.own(venueId, bookingId, "booking", "booking-not-found");
        // One that stays on its court is also found when that court was taken out meanwhile.
        Court court = courtId.equals(first.courtId())
                ? store.court(courtId).orElseThrow()
                : bookings.activeCourt(venueId, courtId, "court-not-found");
        List<Week> weeks = new ArrayList<>();
        weeks.add(week(court, startsAt, lengthMinutes, first, first));
        for (Booking next : following(first)) {
            weeks.add(week(court, shifted(next, first, startsAt), lengthMinutes, first, next));
        }
        return weeks;
    }

    /**
     * Saves every week but those in {@code skip}. When another one is taken, nothing is saved. Paid is only ever about
     * the first one (COURTAL-390).
     */
    @Transactional
    public List<Booking> add(UUID venueId, NewSeries s, Set<LocalDate> skip) {
        List<Booking> saved = series(s.id());
        if (!saved.isEmpty()) {
            if (!saved.getFirst().venueId().equals(venueId)) {
                throw ProblemHandler.fieldProblem("seriesId", "This id is taken.");
            }
            return saved;
        }
        List<Instant> starts = starts(s.startsAt(), s.until()).stream()
                .filter(start -> !skip.contains(day(start)))
                .toList();
        if (starts.isEmpty()) {
            throw ProblemHandler.fieldProblem("skip", "At least one week has to stay.");
        }
        CalendarBookings.Extras unpaid =
                new CalendarBookings.Extras(s.extras().note(), null, s.extras().priceRon());
        for (Instant start : starts) {
            boolean first = start.equals(starts.getFirst());
            Booking b = bookings.add(
                    venueId,
                    s.customerName(),
                    s.customerPhone(),
                    s.courtId(),
                    s.sportId(),
                    start,
                    s.lengthMinutes(),
                    first && s.paid(),
                    first ? s.extras() : unpaid);
            // One just added on its own is found instead of saved again: it becomes this series' week.
            jdbc.update("UPDATE court_bookings SET series_id = ? WHERE id = ?", s.id(), b.id());
        }
        return series(s.id());
    }

    /**
     * Changes a booking and the next ones of its series. Paid and "did not come" are only ever about the one. A new
     * start moves each of the others by as many days, to the same local time. Those whose new day is in {@code skip}
     * stay as they are.
     */
    @Transactional
    public Booking change(UUID venueId, UUID bookingId, BookingChange c, Set<LocalDate> skip) {
        Booking first = bookings.own(venueId, bookingId, "booking", "booking-not-found");
        List<Runnable> steps = new ArrayList<>();
        Booking[] changed = new Booking[1];
        steps.add(() -> changed[0] = bookings.change(venueId, bookingId, c));
        for (Booking next : following(first)) {
            Instant start = c.startsAt() == null ? next.startsAt() : shifted(next, first, c.startsAt());
            if (skip.contains(day(start))) {
                continue;
            }
            BookingChange same = new BookingChange(
                    next.version(),
                    c.customerName(),
                    c.customerPhone(),
                    c.courtId(),
                    c.sportId(),
                    c.startsAt() == null ? null : start,
                    c.lengthMinutes(),
                    null,
                    null,
                    c.note(),
                    null,
                    c.priceRon(),
                    c.usualPrice(),
                    false);
            steps.add(() -> bookings.change(venueId, next.id(), same));
        }
        // Moved later, the last one goes first, so none lands on the next one before that has moved.
        if (c.startsAt() != null && c.startsAt().isAfter(first.startsAt())) {
            Collections.reverse(steps);
        }
        steps.forEach(Runnable::run);
        return changed[0];
    }

    /** Cancels a booking and the next ones of its series. */
    @Transactional
    public Booking cancel(UUID venueId, UUID bookingId, int version) {
        Booking first = bookings.own(venueId, bookingId, "booking", "booking-not-found");
        Booking cancelled = bookings.cancel(venueId, bookingId, version);
        for (Booking next : following(first)) {
            bookings.cancel(venueId, next.id(), next.version());
        }
        return cancelled;
    }

    /**
     * What came back of a series, soonest first.
     *
     * @param taken the days of those that stay cancelled, because their court is taken now
     */
    public record Restored(List<Booking> bookings, List<LocalDate> taken) {}

    /**
     * Brings a cancelled booking back with the next ones of its series that were cancelled together with it
     * (COURTAL-406), which have the time of the same change. Those whose time was taken meanwhile stay cancelled.
     */
    @Transactional
    public Restored restore(UUID venueId, UUID bookingId, int version) {
        Booking first = bookings.own(venueId, bookingId, "booking", "booking-not-found");
        List<Booking> next = first.seriesId() == null
                ? List.of()
                : jdbc.query(
                        "SELECT " + CalendarStore.BOOKING_COLUMNS
                                + """
                                 FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id
                                 JOIN court_bookings f ON f.id = ?
                                WHERE b.series_id = f.series_id AND b.starts_at > f.starts_at
                                  AND b.status = 'cancelled' AND b.changed_at = f.changed_at
                                ORDER BY b.starts_at
                                """,
                        CalendarStore.BOOKING,
                        bookingId);
        List<Booking> back = new ArrayList<>();
        List<LocalDate> taken = new ArrayList<>();
        back.add(bookings.restore(venueId, bookingId, version));
        for (Booking b : next) {
            Court court = store.court(b.courtId()).orElseThrow();
            if (week(court, b.startsAt(), b.lengthMinutes(), null, null).free()) {
                back.add(bookings.restore(venueId, b.id(), b.version()));
            } else {
                taken.add(day(b.startsAt()));
            }
        }
        return new Restored(back, taken);
    }

    // ---------------------------------------------------------------- the weeks

    /** The same local time every week, up to and with the last day. */
    private List<Instant> starts(Instant first, LocalDate until) {
        ZonedDateTime start = first.atZone(Availability.ZONE);
        LocalDate day = start.toLocalDate();
        if (day.isBefore(LocalDate.now(clock.withZone(Availability.ZONE)))) {
            throw ProblemHandler.fieldProblem("startsAt", "A booking cannot start on a day that has passed.");
        }
        if (until.isBefore(day.plusWeeks(1)) || until.isAfter(day.plusDays(MOST_DAYS))) {
            throw ProblemHandler.fieldProblem("until", "Choose a day from a week to a year after the first one.");
        }
        List<Instant> starts = new ArrayList<>();
        for (LocalDate d = day; !d.isAfter(until); d = d.plusWeeks(1)) {
            starts.add(at(d, start.toLocalTime()));
        }
        return starts;
    }

    /** Where {@code next} goes when {@code first} moves to {@code startsAt}. */
    private static Instant shifted(Booking next, Booking first, Instant startsAt) {
        if (startsAt.equals(first.startsAt())) {
            return next.startsAt();
        }
        long days = ChronoUnit.DAYS.between(day(first.startsAt()), day(startsAt));
        return at(
                day(next.startsAt()).plusDays(days),
                startsAt.atZone(Availability.ZONE).toLocalTime());
    }

    private static Instant at(LocalDate day, LocalTime time) {
        return day.atTime(time).atZone(Availability.ZONE).toInstant();
    }

    private static LocalDate day(Instant start) {
        return start.atZone(Availability.ZONE).toLocalDate();
    }

    /**
     * Whether the court is free, not counting the bookings that move along: {@code moving} and the next ones. {@code
     * its} is the booking of this week, or {@code null} for a new one.
     */
    private Week week(Court court, Instant start, int lengthMinutes, Booking moving, Booking its) {
        Integer held = jdbc.queryForObject(
                """
                SELECT count(*) FROM court_bookings
                WHERE court_id = ? AND status = 'confirmed' AND starts_at < ? AND ends_at > ?
                  AND id IS DISTINCT FROM ?::uuid
                  AND (series_id IS DISTINCT FROM ?::uuid OR series_id IS NULL OR starts_at < ?)
                """,
                Integer.class,
                court.id(),
                Timestamp.from(start.plusSeconds(lengthMinutes * 60L)),
                Timestamp.from(start),
                moving == null ? null : moving.id(),
                moving == null ? null : moving.seriesId(),
                Timestamp.from(moving == null ? start : moving.startsAt()));
        Integer collected = its == null
                ? null
                : jdbc.queryForObject(
                        "SELECT collected_cash_ron + collected_card_ron + collected_other_ron FROM court_bookings"
                                + " WHERE id = ?",
                        Integer.class,
                        its.id());
        return new Week(
                day(start),
                start,
                held != null && held == 0,
                open(court, start, lengthMinutes),
                collected == null ? 0 : collected);
    }

    /** Whether the court is open for the whole time, also across two opening times that touch. */
    private boolean open(Court court, Instant start, int lengthMinutes) {
        ZonedDateTime local = start.atZone(Availability.ZONE);
        int until = local.getHour() * 60 + local.getMinute();
        int end = until + lengthMinutes;
        for (Availability.Interval hours : store.hoursOn(court, local.toLocalDate()).stream()
                .sorted(Comparator.comparingInt(Availability.Interval::opens))
                .toList()) {
            if (hours.opens() <= until) {
                until = Math.max(until, hours.closes());
            }
        }
        return until >= end;
    }

    // ---------------------------------------------------------------- the series

    private List<Booking> series(UUID id) {
        return jdbc.query(
                "SELECT " + CalendarStore.BOOKING_COLUMNS
                        + " FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id"
                        + " WHERE b.series_id = ? ORDER BY b.starts_at",
                CalendarStore.BOOKING,
                id);
    }

    /** The confirmed ones after a booking, soonest first. None for one that does not repeat. */
    private List<Booking> following(Booking first) {
        if (first.seriesId() == null) {
            return List.of();
        }
        return series(first.seriesId()).stream()
                .filter(b -> b.status().equals("confirmed") && b.startsAt().isAfter(first.startsAt()))
                .toList();
    }
}
