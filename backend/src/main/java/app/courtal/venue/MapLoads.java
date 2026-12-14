package app.courtal.venue;

import app.courtal.api.model.MapLoadAllowanceDto;
import app.courtal.common.error.ApiException;
import java.sql.Date;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Counts Google Maps loads per person per day (COURTAL-131, D25). The count lives in the database, so it survives a
 * restart and is shared by every backend. A day is a calendar day in Europe/Bucharest.
 */
@Service
class MapLoads {

    static final ZoneId CLUJ = ZoneId.of("Europe/Bucharest");

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;
    private final int limit;

    MapLoads(
            NamedParameterJdbcTemplate jdbc,
            Clock clock,
            @Value("${courtal.maps.daily-loads-per-account:70}") int limit) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.limit = limit;
    }

    /** Counts one load, or refuses with 429 once today's are used up. Earlier days are deleted on the way. */
    @Transactional
    public MapLoadAllowanceDto count(UUID userId) {
        Instant now = clock.instant();
        LocalDate today = now.atZone(CLUJ).toLocalDate();
        Instant resetsAt = today.plusDays(1).atStartOfDay(CLUJ).toInstant();
        jdbc.update(
                "DELETE FROM map_loads WHERE day < :today", new MapSqlParameterSource("today", Date.valueOf(today)));
        // One statement, so two loads at the same moment cannot both take the last one.
        List<Integer> counted = jdbc.queryForList(
                """
                INSERT INTO map_loads (user_id, day, count) VALUES (:user, :today, 1)
                ON CONFLICT (user_id, day) DO UPDATE SET count = map_loads.count + 1
                    WHERE map_loads.count < :limit
                RETURNING count
                """,
                new MapSqlParameterSource()
                        .addValue("user", userId)
                        .addValue("today", Date.valueOf(today))
                        .addValue("limit", limit),
                Integer.class);
        if (counted.isEmpty() || limit < 1) {
            throw new ApiException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "map-limit-reached",
                    "Map limit reached",
                    "You have used today's map views. Search for a venue instead; the map is back tomorrow.",
                    Math.max(1, Duration.between(now, resetsAt).toSeconds()));
        }
        return new MapLoadAllowanceDto(limit, limit - counted.getFirst(), resetsAt.atOffset(ZoneOffset.UTC));
    }
}
