package app.courtal.safety;

import app.courtal.api.model.BlockedPlayerDto;
import app.courtal.api.model.BlockedPlayersPageDto;
import app.courtal.common.PageCursor;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.text.Initials;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Blocking a player (decision D29, Q2). The blocked player cannot ask to join or join from the link any game the
 * blocker organises, and to them those games do not exist; and neither of the two sees the other's open games or is
 * matched to them. What already happened stays: a game both are in, a request the blocked player already sent, their
 * chat. The blocker's own requests to the blocked player are taken back (COURTAL-384). The blocked player is never
 * told, and only the blocker sees the block.
 */
@Service
public class Blocks {

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;
    private final ApplicationEventPublisher events;

    Blocks(NamedParameterJdbcTemplate jdbc, Clock clock, ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.events = events;
    }

    /** {@code blocker} blocked {@code blocked}. Heard in the same transaction. */
    public record PlayerBlocked(UUID blocker, UUID blocked) {}

    /**
     * SQL that is true when either of the two people blocked the other. Both arguments are SQL expressions for user
     * ids, for example {@code eitherWay("g.organiser_id", ":viewer")}.
     */
    public static String eitherWay(String a, String b) {
        return "EXISTS (SELECT 1 FROM blocks blk WHERE (blk.blocker_id = " + a + " AND blk.blocked_id = " + b + ")"
                + " OR (blk.blocker_id = " + b + " AND blk.blocked_id = " + a + "))";
    }

    /** Whether {@code blocker} blocked {@code blocked}. False when either is unknown, such as a deleted organiser. */
    @Transactional(readOnly = true)
    public boolean has(UUID blocker, UUID blocked) {
        if (blocker == null || blocked == null) {
            return false;
        }
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM blocks WHERE blocker_id = :blocker AND blocked_id = :blocked)",
                Map.of("blocker", blocker, "blocked", blocked),
                Boolean.class));
    }

    /** Blocking twice is fine: the block keeps the time it was first made. */
    @Transactional
    public BlockedPlayerDto block(UUID me, UUID userId) {
        if (me.equals(userId)) {
            throw ProblemHandler.fieldProblem("userId", "You cannot block yourself.");
        }
        if (!exists(userId)) {
            throw playerNotFound();
        }
        jdbc.update(
                "INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (:me, :user, :now)"
                        + " ON CONFLICT (blocker_id, blocked_id) DO NOTHING",
                new MapSqlParameterSource()
                        .addValue("me", me)
                        .addValue("user", userId)
                        .addValue("now", Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MICROS))));
        events.publishEvent(new PlayerBlocked(me, userId));
        return jdbc.query(
                        SELECT + " WHERE b.blocker_id = :me AND b.blocked_id = :user",
                        Map.of("me", me, "user", userId),
                        Blocks::row)
                .getFirst();
    }

    /** Unblocking someone who is not blocked is fine. */
    @Transactional
    public void unblock(UUID me, UUID userId) {
        jdbc.update(
                "DELETE FROM blocks WHERE blocker_id = :me AND blocked_id = :user", Map.of("me", me, "user", userId));
    }

    /** The blocked list in Profile settings: newest first, by first name and initial only. */
    @Transactional(readOnly = true)
    public BlockedPlayersPageDto list(UUID me, String cursor, int limit) {
        PageCursor after = PageCursor.decode(cursor);
        MapSqlParameterSource p = new MapSqlParameterSource().addValue("me", me).addValue("limit", limit + 1);
        String sql = SELECT + " WHERE b.blocker_id = :me";
        if (after != null) {
            sql += " AND (b.created_at, b.blocked_id) < (:afterAt, :afterId)";
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        sql += " ORDER BY b.created_at DESC, b.blocked_id DESC LIMIT :limit";
        List<BlockedPlayerDto> rows = jdbc.query(sql, p, Blocks::row);
        boolean more = rows.size() > limit;
        List<BlockedPlayerDto> page = more ? rows.subList(0, limit) : rows;
        String next = more
                ? new PageCursor(
                                page.getLast().getBlockedAt().toInstant(),
                                page.getLast().getUserId())
                        .encode()
                : null;
        return new BlockedPlayersPageDto(page, next);
    }

    private static final String SELECT =
            "SELECT b.blocked_id, b.created_at, u.first_name FROM blocks b JOIN users u ON u.id = b.blocked_id";

    private static BlockedPlayerDto row(ResultSet rs, int i) throws SQLException {
        String first = rs.getString("first_name");
        return new BlockedPlayerDto(
                rs.getObject("blocked_id", UUID.class),
                first,
                Initials.of(first),
                rs.getTimestamp("created_at").toInstant().atOffset(ZoneOffset.UTC));
    }

    private boolean exists(UUID userId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM users WHERE id = :id)", Map.of("id", userId), Boolean.class));
    }

    static ApiException playerNotFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND, "player-not-found", "Player not found", "This player does not exist.");
    }
}
