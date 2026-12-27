package app.courtal.ai;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import app.courtal.ai.AiBudget.Left;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

/** The limits on spending with OpenAI, against the database (COURTAL-303, decision D36): 50 cents, 5 dollars, 180 s. */
class AiBudgetTest extends IntegrationTest {

    private static final long CENT = 10_000;
    private static final String PHONE = "40700000001";

    @Autowired
    private NamedParameterJdbcTemplate jdbc;

    private final AiPerson andrei = AiPerson.ofPhone(PHONE);

    @BeforeEach
    @AfterEach
    void empty() {
        jdbc.getJdbcTemplate().update("DELETE FROM ai_usage");
        jdbc.getJdbcTemplate().update("DELETE FROM ai_links");
    }

    /** The budget as at this moment. 16 December 2026 is a Wednesday. */
    private AiBudget at(String instant) {
        return new AiBudget(jdbc, Clock.fixed(Instant.parse(instant), ZoneOffset.UTC), 50, 500, 180);
    }

    @Test
    void aPersonIsWarnedNearTheirMonthlyLimitAndStoppedBeforeIt() {
        AiBudget budget = at("2026-12-16T08:00:00Z");
        assertThat(budget.check(andrei)).isEqualTo(Left.ENOUGH);
        budget.spend(andrei, 40 * CENT);
        assertThat(budget.check(andrei)).isEqualTo(Left.ENOUGH);
        budget.spend(andrei, 1);
        assertThat(budget.check(andrei)).isEqualTo(Left.NEARLY_SPENT);

        // The dearest call still fits under 50 cents; past that, none is made.
        budget.spend(andrei, 50 * CENT - AiBudget.ONE_CALL - 40 * CENT - 1);
        assertThat(budget.check(andrei)).isEqualTo(Left.NEARLY_SPENT);
        budget.spend(andrei, 1);
        assertThat(budget.check(andrei)).isEqualTo(Left.SPENT);
        assertThat(budget.voiceSecondsLeft(andrei)).isZero();

        // Nobody else is stopped.
        assertThat(budget.check(AiPerson.ofPhone("40700000002"))).isEqualTo(Left.ENOUGH);
    }

    @Test
    void theAmountStartsAgainWithTheMonthInCluj() {
        at("2026-12-16T08:00:00Z").spend(andrei, 50 * CENT);
        assertThat(at("2026-12-31T21:59:00Z").check(andrei)).isEqualTo(Left.SPENT);
        // Midnight in Cluj is 22:00 UTC.
        assertThat(at("2026-12-31T22:00:00Z").check(andrei)).isEqualTo(Left.ENOUGH);
        assertThat(at("2026-12-31T21:59:00Z").nextMonth()).isEqualTo("2027-01-01");
    }

    @Test
    void anAccountAndItsWhatsAppNumberAreOnePerson() {
        AiBudget budget = at("2026-12-16T08:00:00Z");
        UUID user = UUID.randomUUID();
        budget.spend(AiPerson.ofPhone("+" + PHONE), 30 * CENT);
        budget.spend(AiPerson.ofUser(user), 20 * CENT);
        assertThat(budget.check(AiPerson.ofPhone(PHONE))).isEqualTo(Left.ENOUGH);

        budget.link(user, "+" + PHONE);
        assertThat(budget.check(AiPerson.ofUser(user))).isEqualTo(Left.SPENT);
        assertThat(budget.check(andrei)).isEqualTo(Left.SPENT);
        // What the linked person spends is counted once.
        budget.spend(AiPerson.ofUser(user), CENT);
        assertThat(jdbc.getJdbcTemplate().queryForObject("SELECT sum(cost_micros) FROM ai_usage", Long.class))
                .isEqualTo(51 * CENT);
    }

    @Test
    void unlinkingGivesNobodyASecondAmountInTheSameMonth() {
        AiBudget budget = at("2026-12-16T08:00:00Z");
        UUID user = UUID.randomUUID();
        AiPerson other = AiPerson.ofPhone("40700000002");
        budget.link(user, PHONE);
        budget.spend(AiPerson.ofUser(user), 50 * CENT);
        budget.unlink(user, PHONE);
        assertThat(budget.check(andrei)).isEqualTo(Left.SPENT);

        // Nor does another number, or another account for the first number.
        budget.link(user, "40700000002");
        assertThat(budget.check(other)).isEqualTo(Left.SPENT);
        UUID second = UUID.randomUUID();
        budget.link(second, PHONE);
        assertThat(budget.check(AiPerson.ofUser(second))).isEqualTo(Left.SPENT);
        assertThat(budget.voiceSecondsLeft(AiPerson.ofUser(second))).isZero();

        // Next month everyone starts again, and those taken apart are two people.
        AiBudget january = at("2027-01-05T08:00:00Z");
        january.spend(AiPerson.ofUser(user), 50 * CENT);
        assertThat(january.check(other)).isEqualTo(Left.SPENT);
        assertThat(january.check(andrei)).isEqualTo(Left.ENOUGH);
        january.forgetOldTotals();
        assertThat(jdbc.getJdbcTemplate().queryForObject("SELECT count(*) FROM ai_links", Integer.class))
                .isEqualTo(2);
    }

    @Test
    void everyoneTogetherIsStoppedForTheDay() {
        AiBudget budget = at("2026-12-16T08:00:00Z");
        for (int i = 0; i < 10; i++) {
            budget.spend(AiPerson.ofUser(UUID.randomUUID()), 50 * CENT);
        }
        assertThat(budget.check(andrei)).isEqualTo(Left.ALL_SPENT_TODAY);
        assertThat(at("2026-12-17T08:00:00Z").check(andrei)).isEqualTo(Left.ENOUGH);
    }

    @Test
    void voiceInTheAppHasItsOwnWeekFromMondayToSunday() {
        AiBudget wednesday = at("2026-12-16T08:00:00Z");
        assertThat(wednesday.voiceSecondsLeft(andrei)).isEqualTo(180);
        wednesday.spendVoice(andrei, 100, 5 * CENT);
        assertThat(at("2026-12-20T20:00:00Z").voiceSecondsLeft(andrei)).isEqualTo(80);
        at("2026-12-20T20:00:00Z").spendVoice(andrei, 90, 5 * CENT);
        assertThat(at("2026-12-20T20:00:00Z").voiceSecondsLeft(andrei)).isZero();
        // Typed messages go on: only the week's voice is used up.
        assertThat(at("2026-12-20T20:00:00Z").check(andrei)).isEqualTo(Left.ENOUGH);

        // Monday in Cluj, still Sunday in UTC.
        assertThat(at("2026-12-20T22:00:00Z").voiceSecondsLeft(andrei)).isEqualTo(180);
    }

    @Test
    void onlyTotalsAreKeptWithoutThePhoneNumberAndNotForLong() {
        at("2026-11-30T08:00:00Z").spend(andrei, CENT);
        at("2026-12-01T08:00:00Z").spend(andrei, CENT);
        List<String> people = jdbc.getJdbcTemplate().queryForList("SELECT person FROM ai_usage", String.class);
        assertThat(people)
                .hasSize(2)
                .allSatisfy(p -> assertThat(p).startsWith("phone:").doesNotContain(PHONE));

        at("2027-01-01T08:00:00Z").forgetOldTotals();
        assertThat(jdbc.getJdbcTemplate().queryForList("SELECT day::text FROM ai_usage", String.class))
                .containsExactly("2026-12-01");
    }
}
