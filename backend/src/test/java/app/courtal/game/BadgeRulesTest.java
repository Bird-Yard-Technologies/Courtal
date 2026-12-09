package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Each badge rule on its own, including the week boundary of "4 weeks in a row" in Cluj. */
class BadgeRulesTest {

    @Test
    void eachRuleCountsItsOwnThing() {
        Map<String, Integer> p = BadgeRules.progress(
                new BadgeRules.Facts(7, 2, 1, 3, 4, List.of(Instant.parse("2026-12-01T17:00:00Z"))));
        assertThat(p)
                .containsEntry(BadgeRules.FIRST_GAME, 7)
                .containsEntry(BadgeRules.FIRST_ORGANISED, 2)
                .containsEntry(BadgeRules.FULL_SQUAD, 1)
                .containsEntry(BadgeRules.THREE_SPORTS, 3)
                .containsEntry(BadgeRules.NEW_PEOPLE_5, 4)
                .containsEntry(BadgeRules.WEEKS_IN_ROW_4, 1);
    }

    @Test
    void nothingPlayedIsNoProgress() {
        assertThat(BadgeRules.progress(new BadgeRules.Facts(0, 0, 0, 0, 0, List.of())))
                .allSatisfy((badge, n) -> assertThat(n).as(badge).isZero());
    }

    @Test
    void weeksRunMondayToSundayInCluj() {
        // Sunday 6 December 23:30 in Cluj (UTC+2) and Monday 7 December 00:30: two different weeks.
        Instant sundayNight = Instant.parse("2026-12-06T21:30:00Z");
        Instant mondayEarly = Instant.parse("2026-12-06T22:30:00Z");
        assertThat(BadgeRules.longestWeekRun(List.of(sundayNight, mondayEarly))).isEqualTo(2);

        // Monday 00:30 and Sunday 23:30 of the same week: one week, even though UTC puts them in different weeks.
        Instant mondayStart = Instant.parse("2026-11-29T22:30:00Z"); // Mon 30 Nov 00:30 in Cluj
        Instant sundayEnd = Instant.parse("2026-12-06T21:30:00Z"); // Sun 6 Dec 23:30 in Cluj
        assertThat(BadgeRules.longestWeekRun(List.of(mondayStart, sundayEnd))).isEqualTo(1);
    }

    @Test
    void aGapBreaksTheRunAndTheLongestRunCounts() {
        List<Instant> games = List.of(
                Instant.parse("2026-10-05T16:00:00Z"), // week of 5 Oct
                Instant.parse("2026-10-14T16:00:00Z"), // week of 12 Oct
                Instant.parse("2026-10-15T16:00:00Z"), // same week again
                // no game in the week of 19 Oct
                Instant.parse("2026-10-27T16:00:00Z"), // week of 26 Oct, after the change to winter time
                Instant.parse("2026-11-03T16:00:00Z"), // week of 2 Nov
                Instant.parse("2026-11-12T16:00:00Z")); // week of 9 Nov
        assertThat(BadgeRules.longestWeekRun(games)).isEqualTo(3);

        List<Instant> fourWeeks = List.of(
                Instant.parse("2026-11-16T18:00:00Z"),
                Instant.parse("2026-11-10T09:00:00Z"),
                Instant.parse("2026-11-23T18:00:00Z"),
                Instant.parse("2026-12-03T18:00:00Z"));
        assertThat(BadgeRules.longestWeekRun(fourWeeks)).as("in any order").isEqualTo(4);
        assertThat(BadgeRules.longestWeekRun(List.of())).isZero();
    }
}
