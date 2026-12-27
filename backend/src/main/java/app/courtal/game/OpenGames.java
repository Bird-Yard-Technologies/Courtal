package app.courtal.game;

import app.courtal.api.model.LevelIdDto;
import app.courtal.api.model.MyGameStatusDto;
import app.courtal.api.model.OpenGameDto;
import app.courtal.api.model.OpenGamesPageDto;
import app.courtal.api.model.PlayersLevelDto;
import app.courtal.api.model.PublicPositionDto;
import app.courtal.api.model.VenueDto;
import app.courtal.common.PageCursor;
import app.courtal.common.error.ProblemHandler;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import app.courtal.safety.Blocks;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Open games near you" and the Games tab: games whose organiser turned on "Open to everyone", scheduled, still ahead,
 * with at least one public position that has a free spot. Games the viewer organises are left out, and so are games
 * organised by someone the viewer blocked or who blocked the viewer (decision D29, Q2). Sorted by start time, then id,
 * so the cursor is stable.
 */
@Service
public class OpenGames {

    /** A public position with a free spot; with positions off, every spot is public. The game is {@code g}. */
    public static final String FREE_PUBLIC_SPOT = """
            CASE WHEN g.positions_enabled THEN EXISTS (
                SELECT 1 FROM format_positions fp
                WHERE fp.sport_id = g.sport_id AND fp.format_id = g.format_id
                  AND fp.position_id = ANY (g.public_position_ids)
                  AND fp.spots > (SELECT count(*) FROM memberships m
                                  WHERE m.game_id = g.id AND m.status = 'accepted' AND m.position_id = fp.position_id))
            ELSE (SELECT sum(fp.spots) FROM format_positions fp
                  WHERE fp.sport_id = g.sport_id AND fp.format_id = g.format_id)
                 > (SELECT count(*) FROM memberships m WHERE m.game_id = g.id AND m.status = 'accepted')
            END
            """;

    private final NamedParameterJdbcTemplate jdbc;
    private final ReferenceData reference;
    private final Clock clock;

    OpenGames(NamedParameterJdbcTemplate jdbc, ReferenceData reference, Clock clock) {
        this.jdbc = jdbc;
        this.reference = reference;
        this.clock = clock;
    }

    /** One row of the list before the spots are counted. */
    private record Row(
            UUID id,
            String sportId,
            String formatId,
            String title,
            String levelId,
            String venueId,
            String venueName,
            Instant startsAt,
            int lengthMinutes,
            boolean positionsEnabled,
            List<String> publicPositionIds,
            String organiserFirstName) {}

    @Transactional(readOnly = true)
    public OpenGamesPageDto list(
            UUID viewer, String cityId, String sportId, LocalDate from, LocalDate to, String cursor, int limit) {
        if (cityId == null || cityId.isBlank()) {
            cityId = ownCity(viewer); // left out: the player's own city (decision D5)
        }
        if (!reference.cityExists(cityId)) {
            throw ProblemHandler.fieldProblem("cityId", "Choose a city from the list.");
        }
        boolean allSports = sportId == null || sportId.isBlank() || sportId.equals("all");
        if (!allSports && !reference.sportExists(sportId)) {
            throw ProblemHandler.fieldProblem("sportId", "Choose a sport from the list.");
        }
        LocalDate first = from != null ? from : LocalDate.now(clock.withZone(GameService.CLUJ));
        LocalDate last = to != null ? to : first.plusDays(6);
        if (last.isBefore(first)) {
            throw ProblemHandler.fieldProblem("to", "Choose a last day on or after the first day.");
        }
        PageCursor after = PageCursor.decode(cursor);
        boolean ro = language(viewer) == Language.ro;

        Instant now = clock.instant();
        Instant start = first.atStartOfDay(GameService.CLUJ).toInstant();
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("viewer", viewer)
                .addValue("city", cityId)
                .addValue("sport", sportId)
                .addValue("start", Timestamp.from(start.isAfter(now) ? start : now))
                .addValue(
                        "end",
                        Timestamp.from(
                                last.plusDays(1).atStartOfDay(GameService.CLUJ).toInstant()))
                .addValue("limit", limit + 1);
        StringBuilder sql = new StringBuilder(select(ro)
                + " WHERE g.status = 'scheduled' AND g.visibility = 'open'"
                + " AND g.city_id = :city"
                // Leaves out "Find one later" games: they have no start time yet, and a card needs one.
                + " AND g.starts_at > :start AND g.starts_at < :end"
                + " AND g.organiser_id <> :viewer"
                + " AND NOT " + Blocks.eitherWay("g.organiser_id", ":viewer"));
        if (!allSports) {
            sql.append(" AND g.sport_id = :sport");
        }
        if (after != null) {
            sql.append(" AND (g.starts_at, g.id) > (:afterAt, :afterId)");
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        sql.append(" AND ").append(FREE_PUBLIC_SPOT).append(" ORDER BY g.starts_at, g.id LIMIT :limit");

        List<Row> rows = jdbc.query(sql.toString(), p, OpenGames::row);

        boolean more = rows.size() > limit;
        List<Row> page = more ? rows.subList(0, limit) : rows;
        String next =
                more ? new PageCursor(page.getLast().startsAt(), page.getLast().id()).encode() : null;
        return new OpenGamesPageDto(cards(page, viewer), next);
    }

    /**
     * The cards of these games for this viewer, in the order given: the match results of Find a match (COURTAL-82).
     * The caller chose the games; one that no longer exists or has no start time is left out.
     */
    @Transactional(readOnly = true)
    public List<OpenGameDto> cardsOf(List<UUID> gameIds, UUID viewer) {
        if (gameIds.isEmpty()) {
            return List.of();
        }
        boolean ro = language(viewer) == Language.ro;
        Map<UUID, Row> found = new HashMap<>();
        jdbc.query(
                        select(ro) + " WHERE g.id IN (:ids) AND g.starts_at IS NOT NULL",
                        Map.of("ids", gameIds),
                        OpenGames::row)
                .forEach(r -> found.put(r.id(), r));
        return cards(gameIds.stream().map(found::get).filter(Objects::nonNull).toList(), viewer);
    }

    private static String select(boolean ro) {
        return "SELECT g.id, g.sport_id, g.format_id, f."
                + (ro ? "title_ro" : "title_en")
                + " AS title, g.level_id, g.venue_id, coalesce(v.name, g.custom_venue_name, '') AS venue_name,"
                + " g.starts_at, g.length_minutes, g.positions_enabled, g.public_position_ids,"
                + " u.first_name AS organiser_first_name"
                + " FROM games g"
                + " JOIN users u ON u.id = g.organiser_id"
                + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                + " LEFT JOIN venues v ON v.id = g.venue_id";
    }

    private static Row row(ResultSet rs, int i) throws SQLException {
        return new Row(
                rs.getObject("id", UUID.class),
                rs.getString("sport_id"),
                rs.getString("format_id"),
                rs.getString("title"),
                rs.getString("level_id"),
                rs.getString("venue_id"),
                rs.getString("venue_name"),
                rs.getTimestamp("starts_at").toInstant(),
                rs.getInt("length_minutes"),
                rs.getBoolean("positions_enabled"),
                List.of((String[]) rs.getArray("public_position_ids").getArray()),
                rs.getString("organiser_first_name"));
    }

    private List<OpenGameDto> cards(List<Row> page, UUID viewer) {
        if (page.isEmpty()) {
            return List.of();
        }
        List<UUID> ids = page.stream().map(Row::id).toList();

        // Spots taken per game and position ("" when positions are off), and where the viewer stands.
        Map<UUID, Map<String, Integer>> taken = new HashMap<>();
        jdbc.query(
                "SELECT game_id, position_id, count(*) AS n FROM memberships"
                        + " WHERE game_id IN (:ids) AND status = 'accepted' GROUP BY game_id, position_id",
                Map.of("ids", ids),
                rs -> {
                    String position = rs.getString("position_id");
                    taken.computeIfAbsent(rs.getObject("game_id", UUID.class), k -> new HashMap<>())
                            .put(position == null ? "" : position, rs.getInt("n"));
                });
        Map<UUID, String> mine = new HashMap<>();
        jdbc.query(
                "SELECT game_id, CASE WHEN status = 'accepted' AND NOT confirmed THEN 'to_confirm' ELSE status END"
                        + " AS status FROM memberships"
                        + " WHERE game_id IN (:ids) AND user_id = :viewer AND status IN ('requested', 'accepted')",
                Map.of("ids", ids, "viewer", viewer),
                rs -> {
                    mine.put(rs.getObject("game_id", UUID.class), rs.getString("status"));
                });

        Map<UUID, PlayersLevelDto> spans = spans(ids);
        Map<String, List<FormatPosition>> formats = new HashMap<>();
        List<OpenGameDto> cards = new ArrayList<>();
        for (Row r : page) {
            List<FormatPosition> rows = formats.computeIfAbsent(
                    r.sportId() + "/" + r.formatId(), k -> reference.formatPositions(r.sportId(), r.formatId()));
            Map<String, Integer> in = taken.getOrDefault(r.id(), Map.of());
            int total = rows.stream().mapToInt(FormatPosition::spots).sum();
            int filled = in.values().stream().mapToInt(Integer::intValue).sum();

            List<PublicPositionDto> open = new ArrayList<>();
            if (r.positionsEnabled()) {
                for (FormatPosition row : rows) {
                    int left = row.spots() - in.getOrDefault(row.positionId(), 0);
                    if (r.publicPositionIds().contains(row.positionId()) && left > 0) {
                        open.add(new PublicPositionDto(row.positionId(), left));
                    }
                }
            } else if (total > filled) {
                open.add(new PublicPositionDto(null, total - filled));
            }

            VenueDto venue = new VenueDto(r.venueName());
            if (r.venueId() != null) {
                venue.id(r.venueId());
            }
            String status = mine.get(r.id());
            cards.add(new OpenGameDto(
                    r.id(),
                    r.title(),
                    r.sportId(),
                    r.formatId(),
                    venue,
                    GameMapper.utc(r.startsAt()),
                    r.lengthMinutes(),
                    LevelIdDto.fromValue(r.levelId()),
                    filled,
                    total,
                    open,
                    r.organiserFirstName(),
                    status == null ? null : MyGameStatusDto.fromValue(status),
                    null,
                    spans.get(r.id())));
        }
        return cards;
    }

    /**
     * The lowest and highest level of a game's players holding a spot, in the game's sport, the organiser included
     * (COURTAL-191). Players without a level and guests are left out. For a game {@code g}; no row of levels gives
     * {@code lo} and {@code hi} {@code null}.
     */
    public static final String SPAN = """
            SELECT min(spl.level) AS lo, max(spl.level) AS hi FROM memberships sm
            JOIN player_levels spl ON spl.user_id = sm.user_id AND spl.sport_id = g.sport_id
            WHERE sm.game_id = g.id AND sm.status = 'accepted'
            """;

    /** The span of each game's levels; games where nobody has a level are missing. */
    private Map<UUID, PlayersLevelDto> spans(List<UUID> ids) {
        Map<UUID, PlayersLevelDto> spans = new HashMap<>();
        if (ids.isEmpty()) {
            return spans;
        }
        jdbc.query(
                "SELECT g.id, span.lo, span.hi FROM games g CROSS JOIN LATERAL (" + SPAN + ") span"
                        + " WHERE g.id IN (:ids) AND span.lo IS NOT NULL",
                Map.of("ids", ids),
                rs -> {
                    spans.put(
                            rs.getObject("id", UUID.class),
                            new PlayersLevelDto(rs.getBigDecimal("lo"), rs.getBigDecimal("hi")));
                });
        return spans;
    }

    private String ownCity(UUID userId) {
        List<String> found =
                jdbc.queryForList("SELECT city_id FROM users WHERE id = :id", Map.of("id", userId), String.class);
        return found.isEmpty() || found.getFirst() == null ? "cluj" : found.getFirst();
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
