package app.courtal.match;

import app.courtal.game.GameService;
import app.courtal.game.OpenGames;
import app.courtal.safety.Blocks;
import java.math.BigDecimal;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Keeps {@code match_request_matches} right: the open games that fit each open request by the rules in
 * {@link MatchRules}. It runs when a request is sent or edited, when a game is created or changed, and when a
 * player's level changes.
 *
 * <p>A stored match says the game fits the request. Whether the player can still take a spot in it is {@link
 * #AVAILABLE}, checked every time matches are read or counted.
 */
@Service
class Matching {

    /**
     * A stored match the player can act on now: the game is open, still ahead, has a free public spot, and is neither
     * theirs nor one they already asked for or joined, nor organised by someone they blocked or who blocked them
     * (decision D29, Q2). Checked when matches are read, counted and announced, so a block or an unblock counts at
     * once. The request is {@code r} and the game {@code g}; needs {@code :now}.
     */
    static final String AVAILABLE =
            """
            g.status = 'scheduled' AND g.visibility = 'open' AND g.starts_at > :now
            AND g.organiser_id IS DISTINCT FROM r.user_id
            AND NOT EXISTS (SELECT 1 FROM memberships mine
                            WHERE mine.game_id = g.id AND mine.user_id = r.user_id
                              AND mine.status IN ('requested', 'accepted'))
            AND NOT\s""" + Blocks.eitherWay("g.organiser_id", "r.user_id") + " AND " + OpenGames.FREE_PUBLIC_SPOT;

    private static final String REQUESTS = """
            SELECT r.id, r.user_id, r.sport_id, r.city_id, r.distance_km, r.near_lat, r.near_lng, r.days, r.per_day,
                   r.time_window_ids, r.hours_by_day::text AS hours_by_day, pl.level
            FROM match_requests r
            LEFT JOIN player_levels pl ON pl.user_id = r.user_id AND pl.sport_id = r.sport_id
            WHERE r.status = 'open'
            """;

    /** Games that can match at all: open to everyone, scheduled, with a start time still ahead. */
    private static final String GAMES = """
            SELECT g.id, g.organiser_id, g.sport_id, g.city_id, g.level_id, l.level_from, l.level_to, g.starts_at,
                   v.latitude, v.longitude
            FROM games g
            JOIN levels l ON l.id = g.level_id
            LEFT JOIN venues v ON v.id = g.venue_id
            WHERE g.status = 'scheduled' AND g.visibility = 'open' AND g.starts_at > :now
            """;

    private final NamedParameterJdbcTemplate jdbc;
    private final TimeWindows windows;
    private final JsonMapper json;
    private final Clock clock;

    Matching(NamedParameterJdbcTemplate jdbc, TimeWindows windows, JsonMapper json, Clock clock) {
        this.jdbc = jdbc;
        this.windows = windows;
        this.json = json;
        this.clock = clock;
    }

    /** An open request with its player's level for the sport, {@code null} when they have none. */
    private record Open(MatchRules.Request request, BigDecimal level) {}

    /** A match the player has not been told about and can act on. */
    record NewMatch(UUID requestId, UUID userId, UUID gameId) {}

    /** Works out again which games fit this request. A request that is not open ends up with none. */
    @Transactional
    public void refreshRequest(UUID requestId) {
        List<Open> found = jdbc.query(REQUESTS + " AND r.id = :id", Map.of("id", requestId), this::open);
        if (found.isEmpty()) {
            jdbc.update("DELETE FROM match_request_matches WHERE request_id = :id", Map.of("id", requestId));
            return;
        }
        Open open = found.getFirst();
        Instant now = clock.instant();
        List<MatchRules.Game> games = jdbc.query(
                GAMES + " AND g.sport_id = :sport AND g.city_id = :city",
                new MapSqlParameterSource()
                        .addValue("now", Timestamp.from(now))
                        .addValue("sport", open.request().sportId())
                        .addValue("city", open.request().cityId()),
                Matching::game);
        LocalDate today = LocalDate.now(clock.withZone(GameService.CLUJ));
        Map<UUID, MatchRules.Fit> fits = new LinkedHashMap<>();
        for (MatchRules.Game game : games) {
            MatchRules.fit(open.request(), open.level(), game, today, windows.hours())
                    .ifPresent(fit -> fits.put(game.id(), fit));
        }

        List<UUID> stored = jdbc.queryForList(
                "SELECT game_id FROM match_request_matches WHERE request_id = :id",
                Map.of("id", requestId),
                UUID.class);
        for (UUID gameId : stored) {
            if (!fits.containsKey(gameId)) {
                remove(requestId, gameId);
            }
        }
        fits.forEach((gameId, fit) -> keep(requestId, gameId, fit, now));
    }

    /**
     * Works out again which open requests this game fits, after it was created or changed. A game that can no longer
     * match (cancelled, finished, private again, started) ends up fitting none.
     */
    @Transactional
    public void refreshGame(UUID gameId) {
        Instant now = clock.instant();
        List<MatchRules.Game> found = jdbc.query(
                GAMES + " AND g.id = :id",
                new MapSqlParameterSource().addValue("now", Timestamp.from(now)).addValue("id", gameId),
                Matching::game);
        if (found.isEmpty()) {
            jdbc.update("DELETE FROM match_request_matches WHERE game_id = :id", Map.of("id", gameId));
            return;
        }
        MatchRules.Game game = found.getFirst();
        List<Open> requests = jdbc.query(
                REQUESTS + " AND r.sport_id = :sport AND r.city_id = :city",
                Map.of("sport", game.sportId(), "city", game.cityId()),
                this::open);
        LocalDate today = LocalDate.now(clock.withZone(GameService.CLUJ));
        Map<UUID, MatchRules.Fit> fits = new HashMap<>();
        for (Open open : requests) {
            MatchRules.fit(open.request(), open.level(), game, today, windows.hours())
                    .ifPresent(fit -> fits.put(open.request().id(), fit));
        }

        List<UUID> stored = jdbc.queryForList(
                "SELECT request_id FROM match_request_matches WHERE game_id = :id", Map.of("id", gameId), UUID.class);
        for (UUID requestId : stored) {
            if (!fits.containsKey(requestId)) {
                remove(requestId, gameId);
            }
        }
        fits.forEach((requestId, fit) -> keep(requestId, gameId, fit, now));
    }

    /** The player's level for a sport changed: works out their open requests for that sport again. */
    @Transactional
    public List<UUID> refreshPlayer(UUID userId, String sportId) {
        List<UUID> requests = jdbc.queryForList(
                "SELECT id FROM match_requests WHERE user_id = :user AND sport_id = :sport AND status = 'open'",
                Map.of("user", userId, "sport", sportId),
                UUID.class);
        requests.forEach(this::refreshRequest);
        return requests;
    }

    /**
     * Marks the request's matches the player can act on as seen, without telling them: they are looking at the
     * results, or caused the change themselves.
     */
    @Transactional
    public void markSeen(UUID requestId) {
        jdbc.update(
                """
                UPDATE match_request_matches x SET seen_at = :now
                FROM match_requests r, games g
                WHERE x.request_id = :id AND x.seen_at IS NULL AND r.id = x.request_id AND g.id = x.game_id
                  AND\s""" + AVAILABLE,
                new MapSqlParameterSource()
                        .addValue("now", Timestamp.from(clock.instant()))
                        .addValue("id", requestId));
    }

    /**
     * The matches of this game that nobody was told about and that can be acted on now, marked as told. A match of a
     * game that was full waits here until a spot frees up.
     */
    @Transactional
    public List<NewMatch> announce(UUID gameId) {
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("now", Timestamp.from(clock.instant()))
                .addValue("game", gameId);
        return jdbc.query(
                """
                UPDATE match_request_matches x SET seen_at = :now
                FROM match_requests r, games g
                WHERE x.game_id = :game AND x.seen_at IS NULL AND r.id = x.request_id AND r.status = 'open'
                  AND g.id = x.game_id
                  AND\s""" + AVAILABLE + " RETURNING x.request_id, r.user_id, x.game_id",
                p,
                (rs, i) -> new NewMatch(
                        rs.getObject("request_id", UUID.class),
                        rs.getObject("user_id", UUID.class),
                        rs.getObject("game_id", UUID.class)));
    }

    /** A cancelled request has no matches. */
    @Transactional
    public void forgetRequest(UUID requestId) {
        jdbc.update("DELETE FROM match_request_matches WHERE request_id = :id", Map.of("id", requestId));
    }

    private void remove(UUID requestId, UUID gameId) {
        jdbc.update(
                "DELETE FROM match_request_matches WHERE request_id = :request AND game_id = :game",
                Map.of("request", requestId, "game", gameId));
    }

    /** Stores the match, or refreshes its distance; a match already there keeps when it was found and seen. */
    private void keep(UUID requestId, UUID gameId, MatchRules.Fit fit, Instant now) {
        jdbc.update(
                """
                INSERT INTO match_request_matches (request_id, game_id, distance_km, matched_at)
                VALUES (:request, :game, :distance, :now)
                ON CONFLICT (request_id, game_id) DO UPDATE SET distance_km = EXCLUDED.distance_km
                """,
                new MapSqlParameterSource()
                        .addValue("request", requestId)
                        .addValue("game", gameId)
                        .addValue("distance", fit.distanceKm())
                        .addValue("now", Timestamp.from(now)));
    }

    private Open open(ResultSet rs, int i) throws SQLException {
        Set<LocalDate> days = new LinkedHashSet<>();
        for (Date day : (Date[]) rs.getArray("days").getArray()) {
            days.add(day.toLocalDate());
        }
        Map<LocalDate, Set<Integer>> hoursByDay = new HashMap<>();
        for (Map.Entry<String, JsonNode> entry :
                json.readTree(rs.getString("hours_by_day")).properties()) {
            Set<Integer> hours = new HashSet<>();
            entry.getValue().forEach(hour -> hours.add(hour.asInt()));
            hoursByDay.put(LocalDate.parse(entry.getKey()), hours);
        }
        Number lat = (Number) rs.getObject("near_lat");
        Number lng = (Number) rs.getObject("near_lng");
        MatchRules.Request request = new MatchRules.Request(
                rs.getObject("id", UUID.class),
                rs.getObject("user_id", UUID.class),
                rs.getString("sport_id"),
                rs.getString("city_id"),
                rs.getInt("distance_km"),
                lat == null ? null : lat.doubleValue(),
                lng == null ? null : lng.doubleValue(),
                days,
                rs.getBoolean("per_day"),
                List.of((String[]) rs.getArray("time_window_ids").getArray()),
                hoursByDay);
        return new Open(request, rs.getBigDecimal("level"));
    }

    private static MatchRules.Game game(ResultSet rs, int i) throws SQLException {
        Number lat = (Number) rs.getObject("latitude");
        Number lng = (Number) rs.getObject("longitude");
        return new MatchRules.Game(
                rs.getObject("id", UUID.class),
                rs.getObject("organiser_id", UUID.class),
                rs.getString("sport_id"),
                rs.getString("city_id"),
                rs.getString("level_id"),
                rs.getBigDecimal("level_from"),
                rs.getBigDecimal("level_to"),
                rs.getTimestamp("starts_at").toInstant(),
                lat == null ? null : lat.doubleValue(),
                lng == null ? null : lng.doubleValue());
    }
}
