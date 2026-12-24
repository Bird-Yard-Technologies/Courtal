package app.courtal.game;

import app.courtal.api.model.AttendanceDto;
import app.courtal.group.LateCancels;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Attendance (F5, COURTAL-155): whether each player came. From the game's start every player with a spot is
 * {@code came} until the organiser changes it, so only the changes are stored ({@code attendance_records}). A player
 * with a spot who leaves a group's game after the group's {@code lateAfter}, or a game outside a group less than its
 * {@code lateCancelHours} before the start (COURTAL-189), gets {@code late_cancel}, and stays on the organiser's list
 * as a late leaver. The organiser sets attendance from the start until 30 days after it
 * ({@link CostSplits#setAttendance}); a player sees only their own, in the game sheet.
 */
@Service
public class Attendances {

    /** How long after the start the organiser can still mark who came. */
    static final Duration OPEN_FOR = Duration.ofDays(30);

    private final NamedParameterJdbcTemplate jdbc;
    private final LateCancels lateCancels;
    private final Clock clock;

    Attendances(NamedParameterJdbcTemplate jdbc, LateCancels lateCancels, Clock clock) {
        this.jdbc = jdbc;
        this.lateCancels = lateCancels;
        this.clock = clock;
    }

    /** Attendance exists from the game's start. A cancelled game, or one without a time yet, has none. */
    static boolean started(GameStatus status, Instant startsAt, Instant now) {
        return status != GameStatus.cancelled && startsAt != null && !now.isBefore(startsAt);
    }

    /** The organiser can mark who came from the start until 30 days after it. */
    static boolean open(GameStatus status, Instant startsAt, Instant now) {
        return started(status, startsAt, now) && !now.isAfter(startsAt.plus(OPEN_FOR));
    }

    /**
     * A player with a spot just left (in the leaving transaction): if it is after the game's {@code lateAfter},
     * records a late cancel. Returns whether it did.
     */
    boolean recordLeave(Game game, Membership left) {
        Instant now = clock.instant();
        boolean late;
        if (game.getGroupId() == null) {
            // Outside a group: the organiser's own late time, if any (COURTAL-189).
            Instant from = game.lateCancelFrom();
            late = from != null && !now.isBefore(from);
        } else {
            late = game.getSignUpLateAfter() != null
                    ? !now.isBefore(game.getSignUpLateAfter())
                    : lateCancels.isLate(game.getGroupId(), game.getStartsAt(), now);
        }
        if (left.getRole() != MembershipRole.player || !late) {
            return false;
        }
        set(game.getId(), left.getId(), left.getUserId(), AttendanceDto.LATE_CANCEL);
        return true;
    }

    /** Stores the organiser's mark, or the backend's late cancel, for one membership. */
    void set(UUID gameId, UUID membershipId, UUID userId, AttendanceDto attendance) {
        jdbc.update(
                """
                INSERT INTO attendance_records (membership_id, game_id, user_id, attendance, updated_at)
                VALUES (:membership, :game, :user, :attendance, :now)
                ON CONFLICT (membership_id) DO UPDATE SET attendance = excluded.attendance, updated_at = excluded.updated_at
                """,
                new MapSqlParameterSource()
                        .addValue("membership", membershipId)
                        .addValue("game", gameId)
                        .addValue("user", userId)
                        .addValue("attendance", attendance.getValue())
                        .addValue("now", Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MICROS))));
    }

    /**
     * My own attendance in the game sheet: {@code null} before the start, for the organiser and for anyone who is not
     * a player. A late leaver sees their {@code late_cancel} (or what the organiser changed it to).
     */
    AttendanceDto mine(Game game, UUID viewer) {
        if (viewer == null
                || viewer.equals(game.getOrganiserId())
                || !started(game.getStatus(), game.getStartsAt(), clock.instant())) {
            return null;
        }
        List<Membership> mine = game.getMemberships().stream()
                .filter(m -> m.getRole() == MembershipRole.player && viewer.equals(m.getUserId()))
                .filter(m -> m.getStatus() == MembershipStatus.accepted || m.getStatus() == MembershipStatus.left)
                .toList();
        if (mine.isEmpty()) {
            return null;
        }
        Map<UUID, String> stored = stored(game.getId(), viewer);
        for (Membership m : mine) {
            if (m.getStatus() == MembershipStatus.accepted) {
                String value = stored.get(m.getId());
                return value == null ? AttendanceDto.CAME : AttendanceDto.fromValue(value);
            }
        }
        // No spot now: only a late leaver has attendance.
        return mine.stream()
                .map(m -> stored.get(m.getId()))
                .filter(Objects::nonNull)
                .map(AttendanceDto::fromValue)
                .findFirst()
                .orElse(null);
    }

    /**
     * The late leavers of a game: memberships that left after the late time and have no spot now, whose attendance is
     * still {@code late_cancel}: one the organiser excused is no longer late. Only the organiser and the player see them.
     */
    java.util.Set<UUID> lateLeavers(Game game) {
        List<UUID> left = game.getMemberships().stream()
                .filter(m -> m.getRole() == MembershipRole.player && m.getStatus() == MembershipStatus.left)
                .map(Membership::getId)
                .toList();
        if (left.isEmpty()) {
            return java.util.Set.of();
        }
        return new java.util.HashSet<>(jdbc.queryForList(
                "SELECT membership_id FROM attendance_records WHERE game_id = :game AND membership_id IN (:ids)"
                        + " AND attendance = 'late_cancel'",
                new MapSqlParameterSource().addValue("game", game.getId()).addValue("ids", left),
                UUID.class));
    }

    /** Whether I left this game late and have no spot in it now ({@code GameDetail.myLeftLate}). */
    boolean leftLate(Game game, UUID viewer, java.util.Set<UUID> lateLeavers) {
        if (viewer == null || lateLeavers.isEmpty()) {
            return false;
        }
        boolean inNow = game.getMemberships().stream().anyMatch(m -> m.isActive() && viewer.equals(m.getUserId()));
        return !inNow
                && game.getMemberships().stream()
                        .anyMatch(m -> lateLeavers.contains(m.getId()) && viewer.equals(m.getUserId()));
    }

    /** Someone who left late and is back in the same game did not cancel after all. */
    @EventListener
    void on(GameEvents.PlayerJoined e) {
        forgetLateLeave(e.gameId(), e.userId());
    }

    @EventListener
    void on(GameEvents.RequestAccepted e) {
        forgetLateLeave(e.gameId(), e.userId());
    }

    @EventListener
    void on(GameEvents.SpotGiven e) {
        forgetLateLeave(e.gameId(), e.userId());
    }

    private void forgetLateLeave(UUID gameId, UUID userId) {
        if (userId == null) {
            return;
        }
        jdbc.update("""
                DELETE FROM attendance_records a USING memberships m
                WHERE a.membership_id = m.id AND a.game_id = :game AND m.user_id = :user AND m.status <> 'accepted'
                """, Map.of("game", gameId, "user", userId));
    }

    private Map<UUID, String> stored(UUID gameId, UUID userId) {
        Map<UUID, String> found = new HashMap<>();
        jdbc.query(
                        """
                        SELECT a.membership_id, a.attendance FROM attendance_records a
                        JOIN memberships m ON m.id = a.membership_id
                        WHERE a.game_id = :game AND m.user_id = :user
                        """,
                        Map.of("game", gameId, "user", userId),
                        (rs, i) -> Map.entry(rs.getObject("membership_id", UUID.class), rs.getString("attendance")))
                .forEach(e -> found.put(e.getKey(), e.getValue()));
        return found;
    }
}
