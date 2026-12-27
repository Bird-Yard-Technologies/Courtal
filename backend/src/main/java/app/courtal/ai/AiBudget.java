package app.courtal.ai;

import java.sql.Date;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * The limits on what may be spent on OpenAI (COURTAL-303, decision D36), kept by the server from the costs OpenAI's
 * answers report. Whoever calls OpenAI for a person asks {@link #check} before every call and says what it cost after.
 *
 * <ul>
 *   <li><b>Each person,</b> per calendar month: WhatsApp and the app together.
 *   <li><b>Everyone together,</b> per day, so that many accounts cannot run up a bill.
 *   <li><b>Voice in the app,</b> per person and week, Monday to Sunday.
 * </ul>
 *
 * Days, weeks and months are Europe/Bucharest's.
 */
@Component
public class AiBudget {

    /** What a person may still do. */
    public enum Left {
        ENOUGH,
        /** Over four fifths of the month's amount is spent. */
        NEARLY_SPENT,
        /** This month's amount is spent. */
        SPENT,
        /** Today's amount for all of Courtal is spent. */
        ALL_SPENT_TODAY;

        /** Whether OpenAI may be called for this person now. */
        public boolean allowed() {
            return this == ENOUGH || this == NEARLY_SPENT;
        }
    }

    /**
     * Kept free under each person's limit, in millionths of a dollar: the most one more call costs, a voice note of
     * {@code OpenAIVoiceNotes.MAX_BYTES}. What a call costs is only known after it, and the limit still holds then.
     */
    static final long ONE_CALL = 20_000;

    private static final Logger log = LoggerFactory.getLogger(AiBudget.class);
    private static final ZoneId ZONE = ZoneId.of("Europe/Bucharest");

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;
    private final long monthly;
    private final long daily;
    private final int weeklyVoice;
    private volatile LocalDate warned;

    public AiBudget(
            NamedParameterJdbcTemplate jdbc,
            Clock clock,
            @Value("${courtal.ai.monthly-cents-per-person:50}") int monthlyCents,
            @Value("${courtal.ai.daily-cents-for-all:500}") int dailyCents,
            @Value("${courtal.ai.weekly-voice-seconds-per-person:180}") int weeklyVoiceSeconds) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.monthly = monthlyCents * 10_000L;
        this.daily = dailyCents * 10_000L;
        this.weeklyVoice = weeklyVoiceSeconds;
    }

    /** What the person may still do now. */
    public Left check(AiPerson person) {
        LocalDate today = today();
        Map<String, Object> spent = jdbc.queryForMap(
                """
                SELECT coalesce(sum(cost_micros) FILTER (WHERE person IN (:keys) AND day >= :month), 0) AS person,
                       coalesce(sum(cost_micros) FILTER (WHERE day = :today), 0) AS everyone
                FROM ai_usage
                WHERE day = :today OR (person IN (:keys) AND day >= :month)
                """,
                of(person)
                        .addValue("today", Date.valueOf(today))
                        .addValue("month", Date.valueOf(today.withDayOfMonth(1))));
        long mine = ((Number) spent.get("person")).longValue();
        if (mine + ONE_CALL > monthly) {
            return Left.SPENT;
        }
        if (((Number) spent.get("everyone")).longValue() + ONE_CALL > daily) {
            if (!today.equals(warned)) {
                warned = today;
                log.warn("Today's limit on OpenAI for all of Courtal is reached: the assistant is off until tomorrow");
            }
            return Left.ALL_SPENT_TODAY;
        }
        return mine * 5 > monthly * 4 ? Left.NEARLY_SPENT : Left.ENOUGH;
    }

    /** Adds what a call cost, in millionths of a dollar. */
    public void spend(AiPerson person, long costMicros) {
        add(person, costMicros, 0);
    }

    /** Adds a stretch of talking to the assistant in the app: its seconds, and its cost in millionths of a dollar. */
    public void spendVoice(AiPerson person, int seconds, long costMicros) {
        add(person, costMicros, seconds);
    }

    /** The seconds the person may still talk to the assistant in the app this week; 0 when nothing may be spent. */
    public int voiceSecondsLeft(AiPerson person) {
        if (!check(person).allowed()) {
            return 0;
        }
        LocalDate monday = today().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        Integer used = jdbc.queryForObject(
                "SELECT coalesce(sum(voice_seconds), 0) FROM ai_usage WHERE person IN (:keys) AND day >= :monday",
                of(person).addValue("monday", Date.valueOf(monday)),
                Integer.class);
        return Math.max(0, weeklyVoice - (used == null ? 0 : used));
    }

    /** The first day of the next month, when a person's amount starts again. */
    public LocalDate nextMonth() {
        return today().withDayOfMonth(1).plusMonths(1);
    }

    private void add(AiPerson person, long costMicros, int seconds) {
        if (costMicros <= 0 && seconds <= 0) {
            return;
        }
        jdbc.update(
                """
                INSERT INTO ai_usage (person, day, cost_micros, voice_seconds) VALUES (:person, :day, :cost, :seconds)
                ON CONFLICT (person, day) DO UPDATE SET
                  cost_micros = ai_usage.cost_micros + EXCLUDED.cost_micros,
                  voice_seconds = ai_usage.voice_seconds + EXCLUDED.voice_seconds
                """,
                new MapSqlParameterSource("person", person.keys().getFirst())
                        .addValue("day", Date.valueOf(today()))
                        .addValue("cost", Math.max(0, costMicros))
                        .addValue("seconds", Math.max(0, seconds)));
    }

    /** Deletes the totals once the month after theirs is over. */
    @Scheduled(cron = "${courtal.ai.forget-cron:0 20 4 * * *}", zone = "Europe/Bucharest")
    public void forgetOldTotals() {
        jdbc.update(
                "DELETE FROM ai_usage WHERE day < :before",
                Map.of("before", Date.valueOf(today().withDayOfMonth(1).minusMonths(1))));
    }

    private static MapSqlParameterSource of(AiPerson person) {
        return new MapSqlParameterSource("keys", person.keys());
    }

    private LocalDate today() {
        return LocalDate.now(clock.withZone(ZONE));
    }
}
