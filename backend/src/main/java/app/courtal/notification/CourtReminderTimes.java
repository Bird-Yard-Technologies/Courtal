package app.courtal.notification;

import app.courtal.game.GameService;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZonedDateTime;

/**
 * When a booked court is reminded (COURTAL-280, decision D35): 24 hours before, at the same time of the day, and 3 hours
 * before. One that would go out in the night goes at {@link #EVENING} the evening before it. A game with a booked court
 * follows the same times.
 */
public final class CourtReminderTimes {

    static final Duration HOURS_BEFORE = Duration.ofHours(3);
    static final LocalTime NIGHT_FROM = LocalTime.of(22, 0);
    static final LocalTime NIGHT_TO = LocalTime.of(8, 0);
    static final LocalTime EVENING = LocalTime.of(20, 0);

    /** The first reminder is at most 36 hours before the start, 37 across a clock change. */
    public static final Duration LOOK_AHEAD = Duration.ofHours(38);

    /** Which reminder it is; stored in {@code court_booking_reminders.moment}. */
    public enum Moment {
        day,
        hours
    }

    /** A reminder due now, and the time it was due. */
    public record Due(Moment moment, Instant at) {}

    private CourtReminderTimes() {}

    static Instant dayBefore(Instant start) {
        return awake(start.atZone(GameService.CLUJ).minusDays(1));
    }

    static Instant hoursBefore(Instant start) {
        return awake(start.minus(HOURS_BEFORE).atZone(GameService.CLUJ));
    }

    /** The time itself, or the evening before the night it falls in. */
    private static Instant awake(ZonedDateTime at) {
        LocalTime time = at.toLocalTime();
        if (time.isBefore(NIGHT_TO)) {
            return at.toLocalDate()
                    .minusDays(1)
                    .atTime(EVENING)
                    .atZone(GameService.CLUJ)
                    .toInstant();
        }
        return time.isBefore(NIGHT_FROM)
                ? at.toInstant()
                : at.toLocalDate().atTime(EVENING).atZone(GameService.CLUJ).toInstant();
    }

    /** The reminder due at {@code now}, or {@code null}: none is sent more than an hour late. */
    public static Due due(Instant start, Instant now) {
        if (!now.isBefore(start)) {
            return null;
        }
        Instant hours = hoursBefore(start);
        if (!now.isBefore(hours)) {
            return onTime(hours, now) ? new Due(Moment.hours, hours) : null;
        }
        Instant day = dayBefore(start);
        return onTime(day, now) ? new Due(Moment.day, day) : null;
    }

    private static boolean onTime(Instant due, Instant now) {
        return !now.isBefore(due) && now.isBefore(due.plus(GameReminders.AT_MOST_LATE));
    }
}
