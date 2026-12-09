package app.courtal.game;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

/**
 * The six badges of the seed ({@code BADGES}) as rules over a player's finished games. Pure, so each rule is unit
 * tested; {@link Badges} gathers the facts and stores the result.
 */
final class BadgeRules {

    static final String FIRST_GAME = "first_game";
    static final String FIRST_ORGANISED = "first_organised";
    static final String FULL_SQUAD = "full_squad";
    static final String THREE_SPORTS = "three_sports";
    static final String NEW_PEOPLE_5 = "new_people_5";
    static final String WEEKS_IN_ROW_4 = "weeks_in_row_4";

    private BadgeRules() {}

    /**
     * What a player has done in finished games.
     *
     * @param gamesPlayed games played, as a player or the organiser
     * @param organised games organised
     * @param fullSquads games organised in which every spot was taken
     * @param sports different sports played
     * @param gamesWithNewPeople games with at least one person met for the first time
     * @param playedAt when each game started
     */
    record Facts(
            int gamesPlayed,
            int organised,
            int fullSquads,
            int sports,
            int gamesWithNewPeople,
            Collection<Instant> playedAt) {}

    /** How far the player is with each badge, before capping at the badge's target. */
    static Map<String, Integer> progress(Facts f) {
        return Map.of(
                FIRST_GAME, f.gamesPlayed(),
                FIRST_ORGANISED, f.organised(),
                FULL_SQUAD, f.fullSquads(),
                THREE_SPORTS, f.sports(),
                NEW_PEOPLE_5, f.gamesWithNewPeople(),
                WEEKS_IN_ROW_4, longestWeekRun(f.playedAt()));
    }

    /**
     * The most consecutive calendar weeks with at least one game. Weeks run Monday to Sunday in Cluj
     * ({@link GameService#CLUJ}), so a game on Sunday at 23:30 and one on Monday at 00:30 are in two weeks.
     */
    static int longestWeekRun(Collection<Instant> playedAt) {
        TreeSet<LocalDate> weeks = new TreeSet<>();
        for (Instant at : playedAt) {
            weeks.add(
                    at.atZone(GameService.CLUJ).toLocalDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)));
        }
        int best = 0;
        int run = 0;
        LocalDate previous = null;
        for (LocalDate week : List.copyOf(weeks)) {
            run = previous != null && previous.plusWeeks(1).equals(week) ? run + 1 : 1;
            best = Math.max(best, run);
            previous = week;
        }
        return best;
    }
}
