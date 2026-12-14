package app.courtal.match;

import app.courtal.game.GameEvents;
import app.courtal.level.Levels;
import app.courtal.notification.NotificationTexts;
import app.courtal.notification.NotificationType;
import app.courtal.notification.Notifications;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Runs the matching again once a change is committed, and tells people about new matches (decision D7):
 *
 * <ul>
 *   <li>a game was created or changed: which requests does it fit now;
 *   <li>a spot freed up: the game may be a match someone could not act on before;
 *   <li>a game was cancelled or finished: it fits nothing;
 *   <li>a player's level changed: their open requests for that sport.
 * </ul>
 *
 * <p>Each match is announced once, with a {@code match_found} notification. A failure here is logged and never undoes
 * the change that caused it.
 */
@Component
class MatchingOnChanges {

    private static final Logger log = LoggerFactory.getLogger(MatchingOnChanges.class);

    private final Matching matching;
    private final Notifications notifications;
    private final NamedParameterJdbcTemplate jdbc;

    MatchingOnChanges(Matching matching, Notifications notifications, NamedParameterJdbcTemplate jdbc) {
        this.matching = matching;
        this.notifications = notifications;
        this.jdbc = jdbc;
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.GameCreated e) {
        safely(e, () -> changed(e.gameId()));
    }

    /** The series' next game is created by a scheduled job, outside a transaction of its own caller. */
    @TransactionalEventListener(fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.NextGameCreated e) {
        safely(e, () -> changed(e.gameId()));
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.GameEdited e) {
        safely(e, () -> changed(e.gameId()));
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.GameCancelled e) {
        safely(e, () -> matching.refreshGame(e.gameId()));
    }

    @TransactionalEventListener(fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.GameFinished e) {
        safely(e, () -> matching.refreshGame(e.gameId()));
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.PlayerLeft e) {
        safely(e, () -> announce(e.gameId()));
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.PlayerRemoved e) {
        safely(e, () -> announce(e.gameId()));
    }

    /** Their own action, so they are not told: the games that fit now are marked as seen. */
    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(Levels.LevelChanged e) {
        safely(e, () -> matching.refreshPlayer(e.userId(), e.sportId()).forEach(matching::markSeen));
    }

    private void changed(UUID gameId) {
        matching.refreshGame(gameId);
        announce(gameId);
    }

    private void announce(UUID gameId) {
        List<Matching.NewMatch> fresh = matching.announce(gameId);
        if (fresh.isEmpty()) {
            return;
        }
        Map<String, Object> titles = jdbc.queryForMap(
                "SELECT f.title_en, f.title_ro FROM games g"
                        + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id WHERE g.id = :id",
                Map.of("id", gameId));
        for (Matching.NewMatch match : fresh) {
            notifications.notify(
                    match.userId(),
                    NotificationType.match_found,
                    gameId,
                    null,
                    match.requestId().toString(),
                    (lang, n) -> NotificationTexts.matchFound(lang, n, (String)
                            titles.get(lang == app.courtal.user.Language.ro ? "title_ro" : "title_en")));
        }
    }

    private static void safely(Object event, Runnable work) {
        try {
            work.run();
        } catch (RuntimeException ex) {
            log.error("Could not run the matching after {}", event, ex);
        }
    }
}
