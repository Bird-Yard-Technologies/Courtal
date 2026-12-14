package app.courtal.match;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Decision D7, rule by rule, on a tennis request for Tuesday 15 December 2026 seen from the Monday before. */
class MatchRulesTest {

    static final Map<String, Set<Integer>> WINDOWS = Map.of(
            "morning", Set.of(8, 9, 10, 11),
            "midday", Set.of(12, 13, 14, 15),
            "afternoon", Set.of(16, 17, 18),
            "evening", Set.of(19, 20, 21, 22),
            "anytime", Set.of(8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22));

    static final LocalDate MONDAY = LocalDate.of(2026, 12, 14);
    static final LocalDate TUESDAY = MONDAY.plusDays(1);
    /** Clujana and TCI Social Club in the seed: about 4.5 km apart. */
    static final double[] CLUJANA = {46.789972, 23.611365};

    static final double[] TCI = {46.752171, 23.631995};

    final UUID me = UUID.randomUUID();

    static Instant at(LocalDate day, int hour, int minute) {
        return ZonedDateTime.of(
                        day.getYear(), day.getMonthValue(), day.getDayOfMonth(), hour, minute, 0, 0, GameService.CLUJ)
                .toInstant();
    }

    MatchRules.Request request(int km, double[] near, List<String> windows) {
        return new MatchRules.Request(
                UUID.randomUUID(),
                me,
                "tennis",
                "cluj",
                km,
                near == null ? null : near[0],
                near == null ? null : near[1],
                Set.of(TUESDAY),
                false,
                windows,
                Map.of());
    }

    MatchRules.Request anytime() {
        return request(5, null, List.of("anytime"));
    }

    static MatchRules.Game game(
            String sport, String city, String level, String from, String to, Instant start, double[] venue) {
        return new MatchRules.Game(
                UUID.randomUUID(),
                UUID.randomUUID(),
                sport,
                city,
                level,
                from == null ? null : new BigDecimal(from),
                to == null ? null : new BigDecimal(to),
                start,
                venue == null ? null : venue[0],
                venue == null ? null : venue[1]);
    }

    static MatchRules.Game beginners(Instant start, double[] venue) {
        return game("tennis", "cluj", "beg", "0", "3", start, venue);
    }

    Optional<MatchRules.Fit> fit(MatchRules.Request request, String level, MatchRules.Game game) {
        return MatchRules.fit(request, level == null ? null : new BigDecimal(level), game, MONDAY, WINDOWS);
    }

    @Test
    void theSportAndTheCityMustBeTheSame() {
        Instant start = at(TUESDAY, 18, 0);
        assertThat(fit(anytime(), null, beginners(start, null))).isPresent();
        assertThat(fit(anytime(), null, game("padel", "cluj", "beg", "0", "3", start, null)))
                .isEmpty();
        assertThat(fit(anytime(), null, game("tennis", "buc", "beg", "0", "3", start, null)))
                .isEmpty();
    }

    @Test
    void myOwnGameIsNeverAMatch() {
        MatchRules.Game other = beginners(at(TUESDAY, 18, 0), null);
        MatchRules.Game mine = new MatchRules.Game(
                other.id(),
                me,
                "tennis",
                "cluj",
                "beg",
                other.levelFrom(),
                other.levelTo(),
                other.startsAt(),
                null,
                null);
        assertThat(fit(anytime(), null, mine)).isEmpty();
    }

    @Test
    void theLevelMustBeInsideTheGamesRange() {
        Instant start = at(TUESDAY, 18, 0);
        MatchRules.Game beginner = beginners(start, null);
        MatchRules.Game intermediate = game("tennis", "cluj", "int", "2", "5", start, null);
        MatchRules.Game advanced = game("tennis", "cluj", "adv", "4", "6", start, null);
        MatchRules.Game elite = game("tennis", "cluj", "elite", "6", "7", start, null);

        // The ranges overlap, and both ends are inside.
        assertThat(fit(anytime(), "3.0", beginner)).isPresent();
        assertThat(fit(anytime(), "3.0", intermediate)).isPresent();
        assertThat(fit(anytime(), "3.1", beginner)).isEmpty();
        assertThat(fit(anytime(), "1.9", intermediate)).isEmpty();
        assertThat(fit(anytime(), "6.0", advanced)).isPresent();
        assertThat(fit(anytime(), "6.0", elite)).isPresent();
        assertThat(fit(anytime(), "5.9", elite)).isEmpty();
        assertThat(fit(anytime(), "3.4", advanced)).isEmpty();

        // A level the seed gave no range matches nobody who has a level.
        assertThat(fit(anytime(), "3.4", game("tennis", "cluj", "int", null, null, start, null)))
                .isEmpty();
    }

    @Test
    void aPlayerWithNoLevelMatchesBeginnerGamesOnly() {
        Instant start = at(TUESDAY, 18, 0);
        assertThat(fit(anytime(), null, beginners(start, null))).isPresent();
        assertThat(fit(anytime(), null, game("tennis", "cluj", "int", "2", "5", start, null)))
                .isEmpty();
        assertThat(fit(anytime(), null, game("tennis", "cluj", "adv", "4", "6", start, null)))
                .isEmpty();
    }

    @Test
    void theGameStartsOnAChosenDayInsideAChosenWindow() {
        MatchRules.Request afternoons = request(5, null, List.of("afternoon"));
        assertThat(fit(afternoons, null, beginners(at(TUESDAY, 18, 30), null)))
                .as("18:30 is in the 18 o'clock hour")
                .isPresent();
        assertThat(fit(afternoons, null, beginners(at(TUESDAY, 19, 0), null))).isEmpty();
        assertThat(fit(afternoons, null, beginners(at(TUESDAY.plusDays(1), 18, 0), null)))
                .as("a day that was not chosen")
                .isEmpty();
        assertThat(fit(request(5, null, List.of("morning", "evening")), null, beginners(at(TUESDAY, 21, 0), null)))
                .isPresent();
        assertThat(fit(anytime(), null, beginners(at(TUESDAY, 7, 0), null)))
                .as("the hour grid starts at 8")
                .isEmpty();
    }

    @Test
    void daysInThePastAreIgnored() {
        MatchRules.Game game = beginners(at(TUESDAY, 18, 0), null);
        assertThat(MatchRules.fit(anytime(), null, game, TUESDAY, WINDOWS)).isPresent();
        assertThat(MatchRules.fit(anytime(), null, game, TUESDAY.plusDays(1), WINDOWS))
                .isEmpty();
    }

    @Test
    void withPerDayOnTheHoursOfThatDayCount() {
        MatchRules.Request perDay = new MatchRules.Request(
                UUID.randomUUID(),
                me,
                "tennis",
                "cluj",
                5,
                null,
                null,
                Set.of(TUESDAY, TUESDAY.plusDays(1)),
                true,
                List.of(),
                Map.of(TUESDAY, Set.of(18, 19), TUESDAY.plusDays(1), Set.of(10)));
        assertThat(fit(perDay, null, beginners(at(TUESDAY, 19, 0), null))).isPresent();
        assertThat(fit(perDay, null, beginners(at(TUESDAY, 10, 0), null))).isEmpty();
        assertThat(fit(perDay, null, beginners(at(TUESDAY.plusDays(1), 10, 0), null)))
                .isPresent();
    }

    @Test
    void theVenueIsWithinTheDistanceWhenBothPlacesAreKnown() {
        Instant start = at(TUESDAY, 18, 0);
        MatchRules.Request within3 = request(3, CLUJANA, List.of("anytime"));
        MatchRules.Request within5 = request(5, CLUJANA, List.of("anytime"));

        assertThat(fit(within3, null, beginners(start, CLUJANA)).orElseThrow().distanceKm())
                .isEqualByComparingTo("0.0");
        assertThat(fit(within3, null, beginners(start, TCI))).isEmpty();
        assertThat(fit(within5, null, beginners(start, TCI)).orElseThrow().distanceKm())
                .isEqualByComparingTo("4.5");
        assertThat(MatchRules.kilometres(CLUJANA[0], CLUJANA[1], TCI[0], TCI[1]))
                .isBetween(4.3, 4.7);
    }

    @Test
    void withoutALocationOnEitherSideTheGameMatchesOnTheCity() {
        Instant start = at(TUESDAY, 18, 0);
        // The player refused to share a location.
        assertThat(fit(request(3, null, List.of("anytime")), null, beginners(start, TCI))
                        .orElseThrow()
                        .distanceKm())
                .isNull();
        // A place the organiser typed, or a venue without coordinates.
        assertThat(fit(request(3, CLUJANA, List.of("anytime")), null, beginners(start, null))
                        .orElseThrow()
                        .distanceKm())
                .isNull();
    }

    @Test
    void aNamedPartOfTheDayWinsOverAnytime() {
        assertThat(MatchRules.window(List.of("anytime", "evening"), 20, WINDOWS))
                .isEqualTo("evening");
        assertThat(MatchRules.window(List.of("anytime", "evening"), 10, WINDOWS))
                .isEqualTo("anytime");
        assertThat(MatchRules.window(List.of("morning"), 20, WINDOWS)).isNull();
    }
}
