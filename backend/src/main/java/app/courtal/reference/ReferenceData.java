package app.courtal.reference;

import java.util.List;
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

    /** Every sport id, in the reference data's order. */
    public List<String> sportIds() {
        return jdbc.queryForList("SELECT id FROM sports ORDER BY sort_order", String.class);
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

    /** One row of a format's roster: a position and how many spots it has. */
    public record FormatPosition(String positionId, int spots, boolean generic) {}

    public boolean formatExists(String sportId, String formatId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM formats WHERE sport_id = ? AND id = ?)",
                Boolean.class,
                sportId,
                formatId));
    }

    /** The format's positions in roster order, for example gk 2, def 4, mid 2, fwd 4 for Football 6v6. */
    public List<FormatPosition> formatPositions(String sportId, String formatId) {
        return jdbc.query(
                "SELECT fp.position_id, fp.spots, p.generic FROM format_positions fp"
                        + " JOIN positions p ON p.id = fp.position_id"
                        + " WHERE fp.sport_id = ? AND fp.format_id = ? ORDER BY fp.sort_order",
                (rs, i) -> new FormatPosition(rs.getString(1), rs.getInt(2), rs.getBoolean(3)),
                sportId,
                formatId);
    }

    /** "Football 6v6" or "Fotbal 6v6". */
    public String formatTitle(String sportId, String formatId, boolean romanian) {
        return jdbc.queryForObject(
                "SELECT " + (romanian ? "title_ro" : "title_en") + " FROM formats WHERE sport_id = ? AND id = ?",
                String.class,
                sportId,
                formatId);
    }

    public boolean venueHostsSport(String venueId, String sportId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM venue_sports WHERE venue_id = ? AND sport_id = ?)",
                Boolean.class,
                venueId,
                sportId));
    }

    public String venueName(String venueId) {
        return jdbc.queryForObject("SELECT name FROM venues WHERE id = ?", String.class, venueId);
    }

    /** "Cluj-Napoca"; "București" or "Bucharest". */
    public String cityName(String cityId, boolean romanian) {
        return jdbc.queryForObject(
                "SELECT " + (romanian ? "name_ro" : "name_en") + " FROM cities WHERE id = ?", String.class, cityId);
    }

    private boolean exists(String sql, String id) {
        return id != null && Boolean.TRUE.equals(jdbc.queryForObject(sql, Boolean.class, id));
    }
}
