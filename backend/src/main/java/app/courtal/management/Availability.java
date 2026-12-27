package app.courtal.management;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * The free times on a day (section 4 of the venue calendar guide, COURTAL-233): every start on the venue's grid at
 * which a court is open and free for the whole length. Pure, so it is tested on its own, clock changes included.
 */
public final class Availability {

    public static final ZoneId ZONE = ZoneId.of("Europe/Bucharest");

    private Availability() {}

    /** Opening hours of one interval, in minutes from local midnight; {@code closes} may be 1440. */
    public record Interval(int opens, int closes) {

        public Interval {
            if (opens < 0 || closes > 1440 || closes <= opens) {
                throw new IllegalArgumentException("Opening hours must open before they close, within the day");
            }
        }
    }

    /** A time a court is taken, by a booking or a block. */
    public record Taken(Instant startsAt, Instant endsAt) {}

    /** One court on that day: its hours with closed days already taken out, and what is taken. */
    public record CourtDay(UUID courtId, List<Interval> hours, List<Taken> taken) {}

    /** A start, with every court free for the whole length, in the order the courts were given. */
    public record FreeStart(Instant startsAt, Instant endsAt, List<UUID> courtIds) {}

    /** The free starts on {@code day}, soonest first; see {@link #starts}. */
    static List<FreeStart> free(
            LocalDate day, List<CourtDay> courts, int stepMinutes, int lengthMinutes, Instant earliest) {
        return starts(day, courts, stepMinutes, lengthMinutes, earliest).stream()
                .filter(s -> !s.courtIds().isEmpty())
                .toList();
    }

    /**
     * Every start on {@code day} at which a court is open for the whole length, soonest first; one with no courts is
     * taken on all of them.
     *
     * @param stepMinutes starts are on this grid, counted from local midnight
     * @param earliest nothing starts before this (now plus the notice)
     */
    static List<FreeStart> starts(
            LocalDate day, List<CourtDay> courts, int stepMinutes, int lengthMinutes, Instant earliest) {
        Map<Instant, FreeStart> byStart = new LinkedHashMap<>();
        for (CourtDay court : courts) {
            for (Interval interval : court.hours()) {
                int first = ((interval.opens() + stepMinutes - 1) / stepMinutes) * stepMinutes;
                for (int minute = first; minute + lengthMinutes <= interval.closes(); minute += stepMinutes) {
                    Instant start = at(day, minute);
                    if (start == null || start.isBefore(earliest)) {
                        continue;
                    }
                    Instant end = start.plusSeconds(lengthMinutes * 60L);
                    boolean taken = court.taken().stream()
                            .anyMatch(t -> t.startsAt().isBefore(end) && start.isBefore(t.endsAt()));
                    FreeStart known = byStart.get(start);
                    List<UUID> ids = new ArrayList<>(known == null ? List.of() : known.courtIds());
                    if (!taken) {
                        ids.add(court.courtId());
                    }
                    byStart.put(start, new FreeStart(start, end, ids));
                }
            }
        }
        return byStart.values().stream()
                .sorted((a, b) -> a.startsAt().compareTo(b.startsAt()))
                .toList();
    }

    /**
     * The instant of a local time on a day, or {@code null} for a time the clocks skip (03:00 to 04:00 on the last
     * Sunday of March). On the day the clocks go back, the earlier of the two 03:00 to 04:00 is used.
     */
    public static Instant at(LocalDate day, int minuteOfDay) {
        LocalDateTime local = day.atStartOfDay().plusMinutes(minuteOfDay);
        ZonedDateTime zoned = local.atZone(ZONE);
        if (!zoned.toLocalDateTime().equals(local)) {
            return null;
        }
        return zoned.toInstant();
    }
}
