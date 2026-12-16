package app.courtal.group;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Whether leaving a game of a group is late (P12-S4): at or after the group's {@code lateAfter} time before the game.
 * A player with a spot who leaves late gets {@code late_cancel} as attendance (COURTAL-155).
 */
@Component
public class LateCancels {

    private final NamedParameterJdbcTemplate jdbc;

    LateCancels(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Whether leaving at {@code at} a game of {@code groupId} that starts at {@code startsAt} is late. A game with no
     * group or no start yet is never late.
     */
    public boolean isLate(UUID groupId, Instant startsAt, Instant at) {
        if (groupId == null || startsAt == null) {
            return false;
        }
        List<SignUpRules.Time> found = jdbc.query(
                "SELECT late_days_before, late_time FROM groups WHERE id = :id",
                Map.of("id", groupId),
                (rs, i) -> new SignUpRules.Time(
                        rs.getInt("late_days_before"), rs.getTime("late_time").toLocalTime()));
        return !found.isEmpty() && !at.isBefore(SignUpRules.lateFrom(found.getFirst(), startsAt));
    }
}
