package app.courtal.game;

import app.courtal.common.text.Initials;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Invite people you played with": people with an account who were in the same past games as the user, most recent
 * first, then the ones played with most often. First name only; guests added by name are left out.
 */
@Service
public class PlayedWith {

    static final int LIMIT = 12;

    public record Person(UUID userId, String firstName) {
        public String initial() {
            return Initials.of(firstName);
        }
    }

    private final JdbcTemplate jdbc;
    private final Clock clock;

    PlayedWith(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<Person> of(UUID userId) {
        return jdbc.query(
                """
                SELECT u.id, u.first_name, max(g.starts_at) AS last_played, count(*) AS together
                FROM memberships me
                JOIN games g ON g.id = me.game_id
                JOIN memberships other ON other.game_id = g.id
                    AND other.status = 'accepted'
                    AND other.user_id IS NOT NULL
                    AND other.user_id <> me.user_id
                JOIN users u ON u.id = other.user_id
                WHERE me.user_id = ?
                  AND me.status = 'accepted'
                  AND g.status <> 'cancelled'
                  AND g.starts_at < ?
                GROUP BY u.id, u.first_name
                ORDER BY last_played DESC, together DESC, u.first_name
                LIMIT ?
                """,
                (rs, i) -> new Person(rs.getObject("id", UUID.class), rs.getString("first_name")),
                userId,
                Timestamp.from(clock.instant()),
                LIMIT);
    }

    /**
     * Whether the two played in the same past game, by the same rule as {@link #of}, but without its limit of
     * {@value #LIMIT}: someone the list no longer shows still counts.
     */
    @Transactional(readOnly = true)
    public boolean together(UUID userId, UUID otherId) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM memberships me
                    JOIN games g ON g.id = me.game_id
                    JOIN memberships other ON other.game_id = g.id
                        AND other.status = 'accepted'
                        AND other.user_id = ?
                    WHERE me.user_id = ?
                      AND me.status = 'accepted'
                      AND me.user_id <> other.user_id
                      AND g.status <> 'cancelled'
                      AND g.starts_at < ?)
                """, Boolean.class, otherId, userId, Timestamp.from(clock.instant())));
    }
}
