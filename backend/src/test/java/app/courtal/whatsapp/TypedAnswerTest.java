package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** What people type for a day, an hour and a length (COURTAL-387). The messages are as the bot cleans them. */
class TypedAnswerTest {

    /** A Monday. */
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 28);

    @ParameterizedTest
    @CsvSource({
        "19, 19:00",
        "la 19, 19:00",
        "la ora 18, 18:00",
        "ora 18, 18:00",
        "18h30, 18:30",
        "18h, 18:00",
        "18 30, 18:30",
        "6 seara, 18:00",
        "sase seara, 18:00",
        "la sase seara, 18:00",
        "6pm, 18:00",
        "6 pm, 18:00",
        "8 dimineata, 08:00",
        "08 00, 08:00",
        "8 00, 08:00",
        "optsprezece, 18:00",
        "douazeci si unu, 21:00",
        "6 si jumatate seara, 18:30",
        "12, 12:00",
        "3 dupa amiaza, 15:00"
    })
    void anHourThatCanMeanOneTime(String said, LocalTime start) {
        TypedAnswer.Start s = TypedAnswer.start(said);
        assertThat(s.early()).isEqualTo(start);
        assertThat(s.late()).isNull();
        assertThat(s.lengthMinutes()).isNull();
    }

    @ParameterizedTest
    @CsvSource({
        "6, 06:00, 18:00",
        "la 6, 06:00, 18:00",
        "opt, 08:00, 20:00",
        "de la opt, 08:00, 20:00",
        "6 si jumatate, 06:30, 18:30"
    })
    void anHourThatCanMeanTwoTimes(String said, LocalTime early, LocalTime late) {
        assertThat(TypedAnswer.start(said)).isEqualTo(new TypedAnswer.Start(early, late, null));
    }

    @Test
    void anHourWithItsEnd() {
        assertThat(TypedAnswer.start("18-20")).isEqualTo(new TypedAnswer.Start(LocalTime.of(18, 0), null, 120));
        assertThat(TypedAnswer.start("19 00-20 30")).isEqualTo(new TypedAnswer.Start(LocalTime.of(19, 0), null, 90));
        assertThat(TypedAnswer.start("de la 18 la 19")).isEqualTo(new TypedAnswer.Start(LocalTime.of(18, 0), null, 60));
        assertThat(TypedAnswer.start("6-7").late()).isEqualTo(LocalTime.of(18, 0));
        assertThat(TypedAnswer.start("6-7").lengthMinutes()).isEqualTo(60);
        assertThat(TypedAnswer.start("11-1").lengthMinutes()).isEqualTo(120);
        assertThat(TypedAnswer.start("9am")).isEqualTo(new TypedAnswer.Start(LocalTime.of(9, 0), null, null));
        assertThat(TypedAnswer.start("20-18")).as("ends before it starts").isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"24", "25 00", "tenis", "", "maine", "am o intrebare", "5 ianuarie"})
    void notAnHour(String said) {
        assertThat(TypedAnswer.start(said)).isNull();
    }

    @ParameterizedTest
    @CsvSource({
        "60, 60",
        "90 min, 90",
        "90 de minute, 90",
        "120 minute, 120",
        "o ora, 60",
        "1 ora, 60",
        "1h, 60",
        "ora, ",
        "2 ore, 120",
        "doua ore, 120",
        "o ora si jumatate, 90",
        "1 ora si jumatate, 90",
        "1h30, 90",
        "1 5 ore, 90",
        "one hour, 60",
        "an hour, 60",
        "two hours, 120",
        "jumatate de ora, 30",
        "tenis, "
    })
    void aLength(String said, Integer minutes) {
        assertThat(TypedAnswer.length(said)).isEqualTo(minutes);
    }

    @ParameterizedTest
    @CsvSource({
        "azi, 2026-12-28",
        "diseara, 2026-12-28",
        "maine, 2026-12-29",
        "miine, 2026-12-29",
        "poimaine, 2026-12-30",
        "luni, 2026-12-28",
        "joi, 2026-12-31",
        "sambata asta, 2027-01-02",
        "pe sambata, 2027-01-02",
        "joi 31, 2026-12-31",
        "vineri 15, 2027-01-15",
        "31, 2026-12-31",
        "pe 5, 2027-01-05",
        "5 ianuarie, 2027-01-05",
        "in 5 ianuarie, 2027-01-05",
        "5 ianuarie 2027, 2027-01-05",
        "05 01 2027, 2027-01-05",
        "5 01 2027, 2027-01-05",
        "5 1 27, 2027-01-05",
        "05-01, 2027-01-05",
        "2027-01-05, 2027-01-05",
        "january 5, 2027-01-05",
        "mie 30 dec, 2026-12-30",
        "mar 10, 2027-03-10",
        "mar 5 ian, 2027-01-05",
        "miercuri 5 ianuarie, 2027-01-05",
        "peste 3 zile, 2026-12-31",
        "peste doua zile, 2026-12-30",
        "05 01 2020, 2020-01-05",
        "27 12, 2026-12-27",
        "27 decembrie, 2026-12-27",
        "1 decembrie, 2026-12-01",
        "27 noiembrie, 2027-11-27",
        "lunea viitoare, 2027-01-04",
        "vinerea viitoare, 2027-01-08",
        "next friday, 2027-01-08",
        "joi saptamana viitoare, 2027-01-07",
        "friday next week, 2027-01-08"
    })
    void aDay(String said, LocalDate day) {
        assertThat(TypedAnswer.day(said, TODAY)).isEqualTo(day);
    }

    @ParameterizedTest
    @ValueSource(strings = {"tenis", "", "31 02", "99", "45 ianuarie", "18 30", "baza test"})
    void notADay(String said) {
        assertThat(TypedAnswer.day(said, TODAY)).isNull();
    }

    @Test
    void aDateOfLastMonthHasPassedAlsoInJanuary() {
        assertThat(TypedAnswer.day("31 12", LocalDate.of(2027, 1, 5))).isEqualTo(LocalDate.of(2026, 12, 31));
        assertThat(TypedAnswer.day("31dec", LocalDate.of(2026, 12, 28))).isEqualTo(LocalDate.of(2026, 12, 31));
    }

    @ParameterizedTest
    @CsvSource({
        "cat costa pe 1 ianuarie, 2027-01-01",
        "cat costa sambata seara, 2027-01-02",
        "how much is it tomorrow, 2026-12-29",
        "cat costa vinerea viitoare, 2027-01-08",
        "cat costa, ",
        "cat costa la 19, ",
        "cat costa 2 ore, ",
        "pretul pentru 90 de minute, "
    })
    void aDayInAQuestion(String said, LocalDate day) {
        assertThat(TypedAnswer.dayIn(said, TODAY)).isEqualTo(day);
    }

    @Test
    void aWeekdayBeforeADateIsKnown() {
        assertThat(TypedAnswer.weekdayBeforeADate("miercuri 5 ianuarie")).isEqualTo(DayOfWeek.WEDNESDAY);
        assertThat(TypedAnswer.weekdayBeforeADate("mar 5 ian")).isEqualTo(DayOfWeek.TUESDAY);
        assertThat(TypedAnswer.weekdayBeforeADate("mar 10")).as("in March").isNull();
        assertThat(TypedAnswer.weekdayBeforeADate("5 ianuarie")).isNull();
    }
}
