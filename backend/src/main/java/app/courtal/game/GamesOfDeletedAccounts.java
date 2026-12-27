package app.courtal.game;

import app.courtal.user.AccountDeleting;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Cancels the coming games of an organiser who deletes their account, and tells the players, as cancelling them by
 * hand does (COURTAL-363): nobody else could change or cancel them. A game that has started is left to end. Their
 * courts are cancelled with the person's other bookings, also when it is too late for the person to cancel them.
 */
@Component
class GamesOfDeletedAccounts {

    private final JdbcTemplate jdbc;
    private final GameService games;
    private final Clock clock;

    GamesOfDeletedAccounts(JdbcTemplate jdbc, GameService games, Clock clock) {
        this.jdbc = jdbc;
        this.games = games;
        this.clock = clock;
    }

    @EventListener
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
    }
}
