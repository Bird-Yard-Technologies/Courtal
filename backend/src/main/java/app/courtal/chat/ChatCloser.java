package app.courtal.chat;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Applies decision D6 every minute: a chat becomes read-only when its game ends (or is cancelled), and is deleted with
 * its messages one year after that. Each chat is closed by one statement, so several backends never close one twice.
 */
@Component
class ChatCloser {

    /** D6: how long a read-only chat is kept. */
    static final int KEEP_YEARS = 1;

    private static final Logger log = LoggerFactory.getLogger(ChatCloser.class);

    private final NamedParameterJdbcTemplate jdbc;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    ChatCloser(NamedParameterJdbcTemplate jdbc, ApplicationEventPublisher events, Clock clock) {
        this.jdbc = jdbc;
        this.events = events;
        this.clock = clock;
    }

    @Scheduled(
            fixedDelayString = "${courtal.chat.close-every:1m}",
            initialDelayString = "${courtal.chat.close-every:1m}")
    public void run() {
        try {
            closeDue();
            deleteExpired();
        } catch (RuntimeException ex) {
            log.error("Could not close or delete chats", ex);
        }
    }

    /**
     * Makes read-only every open chat whose game has ended, been cancelled or finished, and tells connected members.
     * The closing time is the game's end, so the year of D6 counts from there. Returns the chats closed.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public List<UUID> closeDue() {
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        List<UUID> closed = jdbc.queryForList("""
                UPDATE chats c
                SET closed_at = CASE
                    WHEN g.status = 'scheduled' THEN g.starts_at + make_interval(mins => g.length_minutes)
                    ELSE least(coalesce(g.cancelled_at, :now),
                               coalesce(g.starts_at + make_interval(mins => g.length_minutes), :now))
                    END
                FROM games g
                WHERE g.id = c.game_id AND c.closed_at IS NULL
                  AND (g.status <> 'scheduled' OR g.starts_at + make_interval(mins => g.length_minutes) <= :now)
                RETURNING c.id
                """, Map.of("now", Timestamp.from(now)), UUID.class);
        closed.forEach(id -> events.publishEvent(new ChatEvents.ChatClosed(id)));
        return closed;
    }

    /** D6: a year after it closed, a chat and its messages are deleted. Returns how many. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int deleteExpired() {
        Instant cutoff = clock.instant()
                .atZone(java.time.ZoneOffset.UTC)
                .minusYears(KEEP_YEARS)
                .toInstant();
        return jdbc.update("DELETE FROM chats WHERE closed_at < :cutoff", Map.of("cutoff", Timestamp.from(cutoff)));
    }

    @Configuration(proxyBeanMethods = false)
    @EnableScheduling
    static class Scheduling {}
}
