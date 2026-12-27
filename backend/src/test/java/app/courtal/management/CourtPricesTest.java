package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.management.CalendarStore.Court;
import app.courtal.management.CourtPrices.Rule;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** What a booking costs with Enjoy's 2026 summer price list (COURTAL-269). */
class CourtPricesTest {

    private static final UUID ONE = UUID.randomUUID();
    private static final LocalDate MAY = LocalDate.of(2026, 5, 1);
    private static final LocalDate OCTOBER = LocalDate.of(2026, 10, 31);
    private static final List<Integer> WEEK = List.of(1, 2, 3, 4, 5);
    private static final List<Integer> ALL = List.of(1, 2, 3, 4, 5, 6, 7);

    /** 60 lei; on weekdays from 16:00 it is 70, or 60 with a membership; 10 more with floodlights from 21:00. */
    private static final List<Rule> SUMMER = List.of(
            new Rule(false, List.of(), WEEK, 16 * 60, 22 * 60, MAY, OCTOBER, 70, 60),
            new Rule(false, List.of(), ALL, 8 * 60, 22 * 60, MAY, OCTOBER, 60, null),
            new Rule(true, List.of(), ALL, 21 * 60, 22 * 60, MAY, OCTOBER, 10, null));

    private static final LocalDate TUESDAY = LocalDate.of(2026, 6, 9);
    private static final LocalDate SATURDAY = LocalDate.of(2026, 6, 13);

    private static int price(List<Rule> rules, LocalDate day, String time, int minutes, boolean member) {
        Court court = new Court(ONE, UUID.randomUUID(), "Teren 1", List.of("tennis"), "clay", false, 150, 1, true);
        return CourtPrices.price(
                rules,
                court,
                day.atTime(LocalTime.parse(time)).atZone(Availability.ZONE).toInstant(),
                minutes,
                member);
    }

    @Test
    void aWeekdayIsDearerFromFourAndABookingAcrossAddsUpTheParts() {
        assertThat(price(SUMMER, TUESDAY, "10:00", 60, false)).isEqualTo(60);
        assertThat(price(SUMMER, TUESDAY, "16:00", 60, false)).isEqualTo(70);
        assertThat(price(SUMMER, TUESDAY, "15:00", 120, false)).isEqualTo(130);
        assertThat(price(SUMMER, TUESDAY, "15:30", 60, false)).isEqualTo(65);
        // 20:30 to 22:00: an hour and a half at 70, an hour of it with floodlights.
        assertThat(price(SUMMER, TUESDAY, "20:30", 90, false)).isEqualTo(105 + 10);
    }

    @Test
    void aWeekendCostsTheSameAllDayAndAMemberPaysLess() {
        assertThat(price(SUMMER, SATURDAY, "18:00", 60, false)).isEqualTo(60);
        assertThat(price(SUMMER, TUESDAY, "18:00", 60, true)).isEqualTo(60);
        assertThat(price(SUMMER, TUESDAY, "21:00", 60, true)).isEqualTo(70);
        assertThat(price(SUMMER, TUESDAY, "10:00", 60, true)).isEqualTo(60);
    }

    @Test
    void outsideTheSeasonTheCourtsOwnPriceCounts() {
        assertThat(price(SUMMER, OCTOBER, "18:00", 60, false)).isEqualTo(60);
        assertThat(price(SUMMER, OCTOBER.plusDays(1), "18:00", 60, false)).isEqualTo(150);
        assertThat(price(SUMMER, MAY, "18:00", 60, false)).isEqualTo(70);
        assertThat(price(SUMMER, MAY.minusDays(1), "18:00", 90, false)).isEqualTo(225);
    }

    @Test
    void aPriceForOneCourtLeavesTheOthers() {
        Rule other = new Rule(false, List.of(UUID.randomUUID()), ALL, 0, 1440, null, null, 1, null);
        Rule own = new Rule(false, List.of(ONE), ALL, 0, 1440, null, null, 100, null);
        assertThat(price(List.of(other), TUESDAY, "18:00", 60, false)).isEqualTo(150);
        assertThat(price(List.of(other, own), TUESDAY, "18:00", 60, false)).isEqualTo(100);
    }

    @Test
    void partOfALeuIsRoundedUp() {
        Rule r = new Rule(false, List.of(), ALL, 0, 1440, null, null, 65, null);
        assertThat(price(List.of(r), TUESDAY, "18:00", 90, false)).isEqualTo(98);
    }
}
