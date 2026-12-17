package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.management.Availability.CourtDay;
import app.courtal.management.Availability.FreeStart;
import app.courtal.management.Availability.Interval;
import app.courtal.management.Availability.Taken;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** The free times on a day (COURTAL-233): the grid, the length, what is taken, a midday break and clock changes. */
class AvailabilityTest {

    private static final LocalDate FRIDAY = LocalDate.of(2026, 12, 18);
    private static final UUID ONE = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID TWO = UUID.fromString("00000000-0000-0000-0000-000000000002");

    private static Instant at(LocalDate day, String time) {
        return day.atTime(LocalTime.parse(time)).atZone(Availability.ZONE).toInstant();
    }

    private static List<String> starts(List<FreeStart> free) {
        return free.stream()
                .map(f -> f.startsAt().atZone(Availability.ZONE).toLocalTime().toString())
                .toList();
    }

    @Test
    void startsAreOnTheGridAndTheWholeLengthFitsBeforeClosing() {
        List<FreeStart> free = Availability.free(
                FRIDAY,
                List.of(new CourtDay(ONE, List.of(new Interval(8 * 60 + 15, 11 * 60)), List.of())),
                30,
                60,
                Instant.EPOCH);
        assertThat(starts(free)).containsExactly("08:30", "09:00", "09:30", "10:00");
    }

    @Test
    void aBookingThatEndsWhenTheNextStartsIsFine() {
        Taken nineToTen = new Taken(at(FRIDAY, "09:00"), at(FRIDAY, "10:00"));
        List<FreeStart> free = Availability.free(
                FRIDAY,
                List.of(new CourtDay(ONE, List.of(new Interval(8 * 60, 12 * 60)), List.of(nineToTen))),
                30,
                60,
                Instant.EPOCH);
        assertThat(starts(free)).containsExactly("08:00", "10:00", "10:30", "11:00");
    }

    @Test
    void aMiddayBreakSplitsTheDayAndTheNoticeCutsTheMorning() {
        List<FreeStart> free = Availability.free(
                FRIDAY,
                List.of(new CourtDay(
                        ONE, List.of(new Interval(8 * 60, 10 * 60), new Interval(14 * 60, 16 * 60)), List.of())),
                60,
                60,
                at(FRIDAY, "08:30"));
        assertThat(starts(free)).containsExactly("09:00", "14:00", "15:00");
    }

    @Test
    void eachStartListsEveryCourtFreeThenInTheGivenOrder() {
        Taken courtOneAtNine = new Taken(at(FRIDAY, "09:00"), at(FRIDAY, "10:00"));
        List<FreeStart> free = Availability.free(
                FRIDAY,
                List.of(
                        new CourtDay(ONE, List.of(new Interval(9 * 60, 11 * 60)), List.of(courtOneAtNine)),
                        new CourtDay(TWO, List.of(new Interval(9 * 60, 11 * 60)), List.of())),
                60,
                60,
                Instant.EPOCH);
        assertThat(free).hasSize(2);
        assertThat(free.get(0).courtIds()).containsExactly(TWO);
        assertThat(free.get(1).courtIds()).containsExactly(ONE, TWO);
    }

    @Test
    void theHourTheClocksSkipInMarchHasNoStarts() {
        LocalDate springForward = LocalDate.of(2027, 3, 28);
        List<FreeStart> free = Availability.free(
                springForward,
                List.of(new CourtDay(ONE, List.of(new Interval(2 * 60, 5 * 60)), List.of())),
                60,
                60,
                Instant.EPOCH);
        // 03:00 does not exist that night; 02:00 lasts until 04:00 local, so the hour is still 60 minutes long.
        assertThat(starts(free)).containsExactly("02:00", "04:00");
        assertThat(free.get(0).endsAt().getEpochSecond()
                        - free.get(0).startsAt().getEpochSecond())
                .isEqualTo(3600);
    }

    @Test
    void openingHoursStayLocalWhenTheClocksGoBack() {
        LocalDate fallBack = LocalDate.of(2027, 10, 31);
        List<FreeStart> free = Availability.free(
                fallBack,
                List.of(new CourtDay(ONE, List.of(new Interval(8 * 60, 10 * 60)), List.of())),
                60,
                60,
                Instant.EPOCH);
        assertThat(starts(free)).containsExactly("08:00", "09:00");
        assertThat(free.getFirst().startsAt()).isEqualTo(Instant.parse("2027-10-31T06:00:00Z"));
    }
}
