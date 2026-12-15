package app.courtal.game;

import app.courtal.api.model.GameStatusDto;
import app.courtal.api.model.MyGameDto;
import app.courtal.api.model.MyGameStatusDto;
import app.courtal.api.model.MyGamesPageDto;
import app.courtal.api.model.VenueDto;
import app.courtal.common.PageCursor;
import app.courtal.common.error.ProblemHandler;
import app.courtal.user.Language;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * My games: the games I joined (waiting or in) or organised. Upcoming games are the ones not over yet, soonest first;
 * past ones are most recent first. Cancelled games leave every list. "Find one later" games sort by their first
 * candidate day and stay upcoming until their last one has passed.
 */
@Service
public class MyGames {

    /** When the game happens, for sorting: the start, or the first candidate day in Cluj. */
    private static final String WHEN =
            "coalesce(g.starts_at, (g.candidate_days[1])::timestamp AT TIME ZONE 'Europe/Bucharest')";

    private static final String NOT_OVER = """
            g.status = 'scheduled' AND CASE WHEN g.starts_at IS NOT NULL
                THEN g.starts_at + g.length_minutes * interval '1 minute' > :now
                ELSE g.candidate_days[array_length(g.candidate_days, 1)] >= :today END
            """;

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;

    MyGames(NamedParameterJdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public MyGamesPageDto list(UUID me, String role, String when, String cursor, int limit) {
        boolean organised;
        switch (role == null ? "" : role) {
            case "joined" -> organised = false;
            case "organised" -> organised = true;
            default -> throw ProblemHandler.fieldProblem("role", "Choose joined or organised.");
        }
        boolean past;
        switch (when == null || when.isBlank() ? "upcoming" : when) {
            case "upcoming" -> past = false;
            case "past" -> past = true;
            default -> throw ProblemHandler.fieldProblem("when", "Choose upcoming or past.");
        }
        PageCursor after = PageCursor.decode(cursor);
        boolean ro = language(me) == Language.ro;

        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("me", me)
                .addValue("now", Timestamp.from(clock.instant()))
                .addValue("today", Date.valueOf(LocalDate.now(clock.withZone(GameService.CLUJ))))
                .addValue("limit", limit + 1);
        String mine = organised
                ? "'organiser'"
                : "(SELECT CASE WHEN m.status = 'accepted' AND NOT m.confirmed THEN 'to_confirm' ELSE m.status END"
                        + " FROM memberships m WHERE m.game_id = g.id AND m.user_id = :me"
                        + " AND m.role = 'player' AND m.status IN ('requested', 'accepted'))";
        StringBuilder sql =
                new StringBuilder("SELECT * FROM (SELECT g.id, g.sport_id, g.status, g.starts_at, g.venue_id,"
                        + " coalesce(v.name, g.custom_venue_name) AS venue_name, f." + (ro ? "title_ro" : "title_en")
                        + " AS title, u.first_name AS organiser_first_name, " + mine + " AS my_status, " + WHEN
                        + " AS sort_at,"
                        + " (SELECT count(*) FROM memberships m WHERE m.game_id = g.id AND m.status = 'accepted') AS filled,"
                        + " (SELECT count(*) FROM memberships m WHERE m.game_id = g.id AND m.status = 'requested') AS waiting,"
                        + " (SELECT sum(fp.spots) FROM format_positions fp"
                        + "  WHERE fp.sport_id = g.sport_id AND fp.format_id = g.format_id) AS total"
                        + " FROM games g"
                        + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                        + " LEFT JOIN venues v ON v.id = g.venue_id"
                        + " LEFT JOIN users u ON u.id = g.organiser_id"
                        + " WHERE g.status <> 'cancelled'");
        sql.append(
                organised
                        ? " AND g.organiser_id = :me"
                        : " AND EXISTS (SELECT 1 FROM memberships m WHERE m.game_id = g.id AND m.user_id = :me"
                                + " AND m.role = 'player' AND m.status IN ('requested', 'accepted'))");
        sql.append(past ? " AND NOT (" : " AND (").append(NOT_OVER).append(")) t");
        if (after != null) {
            sql.append(
                    past
                            ? " WHERE (t.sort_at, t.id) < (:afterAt, :afterId)"
                            : " WHERE (t.sort_at, t.id) > (:afterAt, :afterId)");
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        sql.append(past ? " ORDER BY t.sort_at DESC, t.id DESC" : " ORDER BY t.sort_at, t.id")
                .append(" LIMIT :limit");

        record Row(MyGameDto game, PageCursor key) {}
        List<Row> rows = jdbc.query(sql.toString(), p, (rs, i) -> {
            VenueDto venue = new VenueDto(rs.getString("venue_name"));
            if (rs.getString("venue_id") != null) {
                venue.id(rs.getString("venue_id"));
            }
            Timestamp starts = rs.getTimestamp("starts_at");
            String organiser = rs.getString("organiser_first_name");
            MyGameDto game = new MyGameDto(
                    rs.getObject("id", UUID.class),
                    rs.getString("title"),
                    rs.getString("sport_id"),
                    venue,
                    starts == null ? null : GameMapper.utc(starts.toInstant()),
                    GameStatusDto.fromValue(rs.getString("status")),
                    MyGameStatusDto.fromValue(rs.getString("my_status")),
                    organiser != null ? organiser : ro ? "Fost jucător" : "Former player",
                    rs.getInt("filled"),
                    rs.getInt("total"),
                    organised ? rs.getInt("waiting") : 0,
                    null,
                    null);
            return new Row(game, new PageCursor(rs.getTimestamp("sort_at").toInstant(), game.getId()));
        });

        boolean more = rows.size() > limit;
        List<Row> page = more ? rows.subList(0, limit) : rows;
        return new MyGamesPageDto(
                page.stream().map(Row::game).toList(),
                more ? page.getLast().key().encode() : null);
    }

    private Language language(UUID userId) {
        List<String> found =
                jdbc.queryForList("SELECT language FROM users WHERE id = :id", Map.of("id", userId), String.class);
        return found.isEmpty() ? Language.en : Language.valueOf(found.getFirst());
    }
}
