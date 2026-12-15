package app.courtal.notification;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.notification.GameReminders.Due;
import app.courtal.notification.GameReminders.Moment;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;

/**
 * COURTAL-175: when each reminder is due, in Cluj time and across clock changes. The expected times are written with
 * their offsets: +03:00 in summer, +02:00 in winter. In 2027 the clocks go forward on Sunday 28 March and back on
 * Sunday 31 October.
 */
class GameReminderTimesTest {

    static Instant at(String offsetDateTime) {
        return OffsetDateTime.parse(offsetDateTime).toInstant();
    }

    @Test
    void theEveningBeforeIsSevenInTheEveningInClujOnTheDayBefore() {
        assertThat(GameReminders.EVENING.toString()).isEqualTo("19:00");
        // Winter.
        assertThat(GameReminders.eveningBefore(at("2026-12-17T19:00+02:00"))).isEqualTo(at("2026-12-16T19:00+02:00"));
        // Just after midnight: still the day before.
        assertThat(GameReminders.eveningBefore(at("2026-12-17T00:30+02:00"))).isEqualTo(at("2026-12-16T19:00+02:00"));
        // Summer.
        assertThat(GameReminders.eveningBefore(at("2027-06-10T08:00+03:00"))).isEqualTo(at("2027-06-09T19:00+03:00"));
    }

    @Test
    void theOctoberClockChangeKeepsLocalTimes() {
        // A game on Sunday 31 October 2027 at 19:00, after the clocks went back: the evening before is Saturday 19:00,
        // still summer time, and 2 hours before is 17:00 local.
        Instant start = at("2027-10-31T19:00+02:00");
        assertThat(GameReminders.eveningBefore(start)).isEqualTo(at("2027-10-30T19:00+03:00"));
        assertThat(GameReminders.due(start, at("2027-10-30T18:59+03:00"))).isNull();
        assertThat(GameReminders.due(start, at("2027-10-30T19:00+03:00")))
                .isEqualTo(new Due(Moment.EVENING_BEFORE, at("2027-10-30T19:00+03:00")));
        assertThat(GameReminders.due(start, at("2027-10-31T17:00+02:00")))
                .isEqualTo(new Due(Moment.HOURS_BEFORE, at("2027-10-31T17:00+02:00")));

        // A game on the Monday after: the evening before is Sunday 19:00, winter time.
        assertThat(GameReminders.eveningBefore(at("2027-11-01T19:00+02:00"))).isEqualTo(at("2027-10-31T19:00+02:00"));
    }

    @Test
    void theMarchClockChangeKeepsLocalTimes() {
        // A game on Monday 29 March 2027 at 19:00: the evening before is Sunday 19:00, after the clocks went forward.
        Instant start = at("2027-03-29T19:00+03:00");
        assertThat(GameReminders.eveningBefore(start)).isEqualTo(at("2027-03-28T19:00+03:00"));
        assertThat(GameReminders.due(start, at("2027-03-28T19:00+03:00")))
                .isEqualTo(new Due(Moment.EVENING_BEFORE, at("2027-03-28T19:00+03:00")));
        assertThat(GameReminders.due(start, at("2027-03-29T17:00+03:00")))
                .isEqualTo(new Due(Moment.HOURS_BEFORE, at("2027-03-29T17:00+03:00")));

        // A game on the Sunday of the change itself: the evening before is Saturday 19:00, winter time.
        assertThat(GameReminders.eveningBefore(at("2027-03-28T10:00+03:00"))).isEqualTo(at("2027-03-27T19:00+02:00"));
        // Two hours before is two real hours, even across the missing hour: before 06:00 summer time comes 01:00 UTC.
        assertThat(GameReminders.due(at("2027-03-28T06:00+03:00"), at("2027-03-28T01:00Z")))
                .isEqualTo(new Due(Moment.HOURS_BEFORE, at("2027-03-28T01:00Z")));
    }

    @Test
    void eachReminderIsDueFromItsTimeAndNeverLate() {
        Instant start = at("2026-12-17T19:00+02:00");
        Instant evening = at("2026-12-16T19:00+02:00");
        Instant hoursBefore = at("2026-12-17T17:00+02:00");

        assertThat(GameReminders.due(start, evening.minusSeconds(1))).isNull();
        assertThat(GameReminders.due(start, evening)).isEqualTo(new Due(Moment.EVENING_BEFORE, evening));
        assertThat(GameReminders.due(start, evening.plus(Duration.ofMinutes(59))))
                .isEqualTo(new Due(Moment.EVENING_BEFORE, evening));
        // More than an hour late, after a restart for example: not sent.
        assertThat(GameReminders.due(start, evening.plus(GameReminders.AT_MOST_LATE)))
                .isNull();
        assertThat(GameReminders.due(start, hoursBefore.minusSeconds(1))).isNull();

        assertThat(GameReminders.due(start, hoursBefore)).isEqualTo(new Due(Moment.HOURS_BEFORE, hoursBefore));
        assertThat(GameReminders.due(start, hoursBefore.plus(Duration.ofMinutes(59))))
                .isEqualTo(new Due(Moment.HOURS_BEFORE, hoursBefore));
        assertThat(GameReminders.due(start, hoursBefore.plus(GameReminders.AT_MOST_LATE)))
                .isNull();
        // Never once the game started.
        assertThat(GameReminders.due(start, start)).isNull();
        assertThat(GameReminders.due(start, start.plusSeconds(60))).isNull();
    }

    @Test
    void aGameJustAfterMidnightGetsBothReminders() {
        Instant start = at("2026-12-17T00:30+02:00");
        assertThat(GameReminders.due(start, at("2026-12-16T19:00+02:00")))
                .isEqualTo(new Due(Moment.EVENING_BEFORE, at("2026-12-16T19:00+02:00")));
        assertThat(GameReminders.due(start, at("2026-12-16T22:30+02:00")))
                .isEqualTo(new Due(Moment.HOURS_BEFORE, at("2026-12-16T22:30+02:00")));
    }
}
