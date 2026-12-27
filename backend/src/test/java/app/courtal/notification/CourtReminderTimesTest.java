package app.courtal.notification;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.notification.CourtReminderTimes.Due;
import app.courtal.notification.CourtReminderTimes.Moment;
import java.time.Instant;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;

/** COURTAL-280, decision D35: 24 hours and 3 hours before, never in the night, also when the clocks change. */
class CourtReminderTimesTest {

    static Instant at(String offsetDateTime) {
        return OffsetDateTime.parse(offsetDateTime).toInstant();
    }

    private static void times(String start, String day, String hours) {
        assertThat(CourtReminderTimes.dayBefore(at(start))).isEqualTo(at(day));
        assertThat(CourtReminderTimes.hoursBefore(at(start))).isEqualTo(at(hours));
    }

    @Test
    void aDayBeforeAndThreeHoursBefore() {
        times("2026-12-17T19:00+02:00", "2026-12-16T19:00+02:00", "2026-12-17T16:00+02:00");
        times("2026-12-17T11:00+02:00", "2026-12-16T11:00+02:00", "2026-12-17T08:00+02:00");
    }

    @Test
    void oneInTheNightGoesTheEveningBefore() {
        // 07:59 is still night.
        times("2026-12-17T10:59+02:00", "2026-12-16T10:59+02:00", "2026-12-16T20:00+02:00");
        times("2026-12-17T07:00+02:00", "2026-12-15T20:00+02:00", "2026-12-16T20:00+02:00");
        times("2026-12-17T22:00+02:00", "2026-12-16T20:00+02:00", "2026-12-17T19:00+02:00");
        times("2026-12-18T00:30+02:00", "2026-12-16T20:00+02:00", "2026-12-17T21:30+02:00");
    }

    @Test
    void theClocksChange() {
        // Back on Sunday 31 October 2027, forward on Sunday 28 March.
        times("2027-10-31T19:00+02:00", "2027-10-30T19:00+03:00", "2027-10-31T16:00+02:00");
        times("2027-03-28T19:00+03:00", "2027-03-27T19:00+02:00", "2027-03-28T16:00+03:00");
        times("2027-03-28T09:00+03:00", "2027-03-27T09:00+02:00", "2027-03-27T20:00+02:00");
    }

    @Test
    void neverLateAndNeverAfterTheStart() {
        Instant start = at("2026-12-17T19:00+02:00");
        assertThat(CourtReminderTimes.due(start, at("2026-12-16T18:59+02:00"))).isNull();
        assertThat(CourtReminderTimes.due(start, at("2026-12-16T19:59+02:00")))
                .isEqualTo(new Due(Moment.day, at("2026-12-16T19:00+02:00")));
        assertThat(CourtReminderTimes.due(start, at("2026-12-16T20:00+02:00"))).isNull();
        assertThat(CourtReminderTimes.due(start, at("2026-12-17T16:00+02:00")))
                .isEqualTo(new Due(Moment.hours, at("2026-12-17T16:00+02:00")));
        assertThat(CourtReminderTimes.due(start, at("2026-12-17T17:00+02:00"))).isNull();
        assertThat(CourtReminderTimes.due(start, start)).isNull();
    }
}
