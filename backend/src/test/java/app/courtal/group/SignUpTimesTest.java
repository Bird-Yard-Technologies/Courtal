package app.courtal.group;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

/** COURTAL-156: a game's sign-up times are local times in Cluj, also in the weeks the clocks change. */
class SignUpTimesTest {

    static final ZoneId CLUJ = ZoneId.of("Europe/Bucharest");

    static SignUpRules.Settings settings() {
        return SignUpRules.defaults(); // opens 2 days before at 18:00, closes the day before at 20:00, late at 22:00
    }

    static Instant cluj(String localDateTime) {
        return LocalDateTime.parse(localDateTime).atZone(CLUJ).toInstant();
    }

    @Test
    void anOrdinaryWeek() {
        SignUpTimes t = SignUpTimes.of(settings(), cluj("2027-01-14T19:00"), cluj("2027-01-10T10:00"));
        assertThat(t.opensAt()).isEqualTo(Instant.parse("2027-01-12T16:00:00Z"));
        assertThat(t.closesAt()).isEqualTo(Instant.parse("2027-01-13T18:00:00Z"));
        assertThat(t.lateAfter()).isEqualTo(Instant.parse("2027-01-13T20:00:00Z"));
    }

    @Test
    void theMarchClockChangeKeepsLocalTimes() {
        // The clocks go forward on Sunday 28 March 2027: the game is on the Monday after, at 19:00 summer time.
        SignUpTimes t = SignUpTimes.of(settings(), cluj("2027-03-29T19:00"), cluj("2027-03-20T10:00"));
        assertThat(t.opensAt()).as("Saturday 18:00, winter time").isEqualTo(Instant.parse("2027-03-27T16:00:00Z"));
        assertThat(t.closesAt()).as("Sunday 20:00, summer time").isEqualTo(Instant.parse("2027-03-28T17:00:00Z"));
        assertThat(t.lateAfter()).isEqualTo(Instant.parse("2027-03-28T19:00:00Z"));
        assertThat(t.opensAt().atZone(CLUJ).toLocalTime()).isEqualTo(LocalTime.of(18, 0));
        assertThat(t.closesAt().atZone(CLUJ).toLocalTime()).isEqualTo(LocalTime.of(20, 0));
    }

    @Test
    void theOctoberClockChangeKeepsLocalTimes() {
        // The clocks go back on Sunday 31 October 2027.
        SignUpTimes t = SignUpTimes.of(settings(), cluj("2027-11-01T19:00"), cluj("2027-10-20T10:00"));
        assertThat(t.opensAt()).as("Saturday 18:00, summer time").isEqualTo(Instant.parse("2027-10-30T15:00:00Z"));
        assertThat(t.closesAt()).as("Sunday 20:00, winter time").isEqualTo(Instant.parse("2027-10-31T18:00:00Z"));
    }

    @Test
    void signUpNeverOpensBeforeTheGameExists() {
        Instant start = cluj("2027-01-14T19:00");
        SignUpTimes created = SignUpTimes.of(settings(), start, cluj("2027-01-13T09:00"));
        assertThat(created.opensAt()).isEqualTo(cluj("2027-01-13T09:00"));
        assertThat(created.closesAt()).isEqualTo(cluj("2027-01-13T20:00"));

        SignUpTimes afterClose = SignUpTimes.of(settings(), start, cluj("2027-01-13T21:00"));
        assertThat(afterClose.opensAt())
                .as("created after closesAt: both steps are due at once")
                .isEqualTo(afterClose.closesAt());
    }
}
