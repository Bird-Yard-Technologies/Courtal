package app.courtal.activity;

import app.courtal.api.model.ActivityDayDto;
import app.courtal.api.model.TeamActivityDto;
import app.courtal.game.GameService;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/** The numbers on the team's dashboard (COURTAL-257): counts only, never who. */
@Component
public class ActivityNumbers {

    private final NamedParameterJdbcTemplate jdbc;
    private final ActivityRecorder recorder;
    private final DailyActivity daily;
    private final Clock clock;

    ActivityNumbers(NamedParameterJdbcTemplate jdbc, ActivityRecorder recorder, DailyActivity daily, Clock clock) {
        this.jdbc = jdbc;
        this.recorder = recorder;
        this.daily = daily;
        this.clock = clock;
    }

    public TeamActivityDto now() {
        LocalDate today = LocalDate.now(clock.withZone(GameService.CLUJ));
        // Yesterday is over: save its totals now rather than at the morning job, so the chart has no gap.
        daily.saveTotals(today.minusDays(1));
        ActivityDayDto todaySoFar = new ActivityDayDto(
                today, activeBetween(today, today), jdbc.queryForObject("""
                        SELECT count(*) FROM users
                        WHERE created_at >= CAST(:day AS date)::timestamp AT TIME ZONE 'Europe/Bucharest'
                          AND created_at < (CAST(:day AS date) + 1)::timestamp AT TIME ZONE 'Europe/Bucharest'
                        """, Map.of("day", today), Integer.class));
        List<ActivityDayDto> days = jdbc.query(
                """
                SELECT day, active_users, new_users FROM daily_activity
                WHERE day BETWEEN :first AND :last ORDER BY day
                """,
                Map.of("first", today.minusDays(DailyActivity.KEEP_DAYS), "last", today.minusDays(1)),
                (rs, i) -> new ActivityDayDto(
                        rs.getObject("day", LocalDate.class), rs.getInt("active_users"), rs.getInt("new_users")));
        return new TeamActivityDto(
                recorder.activeNow(),
                todaySoFar,
                activeBetween(today.minusDays(6), today),
                activeBetween(today.minusDays(DailyActivity.KEEP_DAYS - 1), today),
                days);
    }

    private int activeBetween(LocalDate first, LocalDate last) {
        Integer n = jdbc.queryForObject(
                "SELECT count(DISTINCT user_id) FROM user_activity_days WHERE day BETWEEN :first AND :last",
                Map.of("first", first, "last", last),
                Integer.class);
        return n == null ? 0 : n;
    }
}
