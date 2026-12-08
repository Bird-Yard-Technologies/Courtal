package app.courtal.reference;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Checks ids against the reference data loaded from the build kit. */
@Component
public class ReferenceData {

    private final JdbcTemplate jdbc;

    ReferenceData(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean cityExists(String id) {
        return exists("SELECT EXISTS (SELECT 1 FROM cities WHERE id = ?)", id);
    }

    public boolean sportExists(String id) {
        return exists("SELECT EXISTS (SELECT 1 FROM sports WHERE id = ?)", id);
    }

    public boolean levelExists(String id) {
        return exists("SELECT EXISTS (SELECT 1 FROM levels WHERE id = ?)", id);
    }

    /** True if some format of the sport has this position, for example {@code def} in football. */
    public boolean positionBelongsToSport(String positionId, String sportId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM format_positions WHERE sport_id = ? AND position_id = ?)",
                Boolean.class,
                sportId,
                positionId));
    }

    private boolean exists(String sql, String id) {
        return id != null && Boolean.TRUE.equals(jdbc.queryForObject(sql, Boolean.class, id));
    }
}
