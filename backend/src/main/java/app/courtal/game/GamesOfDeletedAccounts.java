package app.courtal.game;

import app.courtal.user.AccountDeleting;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Cancels the coming games of an organiser who deletes their account, and tells the players, as cancelling them by
 * hand does (COURTAL-363): nobody else could change or cancel them. A game that has started is left to end. Their
 * courts are cancelled with the person's other bookings, also when it is too late for the person to cancel them.
 *
 * <p>The coming games of others they leave, as by hand: the spot opens and the organiser is told (COURTAL-415).
 */
@Component
class GamesOfDeletedAccounts {

    private final JdbcTemplate jdbc;
    private final GameService games;
    private final RosterService roster;
    private final Clock clock;

    GamesOfDeletedAccounts(JdbcTemplate jdbc, GameService games, RosterService roster, Clock clock) {
        this.jdbc = jdbc;
        this.games = games;
        this.roster = roster;
        this.clock = clock;
    }

    /** Before their groups go. */
    @EventListener
    @Order(0)
    void on(AccountDeleting e) {
        Timestamp now = Timestamp.from(clock.instant());
        jdbc.update(
                "UPDATE game_series SET status = 'ended', updated_at = ? WHERE organiser_id = ? AND status <> 'ended'",
                now,
                e.userId());
        jdbc.queryForList("""
                        SELECT id FROM games
                        WHERE organiser_id = ? AND status = 'scheduled' AND (starts_at IS NULL OR starts_at > ?)
                        """, UUID.class, e.userId(), now).forEach(game -> games.cancel(e.userId(), game));
        jdbc.queryForList("""
                        SELECT DISTINCT g.id FROM games g JOIN memberships m ON m.game_id = g.id
                        WHERE m.user_id = ? AND m.status IN ('requested', 'accepted', 'signed_up', 'reserve')
                          AND g.organiser_id IS DISTINCT FROM m.user_id
                          AND g.status = 'scheduled' AND (g.starts_at IS NULL OR g.starts_at > ?)
                        """, UUID.class, e.userId(), now).forEach(game -> roster.leaveForGood(e.userId(), game));
    }
}
