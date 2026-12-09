package app.courtal.game;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Marks games as finished once their end time has passed, every minute, and announces each one with
 * {@link GameEvents.GameFinished} for badges (E8-S2). Cancelled games and games without a time stay as they are. Each
 * game is finished by one statement, so several backends never finish one twice.
 */
@Component
public class GameFinisher {

    private static final Logger log = LoggerFactory.getLogger(GameFinisher.class);

    private final NamedParameterJdbcTemplate jdbc;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    GameFinisher(NamedParameterJdbcTemplate jdbc, ApplicationEventPublisher events, Clock clock) {
        this.jdbc = jdbc;
        this.events = events;
        this.clock = clock;
    }

    @Scheduled(
            fixedDelayString = "${courtal.games.finish-every:1m}",
            initialDelayString = "${courtal.games.finish-every:1m}")
    public void run() {
        try {
            finishDue();
        } catch (RuntimeException ex) {
            log.error("Could not mark games as finished", ex);
        }
    }

    /** Returns the games finished now. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public List<UUID> finishDue() {
        Timestamp now = Timestamp.from(clock.instant());
        List<UUID> finished = jdbc.queryForList("""
                UPDATE games SET status = 'finished', updated_at = :now
                WHERE status = 'scheduled' AND starts_at IS NOT NULL
                  AND starts_at + length_minutes * interval '1 minute' <= :now
                RETURNING id
                """, Map.of("now", now), UUID.class);
        finished.forEach(id -> events.publishEvent(new GameEvents.GameFinished(id)));
        return finished;
    }
}
