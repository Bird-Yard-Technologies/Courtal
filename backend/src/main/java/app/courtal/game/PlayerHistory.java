package app.courtal.game;

import app.courtal.api.model.HistoryGameDto;
import app.courtal.api.model.HistoryPageDto;
import app.courtal.api.model.LevelIdDto;
import app.courtal.api.model.MyStatsDto;
import app.courtal.api.model.SportStatsDto;
import app.courtal.api.model.VenueDto;
import app.courtal.common.PageCursor;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The Profile tab's numbers and History, computed from finished games: games whose end time has passed and that were
 * not cancelled ({@link PlayerStats#PLAYED}), so they are right even before {@link GameFinisher} has run. A game I was
 * marked as missing stays in History, but the numbers leave it out.
 */
@Service
public class PlayerHistory {

    /** The games I played, as a player or the organiser. Aliases: {@code g} game, {@code m} my membership. */
    private static final String MINE =
            "FROM memberships m JOIN games g ON g.id = m.game_id WHERE m.user_id = :me AND " + PlayerStats.PLAYED
                    + " AND" + PlayerStats.CAME;

    /**
     * People with an account I met for the first time in game {@code g}: in it with me, and in no finished game with
     * me before it (by start time, then id).
     */
    static final String NEW_TO_ME = """
            (SELECT count(DISTINCT p.user_id) FROM memberships p
             WHERE p.game_id = g.id AND p.status = 'accepted' AND p.user_id IS NOT NULL AND p.user_id <> :me
               AND NOT EXISTS (
                 SELECT 1 FROM memberships a
                 JOIN memberships b ON b.game_id = a.game_id AND b.user_id = p.user_id AND b.status = 'accepted'
                 JOIN games e ON e.id = a.game_id
                 WHERE a.user_id = :me AND a.status = 'accepted' AND e.status <> 'cancelled'
                   AND e.starts_at + e.length_minutes * interval '1 minute' <= :now
                   AND (e.starts_at, e.id) < (g.starts_at, g.id)))
            """;

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;

    PlayerHistory(NamedParameterJdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public MyStatsDto stats(UUID me) {
        MapSqlParameterSource p = params(me);
        record Totals(int played, int organised) {}
        Totals totals = jdbc.queryForObject(
                "SELECT count(DISTINCT g.id) AS played,"
                        + " count(DISTINCT g.id) FILTER (WHERE g.organiser_id = :me) AS organised " + MINE,
                p,
                (rs, i) -> new Totals(rs.getInt("played"), rs.getInt("organised")));
        Integer met = jdbc.queryForObject(
                "SELECT count(DISTINCT o.user_id) FROM memberships m JOIN games g ON g.id = m.game_id"
                        + " JOIN memberships o ON o.game_id = g.id AND o.status = 'accepted'"
                        + " AND o.user_id IS NOT NULL AND o.user_id <> :me"
                        + " WHERE m.user_id = :me AND " + PlayerStats.PLAYED + " AND" + PlayerStats.CAME,
                p,
                Integer.class);
        List<SportStatsDto> sports = jdbc.query(
                """
                SELECT s.id, sp.level_id, coalesce(played.n, 0) AS n
                FROM sports s
                LEFT JOIN sport_profiles sp ON sp.sport_id = s.id AND sp.user_id = :me
                LEFT JOIN (SELECT g.sport_id, count(DISTINCT g.id) AS n
                """ + MINE + """
                           GROUP BY g.sport_id) played ON played.sport_id = s.id
                WHERE sp.level_id IS NOT NULL OR played.n > 0
                ORDER BY s.sort_order, s.id
                """,
                p,
                (rs, i) -> new SportStatsDto(
                        rs.getString("id"),
                        rs.getString("level_id") == null ? null : LevelIdDto.fromValue(rs.getString("level_id")),
                        rs.getInt("n")));
        return new MyStatsDto(totals.played(), totals.organised(), met == null ? 0 : met, sports);
    }

    @Transactional(readOnly = true)
    public HistoryPageDto history(UUID me, String cursor, int limit) {
        PageCursor after = PageCursor.decode(cursor);
        Language lang = language(me);
        MapSqlParameterSource p = params(me).addValue("limit", limit + 1);
        String sql = "SELECT DISTINCT g.id, g.sport_id, g.starts_at, g.organiser_id, g.venue_id,"
                + " coalesce(v.name, g.custom_venue_name, '') AS venue_name, f.title_en, f.title_ro, f.total_players,"
                + " (SELECT count(*) FROM memberships c WHERE c.game_id = g.id AND c.status = 'accepted') AS players, "
                + NEW_TO_ME + " AS new_to_me"
                + " FROM memberships m JOIN games g ON g.id = m.game_id"
                + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                + " LEFT JOIN venues v ON v.id = g.venue_id"
                + " WHERE m.user_id = :me AND " + PlayerStats.PLAYED;
        if (after != null) {
            sql += " AND (g.starts_at, g.id) < (:afterAt, :afterId)";
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        sql += " ORDER BY g.starts_at DESC, g.id DESC LIMIT :limit";
        List<HistoryGameDto> rows = jdbc.query(
                sql,
                p,
                (rs, i) -> new HistoryGameDto(
                        rs.getObject("id", UUID.class),
                        lang == Language.ro ? rs.getString("title_ro") : rs.getString("title_en"),
                        rs.getString("sport_id"),
                        rs.getTimestamp("starts_at").toInstant().atOffset(ZoneOffset.UTC),
                        new VenueDto(rs.getString("venue_name")).id(rs.getString("venue_id")),
                        rs.getInt("players"),
                        rs.getInt("total_players"),
                        rs.getInt("new_to_me"),
                        me.equals(rs.getObject("organiser_id", UUID.class))));
        boolean more = rows.size() > limit;
        List<HistoryGameDto> page = more ? rows.subList(0, limit) : rows;
        String next = more
                ? new PageCursor(
                                page.getLast().getStartsAt().toInstant(),
                                page.getLast().getGameId())
                        .encode()
                : null;
        return new HistoryPageDto(page, next);
    }

    private MapSqlParameterSource params(UUID me) {
        return new MapSqlParameterSource().addValue("me", me).addValue("now", Timestamp.from(clock.instant()));
    }

    /** The screen's language, or else the account's. */
    private Language language(UUID me) {
        return RequestLanguage.or(() -> {
            List<String> found =
                    jdbc.queryForList("SELECT language FROM users WHERE id = :id", Map.of("id", me), String.class);
            return found.isEmpty() ? Language.en : Language.valueOf(found.getFirst());
        });
    }
}
