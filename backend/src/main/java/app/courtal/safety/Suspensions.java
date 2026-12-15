package app.courtal.safety;

import app.courtal.api.model.SuspensionDto;
import app.courtal.auth.RefreshTokenService;
import app.courtal.common.error.ProblemHandler;
import app.courtal.game.GameService;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The team's suspensions (decision D29, Q2). A suspended account cannot sign in, its sessions end, and every game it
 * organises that has not started yet is cancelled through the usual cancel, so its players and requesters get the
 * usual {@code game_cancelled} notification. Its spots and requests in other people's games stay as they are.
 * Reinstating lets the person sign in again; the cancelled games stay cancelled.
 */
@Service
public class Suspensions {

    private final NamedParameterJdbcTemplate jdbc;
    private final RefreshTokenService refreshTokens;
    private final GameService games;
    private final Team team;
    private final Clock clock;

    Suspensions(
            NamedParameterJdbcTemplate jdbc,
            RefreshTokenService refreshTokens,
            GameService games,
            Team team,
            Clock clock) {
        this.jdbc = jdbc;
        this.refreshTokens = refreshTokens;
        this.games = games;
        this.team = team;
        this.clock = clock;
    }

    /** Suspending twice is fine: the first suspension and its note stay, and games are only cancelled once. */
    @Transactional
    public SuspensionDto suspend(UUID me, UUID userId, String note) {
        team.require(me, "Only the Courtal team can suspend accounts.");
        String clean = note == null ? "" : note.strip();
        if (clean.isEmpty()) {
            throw ProblemHandler.fieldProblem("note", "Say why, for the team's record.");
        }
        requireExists(userId);
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        jdbc.update(
                """
                INSERT INTO suspensions (user_id, note, suspended_by, suspended_at) VALUES (:user, :note, :me, :now)
                ON CONFLICT (user_id) DO NOTHING
                """,
                new MapSqlParameterSource()
                        .addValue("user", userId)
                        .addValue("note", clean)
                        .addValue("me", me)
                        .addValue("now", Timestamp.from(now)));
        Instant suspendedAt = jdbc.queryForObject(
                        "SELECT suspended_at FROM suspensions WHERE user_id = :user",
                        Map.of("user", userId),
                        Timestamp.class)
                .toInstant();

        // Every session ends: refresh tokens now, access tokens at their next use (TokenService).
        refreshTokens.revokeAll(userId);

        // Games that have not started: a start time still ahead, or "Find one later" with a day still to come.
        List<UUID> upcoming = jdbc.queryForList(
                """
                SELECT id FROM games
                WHERE organiser_id = :user AND status = 'scheduled'
                  AND (starts_at > :now
                       OR (starts_at IS NULL AND :today <= ANY (candidate_days)))
                ORDER BY starts_at NULLS LAST, id
                """,
                new MapSqlParameterSource()
                        .addValue("user", userId)
                        .addValue("now", Timestamp.from(now))
                        .addValue("today", Date.valueOf(LocalDate.now(clock.withZone(GameService.CLUJ)))),
                UUID.class);
        for (UUID gameId : upcoming) {
            games.cancel(userId, gameId);
        }
        return new SuspensionDto(userId, suspendedAt.atOffset(ZoneOffset.UTC), upcoming.size());
    }

    /** Lifting a suspension that is not there is fine. */
    @Transactional
    public void reinstate(UUID me, UUID userId) {
        team.require(me, "Only the Courtal team can reinstate accounts.");
        requireExists(userId);
        jdbc.update("DELETE FROM suspensions WHERE user_id = :user", Map.of("user", userId));
    }

    private void requireExists(UUID userId) {
        Boolean exists = jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM users WHERE id = :id)", Map.of("id", userId), Boolean.class);
        if (!Boolean.TRUE.equals(exists)) {
            throw Blocks.playerNotFound();
        }
    }
}
