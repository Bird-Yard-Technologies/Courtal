package app.courtal.match;

import app.courtal.api.model.DayHoursDto;
import app.courtal.api.model.DistanceKmDto;
import app.courtal.api.model.MatchDto;
import app.courtal.api.model.MatchFactsDto;
import app.courtal.api.model.MatchRequestDto;
import app.courtal.api.model.MatchRequestInputDto;
import app.courtal.api.model.MatchRequestStatusDto;
import app.courtal.api.model.MatchRequestsPageDto;
import app.courtal.api.model.MatchesPageDto;
import app.courtal.api.model.OpenGameDto;
import app.courtal.api.model.PointDto;
import app.courtal.api.model.TimeWindowIdDto;
import app.courtal.auth.RateLimiter;
import app.courtal.common.PageCursor;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.game.GameService;
import app.courtal.game.OpenGames;
import app.courtal.reference.ReferenceData;
import java.math.BigDecimal;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Find a match requests (COURTAL-82): sending, editing, cancelling and listing them, and the games that fit one. A
 * request belongs to one person and stays open until they cancel it; someone else's request does not exist.
 */
@Service
public class MatchRequests {

    private static final int REQUESTS_PER_HOUR = 30;

    private static final String SELECT = """
            SELECT r.id, r.status, r.sport_id, r.city_id, r.distance_km, r.near_lat, r.near_lng, r.days, r.per_day,
                   r.time_window_ids, r.hours_by_day::text AS hours_by_day, r.created_at, r.updated_at,
                   (SELECT pl.level FROM player_levels pl
                    WHERE pl.user_id = r.user_id AND pl.sport_id = r.sport_id) AS level
            FROM match_requests r
            """;

    private final NamedParameterJdbcTemplate jdbc;
    private final ReferenceData reference;
    private final TimeWindows windows;
    private final Matching matching;
    private final OpenGames openGames;
    private final RateLimiter limiter;
    private final JsonMapper json;
    private final Clock clock;

    MatchRequests(
            NamedParameterJdbcTemplate jdbc,
            ReferenceData reference,
            TimeWindows windows,
            Matching matching,
            OpenGames openGames,
            RateLimiter limiter,
            JsonMapper json,
            Clock clock) {
        this.jdbc = jdbc;
        this.reference = reference;
        this.windows = windows;
        this.matching = matching;
        this.openGames = openGames;
        this.limiter = limiter;
        this.json = json;
        this.clock = clock;
    }

    /** A request as stored, before its matches are counted. */
    private record Row(
            UUID id,
            String status,
            String sportId,
            BigDecimal level,
            String cityId,
            int distanceKm,
            Double nearLat,
            Double nearLng,
            List<LocalDate> days,
            boolean perDay,
            List<String> timeWindowIds,
            Map<LocalDate, List<Integer>> hoursByDay,
            Instant createdAt,
            Instant updatedAt) {

        boolean open() {
            return "open".equals(status);
        }
    }

    /** A sent request, and whether it is new: the same one twice gives the open one again (COURTAL-320). */
    public record Sent(MatchRequestDto request, boolean created) {}

    @Transactional
    public Sent create(UUID me, MatchRequestInputDto in) {
        limiter.hit("match-request:" + me, REQUESTS_PER_HOUR, Duration.ofHours(1));
        validate(in);
        // One person's requests one at a time, so two taps do not both find none.
        jdbc.query("SELECT id FROM users WHERE id = :user FOR UPDATE", Map.of("user", me), rs -> {});
        UUID open = sameOpenRequest(me, in);
        if (open != null) {
            matching.markSeen(open);
            return new Sent(dto(mine(me, open)), false);
        }
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO match_requests (id, user_id, sport_id, city_id, distance_km, near_lat, near_lng, days,
                                            per_day, time_window_ids, hours_by_day, created_at, updated_at)
                VALUES (:id, :user, :sport, :city, :distance, :lat, :lng, CAST(:days AS date[]), :perDay, :windows,
                        CAST(:hours AS jsonb), :now, :now)
                """, values(in).addValue("id", id).addValue("user", me));
        matching.refreshRequest(id);
        // They go straight to the results, so what fits now is not news.
        matching.markSeen(id);
        return new Sent(dto(mine(me, id)), true);
    }

    /**
     * My open request for the same search, or {@code null}. A location is never exactly the same twice, so two within
     * about a kilometre count as one place.
     */
    private UUID sameOpenRequest(UUID me, MatchRequestInputDto in) {
        return jdbc.query("""
                        SELECT r.id FROM match_requests r
                        WHERE r.user_id = :user AND r.status = 'open' AND r.sport_id = :sport AND r.city_id = :city
                          AND r.distance_km = :distance AND r.days = CAST(:days AS date[]) AND r.per_day = :perDay
                          AND r.time_window_ids @> CAST(:windows AS text[])
                          AND r.time_window_ids <@ CAST(:windows AS text[])
                          AND r.hours_by_day = CAST(:hours AS jsonb)
                          AND (r.near_lat IS NULL) = (CAST(:lat AS double precision) IS NULL)
                          AND (r.near_lat IS NULL OR (abs(r.near_lat - CAST(:lat AS double precision)) < 0.009
                                                      AND abs(r.near_lng - CAST(:lng AS double precision)) < 0.013))
                        ORDER BY r.created_at DESC
                        LIMIT 1
                        """, values(in).addValue("user", me), (rs, i) -> rs.getObject("id", UUID.class)).stream()
                .findFirst()
                .orElse(null);
    }

    @Transactional
    public MatchRequestDto update(UUID me, UUID requestId, MatchRequestInputDto in) {
        Row row = mine(me, requestId);
        if (!row.open()) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "match-request-cancelled",
                    "Request cancelled",
                    "This request is cancelled. Send a new one instead.");
        }
        validate(in);
        jdbc.update("""
                UPDATE match_requests
                SET sport_id = :sport, city_id = :city, distance_km = :distance, near_lat = :lat, near_lng = :lng,
                    days = CAST(:days AS date[]), per_day = :perDay, time_window_ids = :windows,
                    hours_by_day = CAST(:hours AS jsonb), updated_at = :now
                WHERE id = :id
                """, values(in).addValue("id", requestId));
        matching.refreshRequest(requestId);
        matching.markSeen(requestId);
        return dto(mine(me, requestId));
    }

    /** Cancelling twice changes nothing. */
    @Transactional
    public MatchRequestDto cancel(UUID me, UUID requestId) {
        Row row = mine(me, requestId);
        if (row.open()) {
            jdbc.update(
                    "UPDATE match_requests SET status = 'cancelled', cancelled_at = :now, updated_at = :now"
                            + " WHERE id = :id",
                    new MapSqlParameterSource()
                            .addValue("now", Timestamp.from(clock.instant()))
                            .addValue("id", requestId));
            matching.forgetRequest(requestId);
        }
        return dto(mine(me, requestId));
    }

    @Transactional(readOnly = true)
    public MatchRequestDto get(UUID me, UUID requestId) {
        return dto(mine(me, requestId));
    }

    /** My open requests, newest first. */
    @Transactional(readOnly = true)
    public MatchRequestsPageDto list(UUID me, String cursor, int limit) {
        PageCursor after = PageCursor.decode(cursor);
        MapSqlParameterSource p =
                new MapSqlParameterSource().addValue("user", me).addValue("limit", limit + 1);
        String sql = SELECT + " WHERE r.user_id = :user AND r.status = 'open'";
        if (after != null) {
            sql += " AND (r.created_at, r.id) < (:afterAt, :afterId)";
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        List<Row> rows = jdbc.query(sql + " ORDER BY r.created_at DESC, r.id DESC LIMIT :limit", p, this::row);
        boolean more = rows.size() > limit;
        List<Row> page = more ? rows.subList(0, limit) : rows;
        Map<UUID, Integer> counts = counts(page.stream().map(Row::id).toList());
        String next =
                more ? new PageCursor(page.getLast().createdAt(), page.getLast().id()).encode() : null;
        return new MatchRequestsPageDto(
                page.stream().map(r -> dto(r, counts.getOrDefault(r.id(), 0))).toList(), next);
    }

    /**
     * The cursor of the match results: the last item's gap to my level, its start and its id, so new matches do not
     * shift later pages.
     */
    record MatchCursor(BigDecimal gap, Instant at, UUID id) {

        String encode() {
            String raw = gap.toPlainString() + "|" + at + "|" + id;
            return java.util.Base64.getUrlEncoder()
                    .withoutPadding()
                    .encodeToString(raw.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }

        /** {@code null} for the first page; a cursor that does not parse is a 400 on the {@code cursor} field. */
        static MatchCursor decode(String cursor) {
            if (cursor == null || cursor.isBlank()) {
                return null;
            }
            try {
                String[] parts = new String(
                                java.util.Base64.getUrlDecoder().decode(cursor.trim()),
                                java.nio.charset.StandardCharsets.UTF_8)
                        .split("\\|", 3);
                return new MatchCursor(new BigDecimal(parts[0]), Instant.parse(parts[1]), UUID.fromString(parts[2]));
            } catch (RuntimeException e) {
                throw ProblemHandler.fieldProblem("cursor", "Start again from the first page.");
            }
        }
    }

    /**
     * The games that fit the request and can be joined now, closest level first, then soonest (COURTAL-191). A
     * cancelled request has none.
     */
    @Transactional(readOnly = true)
    public MatchesPageDto matches(UUID me, UUID requestId, String cursor, int limit) {
        Row request = mine(me, requestId);
        MatchCursor after = MatchCursor.decode(cursor);
        MatchRequestStatusDto status = MatchRequestStatusDto.fromValue(request.status());
        if (!request.open()) {
            return new MatchesPageDto(List.of(), null, status);
        }
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("id", requestId)
                .addValue("now", Timestamp.from(clock.instant()))
                .addValue("limit", limit + 1);
        // Closest level first (COURTAL-191): the gap between my level and the middle of the players' span, then soonest
        // first. Games with no span come after the others; with no level of mine, every game is soonest first. The gap
        // is at most 7, so 99 puts the games with no span last. Who matches does not change (D7).
        p.addValue("mine", request.level());
        String gap = "CASE WHEN CAST(:mine AS numeric) IS NULL THEN 0 WHEN span.lo IS NULL THEN 99"
                + " ELSE abs(CAST(:mine AS numeric) - (span.lo + span.hi) / 2) END";
        String sql = "SELECT x.game_id, x.distance_km, g.starts_at, " + gap + " AS gap FROM match_request_matches x"
                + " JOIN match_requests r ON r.id = x.request_id JOIN games g ON g.id = x.game_id"
                + " LEFT JOIN LATERAL (" + OpenGames.SPAN + ") span ON true"
                + " WHERE x.request_id = :id AND "
                + Matching.AVAILABLE;
        if (after != null) {
            sql += " AND (" + gap + ", g.starts_at, g.id) > (:afterGap, :afterAt, :afterId)";
            p.addValue("afterGap", after.gap())
                    .addValue("afterAt", Timestamp.from(after.at()))
                    .addValue("afterId", after.id());
        }
        record Found(UUID gameId, BigDecimal distanceKm, Instant startsAt, BigDecimal gap) {}
        List<Found> found = jdbc.query(
                sql + " ORDER BY gap, g.starts_at, g.id LIMIT :limit",
                p,
                (rs, i) -> new Found(
                        rs.getObject("game_id", UUID.class),
                        rs.getBigDecimal("distance_km"),
                        rs.getTimestamp("starts_at").toInstant(),
                        rs.getBigDecimal("gap")));
        boolean more = found.size() > limit;
        List<Found> page = more ? found.subList(0, limit) : found;
        String next = more
                ? new MatchCursor(
                                page.getLast().gap(),
                                page.getLast().startsAt(),
                                page.getLast().gameId())
                        .encode()
                : null;

        Map<UUID, OpenGameDto> cards = new HashMap<>();
        openGames.cardsOf(page.stream().map(Found::gameId).toList(), me).forEach(c -> cards.put(c.getId(), c));
        List<MatchDto> items = new ArrayList<>();
        for (Found f : page) {
            OpenGameDto card = cards.get(f.gameId());
            if (card == null) {
                continue;
            }
            ZonedDateTime start = f.startsAt().atZone(GameService.CLUJ);
            String window = request.perDay()
                    ? null
                    : MatchRules.window(request.timeWindowIds(), start.getHour(), windows.hours());
            items.add(new MatchDto(
                    card,
                    new MatchFactsDto(
                            start.toLocalDate(),
                            start.getHour(),
                            window == null ? null : TimeWindowIdDto.fromValue(window),
                            f.distanceKm() == null ? null : f.distanceKm().doubleValue())));
        }
        return new MatchesPageDto(items, next, status);
    }

    // ------------------------------------------------------------------ validation and storage

    /** The 400s of the sheet, each on the field that is wrong. */
    private void validate(MatchRequestInputDto in) {
        if (!reference.sportExists(in.getSportId())) {
            throw ProblemHandler.fieldProblem("sportId", "Choose a sport from the list.");
        }
        if (!reference.cityExists(in.getCityId())) {
            throw ProblemHandler.fieldProblem("cityId", "Choose a city from the list.");
        }
        LocalDate today = LocalDate.now(clock.withZone(GameService.CLUJ));
        List<LocalDate> days = in.getDays();
        if (days.isEmpty()) {
            throw ProblemHandler.fieldProblem("days", "Choose at least one day.");
        }
        Set<LocalDate> seen = new HashSet<>();
        for (int i = 0; i < days.size(); i++) {
            LocalDate day = days.get(i);
            if (day.isBefore(today) || day.isAfter(today.plusDays(6))) {
                throw ProblemHandler.fieldProblem("days[" + i + "]", "Choose days from today to 6 days ahead.");
            }
            if (!seen.add(day)) {
                throw ProblemHandler.fieldProblem("days[" + i + "]", "Choose each day once.");
            }
        }
        if (Boolean.TRUE.equals(in.getPerDay())) {
            if (!in.getTimeWindowIds().isEmpty()) {
                throw ProblemHandler.fieldProblem("timeWindowIds", "Leave the times of day out when Per day is on.");
            }
            Set<LocalDate> withHours = new HashSet<>();
            List<DayHoursDto> hoursByDay = in.getHoursByDay();
            for (int i = 0; i < hoursByDay.size(); i++) {
                DayHoursDto entry = hoursByDay.get(i);
                if (!seen.contains(entry.getDay()) || !withHours.add(entry.getDay())) {
                    throw ProblemHandler.fieldProblem(
                            "hoursByDay[" + i + "].day", "Give the hours once for each day you chose.");
                }
                if (entry.getHours().isEmpty()
                        || new HashSet<>(entry.getHours()).size()
                                != entry.getHours().size()) {
                    throw ProblemHandler.fieldProblem(
                            "hoursByDay[" + i + "].hours", "Choose at least one hour, each once.");
                }
            }
            if (withHours.size() != seen.size()) {
                throw ProblemHandler.fieldProblem("hoursByDay", "Choose the hours for every day you chose.");
            }
        } else {
            if (!in.getHoursByDay().isEmpty()) {
                throw ProblemHandler.fieldProblem("hoursByDay", "Leave the hours out when Per day is off.");
            }
            List<TimeWindowIdDto> chosen = in.getTimeWindowIds();
            if (chosen.isEmpty()) {
                throw ProblemHandler.fieldProblem("timeWindowIds", "Choose at least one time of day.");
            }
            if (new HashSet<>(chosen).size() != chosen.size()) {
                throw ProblemHandler.fieldProblem("timeWindowIds", "Choose each time of day once.");
            }
            for (int i = 0; i < chosen.size(); i++) {
                if (!windows.exists(chosen.get(i).getValue())) {
                    throw ProblemHandler.fieldProblem(
                            "timeWindowIds[" + i + "]", "Choose a time of day from the list.");
                }
            }
        }
    }

    private MapSqlParameterSource values(MatchRequestInputDto in) {
        Map<String, List<Integer>> hours = new TreeMap<>();
        in.getHoursByDay()
                .forEach(e -> hours.put(
                        e.getDay().toString(), e.getHours().stream().sorted().toList()));
        PointDto near = in.getNear();
        return new MapSqlParameterSource()
                .addValue("sport", in.getSportId())
                .addValue("city", in.getCityId())
                .addValue("distance", in.getDistanceKm().getValue())
                .addValue("lat", near == null ? null : near.getLat())
                .addValue("lng", near == null ? null : near.getLng())
                .addValue(
                        "days",
                        in.getDays().stream().sorted().map(LocalDate::toString).toArray(String[]::new))
                .addValue("perDay", in.getPerDay())
                .addValue(
                        "windows",
                        in.getTimeWindowIds().stream()
                                .map(TimeWindowIdDto::getValue)
                                .toArray(String[]::new))
                .addValue("hours", json.writeValueAsString(hours))
                .addValue("now", Timestamp.from(clock.instant()));
    }

    /** My request, or a 404: someone else's request does not exist. */
    private Row mine(UUID me, UUID requestId) {
        return jdbc
                .query(
                        SELECT + " WHERE r.id = :id AND r.user_id = :user",
                        Map.of("id", requestId, "user", me),
                        this::row)
                .stream()
                .findFirst()
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "match-request-not-found",
                        "Request not found",
                        "This request does not exist or is not yours."));
    }

    private Row row(ResultSet rs, int i) throws SQLException {
        List<LocalDate> days = new ArrayList<>();
        for (Date day : (Date[]) rs.getArray("days").getArray()) {
            days.add(day.toLocalDate());
        }
        Map<LocalDate, List<Integer>> hoursByDay = new TreeMap<>();
        for (Map.Entry<String, JsonNode> entry :
                json.readTree(rs.getString("hours_by_day")).properties()) {
            List<Integer> hours = new ArrayList<>();
            entry.getValue().forEach(hour -> hours.add(hour.asInt()));
            hoursByDay.put(LocalDate.parse(entry.getKey()), hours);
        }
        Number lat = (Number) rs.getObject("near_lat");
        Number lng = (Number) rs.getObject("near_lng");
        return new Row(
                rs.getObject("id", UUID.class),
                rs.getString("status"),
                rs.getString("sport_id"),
                rs.getBigDecimal("level"),
                rs.getString("city_id"),
                rs.getInt("distance_km"),
                lat == null ? null : lat.doubleValue(),
                lng == null ? null : lng.doubleValue(),
                days,
                rs.getBoolean("per_day"),
                List.of((String[]) rs.getArray("time_window_ids").getArray()),
                hoursByDay,
                rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant());
    }

    /** How many games fit each request and can be joined now. Requests with none are missing. */
    private Map<UUID, Integer> counts(List<UUID> requestIds) {
        Map<UUID, Integer> counts = new HashMap<>();
        if (!requestIds.isEmpty()) {
            jdbc.query(
                    "SELECT x.request_id, count(*) AS n FROM match_request_matches x"
                            + " JOIN match_requests r ON r.id = x.request_id JOIN games g ON g.id = x.game_id"
                            + " WHERE x.request_id IN (:ids) AND r.status = 'open' AND "
                            + Matching.AVAILABLE
                            + " GROUP BY x.request_id",
                    new MapSqlParameterSource()
                            .addValue("ids", requestIds)
                            .addValue("now", Timestamp.from(clock.instant())),
                    rs -> {
                        counts.put(rs.getObject("request_id", UUID.class), rs.getInt("n"));
                    });
        }
        return counts;
    }

    private MatchRequestDto dto(Row r) {
        return dto(r, counts(List.of(r.id())).getOrDefault(r.id(), 0));
    }

    private static MatchRequestDto dto(Row r, int matchCount) {
        DistanceKmDto distance = null;
        for (DistanceKmDto d : DistanceKmDto.values()) {
            if (d.getValue() == r.distanceKm()) {
                distance = d;
            }
        }
        List<DayHoursDto> hoursByDay = new ArrayList<>();
        r.hoursByDay().forEach((day, hours) -> hoursByDay.add(new DayHoursDto(day, hours)));
        return new MatchRequestDto(
                r.id(),
                MatchRequestStatusDto.fromValue(r.status()),
                r.sportId(),
                r.level(),
                r.cityId(),
                distance,
                r.nearLat() == null ? null : new PointDto(r.nearLat(), r.nearLng()),
                r.days(),
                r.perDay(),
                r.timeWindowIds().stream().map(TimeWindowIdDto::fromValue).toList(),
                hoursByDay,
                r.open() ? matchCount : 0,
                OffsetDateTime.ofInstant(r.createdAt(), ZoneOffset.UTC),
                OffsetDateTime.ofInstant(r.updatedAt(), ZoneOffset.UTC));
    }
}
