package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

/** When attendance exists and when the organiser can set it (COURTAL-155), without a database. */
class AttendanceWindowTest {

    static final Instant START = Instant.parse("2026-12-17T17:30:00Z");

    @Test
    void attendanceExistsFromTheStartOfAGameThatWasNotCancelled() {
        assertThat(Attendances.started(GameStatus.scheduled, START, START.minusSeconds(1)))
                .isFalse();
        assertThat(Attendances.started(GameStatus.scheduled, START, START)).isTrue();
        assertThat(Attendances.started(GameStatus.finished, START, START.plusSeconds(3600)))
                .isTrue();
        assertThat(Attendances.started(GameStatus.cancelled, START, START.plusSeconds(3600)))
                .isFalse();
        assertThat(Attendances.started(GameStatus.scheduled, null, START))
                .as("no time yet")
                .isFalse();
    }

    @Test
    void theOrganiserSetsItUntil30DaysAfterTheStart() {
        assertThat(Attendances.open(GameStatus.scheduled, START, START.minusSeconds(1)))
                .isFalse();
        assertThat(Attendances.open(GameStatus.scheduled, START, START)).isTrue();
        assertThat(Attendances.open(GameStatus.finished, START, START.plus(Duration.ofDays(30))))
                .isTrue();
        assertThat(Attendances.open(
                        GameStatus.finished,
                        START,
                        START.plus(Duration.ofDays(30)).plusSeconds(1)))
                .isFalse();
        assertThat(Attendances.open(GameStatus.cancelled, START, START.plusSeconds(60)))
                .isFalse();
    }
}
