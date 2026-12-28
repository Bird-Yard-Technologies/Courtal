package app.courtal.game;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/** Levels and games played per sport, for the game sheet and player profiles. */
@Component
public class PlayerStats {

    /** A game counts once it is over: finished, or past its end time and not cancelled. */
    static final String PLAYED = """
            m.status = 'accepted' AND g.status <> 'cancelled'
            AND (g.status = 'finished' OR g.starts_at + g.length_minutes * interval '1 minute' <= :now)
            """;

    /** The organiser marked them as not having come: the game is not one they played (COURTAL-423). */
    static final String CAME = " NOT EXISTS (SELECT 1 FROM attendance_records absent"
            + " WHERE absent.membership_id = m.id AND absent.attendance = 'no_show')";

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;

    PlayerStats(NamedParameterJdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** The level each person set for the sport; people who have not set one are missing (decision D3). */
    public Map<UUID, String> levels(Collection<UUID> userIds, String sportId) {
        Map<UUID, String> levels = new HashMap<>();
        if (!userIds.isEmpty()) {
            jdbc.query(
                    "SELECT user_id, level_id FROM sport_profiles"
                            + " WHERE user_id IN (:ids) AND sport_id = :sport AND level_id IS NOT NULL",
                    Map.of("ids", userIds, "sport", sportId),
                    rs -> {
                        levels.put(rs.getObject("user_id", UUID.class), rs.getString("level_id"));
                    });
        }
        return levels;
    }

    /**
     * Each person's 0 to 7 level for the sport, from the level survey (D24). People who have not taken it are missing:
     * they show as unleveled (D7).
     */
    public Map<UUID, BigDecimal> surveyLevels(Collection<UUID> userIds, String sportId) {
        Map<UUID, BigDecimal> levels = new HashMap<>();
        if (!userIds.isEmpty()) {
            jdbc.query(
                    "SELECT user_id, level FROM player_levels WHERE user_id IN (:ids) AND sport_id = :sport",
                    Map.of("ids", userIds, "sport", sportId),
                    rs -> {
                        levels.put(rs.getObject("user_id", UUID.class), rs.getBigDecimal("level"));
                    });
        }
        return levels;
    }

    /** The position each person prefers in this sport ({@code MySport.preferredPositionId}); none are missing. */
    public Map<UUID, String> preferredPositions(Collection<UUID> userIds, String sportId) {
        Map<UUID, String> positions = new HashMap<>();
        if (!userIds.isEmpty()) {
            jdbc.query(
                    "SELECT user_id, preferred_position_id FROM sport_profiles"
                            + " WHERE user_id IN (:ids) AND sport_id = :sport AND preferred_position_id IS NOT NULL",
                    Map.of("ids", userIds, "sport", sportId),
                    rs -> {
                        positions.put(rs.getObject("user_id", UUID.class), rs.getString("preferred_position_id"));
                    });
        }
        return positions;
    }

    /** Games of the sport each person played; people with none are missing. */
    public Map<UUID, Integer> gamesPlayed(Collection<UUID> userIds, String sportId) {
        Map<UUID, Integer> played = new HashMap<>();
        if (!userIds.isEmpty()) {
            jdbc.query(
                    "SELECT m.user_id, count(*) AS n FROM memberships m JOIN games g ON g.id = m.game_id"
                            + " WHERE m.user_id IN (:ids) AND g.sport_id = :sport AND " + PLAYED
                            + " AND" + CAME
                            + " GROUP BY m.user_id",
                    Map.of("ids", userIds, "sport", sportId, "now", Timestamp.from(clock.instant())),
                    rs -> {
                        played.put(rs.getObject("user_id", UUID.class), rs.getInt("n"));
                    });
        }
        return played;
    }
}
