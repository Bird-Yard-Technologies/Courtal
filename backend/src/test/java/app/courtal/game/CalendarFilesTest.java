package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class CalendarFilesTest {

    static final UUID GAME = UUID.fromString("3a7d9f2e-1b4c-4d5e-8f6a-7b8c9d0e1f2a");
    final CalendarFiles files = new CalendarFiles();

    CalendarFiles.Event event(Instant start, int minutes, boolean cancelled, String location) {
        return new CalendarFiles.Event(
                GAME,
                "Football 6v6",
                start,
                start.plusSeconds(60L * minutes),
                location,
                "https://courtal.app/g/7KQ2WD",
                cancelled,
                0,
                Instant.parse("2026-12-08T09:30:00Z"));
    }

    @Test
    void localTimesAreRightOnBothSidesOfTheDaylightSavingChange() {
        // Romania moves to summer time on the last Sunday of March 2027 (28 March).
        String winter = files.render(event(Instant.parse("2027-03-27T17:00:00Z"), 90, false, "Făget Sport Arena"));
        String summer = files.render(event(Instant.parse("2027-03-28T16:00:00Z"), 90, false, "Făget Sport Arena"));

        assertThat(winter)
                .contains("DTSTART;TZID=Europe/Bucharest:20270327T190000\r\n")
                .contains("DTEND;TZID=Europe/Bucharest:20270327T203000\r\n");
        assertThat(summer)
                .contains("DTSTART;TZID=Europe/Bucharest:20270328T190000\r\n")
                .contains("DTEND;TZID=Europe/Bucharest:20270328T203000\r\n");
        // And back to winter time on the last Sunday of October 2027 (31 October).
        assertThat(files.render(event(Instant.parse("2027-10-31T17:00:00Z"), 60, false, "Unirea")))
                .contains("DTSTART;TZID=Europe/Bucharest:20271031T190000\r\n");
    }

    @Test
    void isAValidCalendarWithTheTimeZoneRules() {
        String ics = files.render(event(Instant.parse("2026-12-12T17:00:00Z"), 90, false, "Făget Sport Arena"));

        assertThat(ics).startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n").endsWith("END:VCALENDAR\r\n");
        assertThat(ics)
                .contains("BEGIN:VTIMEZONE\r\nTZID:Europe/Bucharest\r\n")
                .contains("RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU")
                .contains("RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU")
                .contains("UID:" + GAME + "@courtal.app\r\n")
                .contains("DTSTAMP:20261208T093000Z\r\n")
                .contains("SUMMARY:Football 6v6\r\n")
                .contains("DESCRIPTION:https://courtal.app/g/7KQ2WD\r\n")
                .contains("STATUS:CONFIRMED\r\n");
        // Every line ends with CRLF and no line is longer than 75 bytes.
        for (String line : ics.split("\r\n")) {
            assertThat(line.getBytes(StandardCharsets.UTF_8).length).as(line).isLessThanOrEqualTo(75);
            assertThat(line).doesNotContain("\n");
        }
    }

    @Test
    void textIsEscapedAndLongLinesAreFolded() {
        String location = "Baza Sportivă „Unirea”, Strada Augustin Bunea 1; terenul din spate, lângă vestiare";
        String ics = files.render(event(Instant.parse("2026-12-12T17:00:00Z"), 90, false, location));

        String unfolded = ics.replace("\r\n ", "");
        assertThat(unfolded)
                .contains("LOCATION:Baza Sportivă „Unirea”\\, Strada Augustin Bunea 1\\; terenul din spate\\, lângă"
                        + " vestiare\r\n");
        assertThat(ics).contains("\r\n "); // it was folded
        for (String line : ics.split("\r\n")) {
            assertThat(line.getBytes(StandardCharsets.UTF_8).length).isLessThanOrEqualTo(75);
        }
    }

    @Test
    void aCancelledGameIsMarkedCancelled() {
        assertThat(files.render(event(Instant.parse("2026-12-12T17:00:00Z"), 90, true, "Unirea")))
                .contains("STATUS:CANCELLED\r\n");
    }
}
