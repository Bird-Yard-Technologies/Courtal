package app.courtal.game;

import app.courtal.api.model.GameStatusDto;
import app.courtal.api.model.MyGameDto;
import app.courtal.api.model.MyGameStatusDto;
import app.courtal.api.model.MyGamesPageDto;
import app.courtal.api.model.VenueDto;
import app.courtal.common.PageCursor;
import app.courtal.common.error.ProblemHandler;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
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
 * past ones are most recent first. Cancelled games leave every list, except the organiser's own with money still
 * to give back (COURTAL-416). "Find one later" games sort by their first candidate day and stay upcoming until their
 * last one has passed.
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

    /** Cancelled after somebody had paid, and the organiser has not given all of it back yet. */
    private static final String TO_GIVE_BACK = """
            g.status = 'cancelled' AND EXISTS (SELECT 1 FROM memberships m WHERE m.game_id = g.id
                AND m.role = 'player' AND m.status IN ('accepted', 'left', 'removed') AND m.paid)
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
        // In a game of my group (COURTAL-156): my sign-up, "Not this week" after leaving, or null while I have not
        // answered. Only upcoming games list sign-ups; past ones keep the games I played or asked for.
        String statuses = past
                ? "('requested', 'accepted')"
                : "('requested', 'accepted', 'signed_up', 'reserve', 'declined_week')";
        String mine = organised
                ? "'organiser'"
                : "coalesce((SELECT CASE WHEN m.status = 'accepted' AND NOT m.confirmed THEN 'to_confirm' ELSE m.status END"
                        + " FROM memberships m WHERE m.game_id = g.id AND m.user_id = :me"
                        + " AND m.role = 'player' AND m.status IN " + statuses + "),"
                        + " CASE WHEN g.group_id IS NOT NULL AND EXISTS (SELECT 1 FROM memberships m"
                        + " WHERE m.game_id = g.id AND m.user_id = :me AND m.status = 'left') THEN 'declined_week' END)";
        String reservePlace = organised
                ? "NULL"
                : "(SELECT count(*) FROM memberships r JOIN memberships m ON m.game_id = r.game_id"
                        + " WHERE m.game_id = g.id AND m.user_id = :me AND m.status = 'reserve'"
                        + " AND r.status = 'reserve' AND r.position_id IS NOT DISTINCT FROM m.position_id"
                        + " AND (r.reserve_rank, r.created_at) <= (m.reserve_rank, m.created_at))";
        StringBuilder sql =
                new StringBuilder("SELECT * FROM (SELECT g.id, g.sport_id, g.status, g.starts_at, g.venue_id,"
                        + " coalesce(v.name, g.custom_venue_name, '') AS venue_name, f."
                        + (ro ? "title_ro" : "title_en")
                        + " AS title, u.first_name AS organiser_first_name, " + mine + " AS my_status, " + WHEN
                        + " AS sort_at, " + reservePlace + " AS reserve_place, g.sign_up_closes_at,"
                        + " (SELECT count(*) FROM memberships m WHERE m.game_id = g.id AND m.status = 'accepted') AS filled,"
                        + " (SELECT count(*) FROM memberships m WHERE m.game_id = g.id AND m.status = 'requested') AS waiting,"
                        + " (SELECT sum(fp.spots) FROM format_positions fp"
                        + "  WHERE fp.sport_id = g.sport_id AND fp.format_id = g.format_id) AS total"
                        + " FROM games g"
                        + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                        + " LEFT JOIN venues v ON v.id = g.venue_id"
                        + " LEFT JOIN users u ON u.id = g.organiser_id"
                        + " WHERE "
                        + (organised && !past
                                ? "(g.status <> 'cancelled' OR " + TO_GIVE_BACK + ")"
                                : "g.status <> 'cancelled'"));
        sql.append(
                organised
                        ? " AND g.organiser_id = :me"
                        : past
                                ? " AND EXISTS (SELECT 1 FROM memberships m WHERE m.game_id = g.id AND m.user_id = :me"
                                        + " AND m.role = 'player' AND m.status IN ('requested', 'accepted'))"
                                : " AND (EXISTS (SELECT 1 FROM memberships m WHERE m.game_id = g.id"
                                        + " AND m.user_id = :me AND m.role = 'player' AND (m.status IN " + statuses
                                        + " OR (g.group_id IS NOT NULL AND m.status = 'left')))"
                                        + " OR (g.group_id IS NOT NULL AND g.sign_up_opened_at IS NOT NULL"
                                        + " AND g.organiser_id <> :me AND EXISTS (SELECT 1 FROM group_members gm"
                                        + " WHERE gm.group_id = g.group_id AND gm.user_id = :me"
                                        + " AND gm.status = 'member')))");
        sql.append(past ? " AND NOT (" : " AND (")
                .append(NOT_OVER)
                .append(organised && !past ? " OR " + TO_GIVE_BACK : "")
                .append(")) t");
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
            String status = rs.getString("my_status");
            int place = rs.getInt("reserve_place");
            Timestamp closes = rs.getTimestamp("sign_up_closes_at");
            String organiser = rs.getString("organiser_first_name");
            MyGameDto game = new MyGameDto(
                    rs.getObject("id", UUID.class),
                    rs.getString("title"),
                    rs.getString("sport_id"),
                    venue,
                    starts == null ? null : GameMapper.utc(starts.toInstant()),
                    GameStatusDto.fromValue(rs.getString("status")),
                    status == null ? null : MyGameStatusDto.fromValue(status),
                    organiser != null ? organiser : ro ? "Fost jucător" : "Former player",
                    rs.getInt("filled"),
                    rs.getInt("total"),
                    organised ? rs.getInt("waiting") : 0,
                    "reserve".equals(status) && place > 0 ? place : null,
                    status == null && closes != null ? GameMapper.utc(closes.toInstant()) : null);
            return new Row(game, new PageCursor(rs.getTimestamp("sort_at").toInstant(), game.getId()));
        });

        boolean more = rows.size() > limit;
        List<Row> page = more ? rows.subList(0, limit) : rows;
        return new MyGamesPageDto(
                page.stream().map(Row::game).toList(),
                more ? page.getLast().key().encode() : null);
    }

    /** The screen's language, or else the account's. */
    private Language language(UUID userId) {
        return RequestLanguage.or(() -> {
            List<String> found =
                    jdbc.queryForList("SELECT language FROM users WHERE id = :id", Map.of("id", userId), String.class);
            return found.isEmpty() ? Language.en : Language.valueOf(found.getFirst());
        });
    }
}
