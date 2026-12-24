package app.courtal.activity;

import app.courtal.common.mail.Email;
import app.courtal.common.mail.EmailSender;
import app.courtal.game.GameService;
import app.courtal.safety.Team;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every morning (COURTAL-256): saves the totals of each finished day, deletes the per-user days older than
 * {@link #KEEP_DAYS} and emails the team ({@code TEAM_EMAILS}) yesterday's numbers. Counts only: no names, emails or
 * ids. Safe to run twice and on several backends: a day's totals are saved once and its email is claimed once.
 */
@Component
class DailyActivity {

    /** How long the days each user was active are kept. */
    static final int KEEP_DAYS = 30;

    private static final Logger log = LoggerFactory.getLogger(DailyActivity.class);
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEEE d MMMM yyyy", Locale.ENGLISH);
    private static final DateTimeFormatter SHORT_DAY = DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH);

    private final NamedParameterJdbcTemplate jdbc;
    private final ActivityRecorder recorder;
    private final EmailSender mail;
    private final Team team;
    private final Clock clock;

    DailyActivity(
            NamedParameterJdbcTemplate jdbc, ActivityRecorder recorder, EmailSender mail, Team team, Clock clock) {
        this.jdbc = jdbc;
        this.recorder = recorder;
        this.mail = mail;
        this.team = team;
        this.clock = clock;
    }

    @Scheduled(cron = "${courtal.activity.report-cron:0 0 8 * * *}", zone = "Europe/Bucharest")
    public void run() {
        try {
            report(LocalDate.now(clock.withZone(GameService.CLUJ)));
        } catch (RuntimeException ex) {
            log.error("Could not count or email the daily activity", ex);
        }
    }

    /** The morning job for {@code today}, a Europe/Bucharest day. */
    void report(LocalDate today) {
        LocalDate yesterday = today.minusDays(1);
        saveTotals(yesterday);
        Numbers numbers = claimEmail(yesterday);
        jdbc.update("DELETE FROM user_activity_days WHERE day < :oldest", Map.of("oldest", today.minusDays(KEEP_DAYS)));
        recorder.forgetBefore(today);
        if (numbers != null) {
            send(numbers);
        }
    }

    /**
     * Saves the totals of every finished day of the last {@link #KEEP_DAYS} that has none yet, from the first day
     * anyone was recorded on, so a morning the backend was down is caught up the next one. Saved totals never change.
     * The team's dashboard also saves them as soon as a day is over (COURTAL-257), so its chart has no gap before
     * the morning job.
     */
    void saveTotals(LocalDate yesterday) {
        jdbc.update("""
                INSERT INTO daily_activity (day, active_users, new_users)
                SELECT d.day,
                       (SELECT count(*) FROM user_activity_days a WHERE a.day = d.day),
                       (SELECT count(*) FROM users u
                        WHERE u.created_at >= d.day::timestamp AT TIME ZONE 'Europe/Bucharest'
                          AND u.created_at < (d.day + 1)::timestamp AT TIME ZONE 'Europe/Bucharest')
                FROM (SELECT CAST(:yesterday AS date) - n AS day FROM generate_series(0, :days - 1) n) d
                WHERE d.day >= (SELECT min(day) FROM user_activity_days)
                ON CONFLICT (day) DO NOTHING
                """, Map.of("yesterday", yesterday, "days", KEEP_DAYS));
    }

    /** Yesterday's numbers if its email is not sent yet, marking it sent; {@code null} otherwise. */
    private Numbers claimEmail(LocalDate yesterday) {
        List<int[]> claimed =
                jdbc.query("""
                UPDATE daily_activity SET emailed_at = now()
                WHERE day = :day AND emailed_at IS NULL
                RETURNING active_users, new_users
                """, Map.of("day", yesterday), (rs, i) -> new int[] {rs.getInt(1), rs.getInt(2)});
        if (claimed.isEmpty()) {
            return null;
        }
        List<int[]> weekBefore = jdbc.query(
                "SELECT active_users, new_users FROM daily_activity WHERE day = :day",
                Map.of("day", yesterday.minusDays(7)),
                (rs, i) -> new int[] {rs.getInt(1), rs.getInt(2)});
        return new Numbers(
                yesterday,
                claimed.getFirst()[0],
                claimed.getFirst()[1],
                weekBefore.isEmpty() ? null : weekBefore.getFirst()[0],
                weekBefore.isEmpty() ? null : weekBefore.getFirst()[1],
                activeBetween(yesterday.minusDays(6), yesterday),
                activeBetween(yesterday.minusDays(KEEP_DAYS - 1), yesterday));
    }

    private int activeBetween(LocalDate first, LocalDate last) {
        Integer n = jdbc.queryForObject(
                "SELECT count(DISTINCT user_id) FROM user_activity_days WHERE day BETWEEN :first AND :last",
                Map.of("first", first, "last", last),
                Integer.class);
        return n == null ? 0 : n;
    }

    private void send(Numbers numbers) {
        for (String to : team.emails()) {
            try {
                mail.send(email(numbers, to));
            } catch (RuntimeException ex) {
                log.error("Could not email the daily activity to the team", ex);
            }
        }
    }

    /** One day's numbers, with the same weekday a week before when it was counted. */
    record Numbers(
            LocalDate day,
            int active,
            int newUsers,
            Integer activeWeekBefore,
            Integer newUsersWeekBefore,
            int activeLast7Days,
            int activeLast30Days) {}

    /** The team's email for one day. In English, like the team's other emails. */
    static Email email(Numbers n, String to) {
        String subject = "Courtal on " + n.day().format(SHORT_DAY) + ": " + n.active() + " active "
                + (n.active() == 1 ? "user" : "users");
        List<String> lines = new ArrayList<>();
        lines.add("Signed-in users on " + n.day().format(DAY) + ".");
        lines.add("");
        lines.add("Active: " + n.active() + weekBefore(n.activeWeekBefore()));
        lines.add("New sign-ups: " + n.newUsers() + weekBefore(n.newUsersWeekBefore()));
        lines.add("Active in the last 7 days: " + n.activeLast7Days());
        lines.add("Active in the last 30 days: " + n.activeLast30Days());
        lines.add("");
        lines.add("Someone is active on a day when they use Courtal while signed in. Counts only, from Courtal's own "
                + "data: no cookies, tracking or outside services.");
        return new Email(to, subject, String.join("\n", lines));
    }

    private static String weekBefore(Integer n) {
        return n == null ? "" : " (" + n + " a week before)";
    }
}
