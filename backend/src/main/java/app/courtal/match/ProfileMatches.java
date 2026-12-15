package app.courtal.match;

import app.courtal.api.model.OpenGamesPageDto;
import app.courtal.common.PageCursor;
import app.courtal.game.OpenGames;
import app.courtal.safety.Blocks;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Open games that match my profile, for the Home feed (decision D10), by the rules of Find a match ({@link MatchRules},
 * D7) applied to my profile instead of a request: one of my sports, my city, my level for that sport inside the game's
 * range (Beginner games only without one), a free public spot, and not a game I organise, asked to join or joined,
 * nor one organised by someone I blocked or who blocked me (decision D29, Q2). Every day and hour counts, and the
 * distance is not used. Soonest first.
 */
@Service
public class ProfileMatches {

    private static final String SQL = """
            SELECT g.id, g.starts_at
            FROM games g
            JOIN users me ON me.id = :me
            JOIN sport_profiles sp ON sp.user_id = :me AND sp.sport_id = g.sport_id
            JOIN levels l ON l.id = g.level_id
            LEFT JOIN player_levels pl ON pl.user_id = :me AND pl.sport_id = g.sport_id
            WHERE g.status = 'scheduled' AND g.visibility = 'open' AND g.starts_at > :now
              AND g.city_id = me.city_id
              AND g.organiser_id <> :me
              AND NOT EXISTS (SELECT 1 FROM memberships mine
                              WHERE mine.game_id = g.id AND mine.user_id = :me
                                AND mine.status IN ('requested', 'accepted'))
              -- MatchRules.levelFits
              AND CASE WHEN pl.level IS NULL THEN g.level_id = :beginner
                       ELSE l.level_from IS NOT NULL AND pl.level BETWEEN l.level_from AND l.level_to END
            """;

    private final NamedParameterJdbcTemplate jdbc;
    private final OpenGames openGames;
    private final Clock clock;

    ProfileMatches(NamedParameterJdbcTemplate jdbc, OpenGames openGames, Clock clock) {
        this.jdbc = jdbc;
        this.openGames = openGames;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public OpenGamesPageDto list(UUID me, String cursor, int limit) {
        PageCursor after = PageCursor.decode(cursor);
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("me", me)
                .addValue("now", Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MICROS)))
                .addValue("beginner", MatchRules.BEGINNER)
                .addValue("limit", limit + 1);
        StringBuilder sql = new StringBuilder(SQL)
                .append(" AND NOT ")
                .append(Blocks.eitherWay("g.organiser_id", ":me"))
                .append(" AND ")
                .append(OpenGames.FREE_PUBLIC_SPOT);
        if (after != null) {
            sql.append(" AND (g.starts_at, g.id) > (:afterAt, :afterId)");
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        sql.append(" ORDER BY g.starts_at, g.id LIMIT :limit");
        record Hit(UUID id, Instant startsAt) {}
        List<Hit> hits = jdbc.query(
                sql.toString(),
                p,
                (rs, i) -> new Hit(
                        rs.getObject("id", UUID.class),
                        rs.getTimestamp("starts_at").toInstant()));
        boolean more = hits.size() > limit;
        List<Hit> page = more ? hits.subList(0, limit) : hits;
        String next =
                more ? new PageCursor(page.getLast().startsAt(), page.getLast().id()).encode() : null;
        return new OpenGamesPageDto(openGames.cardsOf(page.stream().map(Hit::id).toList(), me), next);
    }
}
