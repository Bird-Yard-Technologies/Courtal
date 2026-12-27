package app.courtal.management;

import app.courtal.management.CalendarEventHandler.CalendarEvent;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Hands the saved calendar events to the bot, or to the player's notifications for a booking made in the app, a few seconds after the change (COURTAL-244). An event is marked
 * delivered once it was taken, so a restart in between delivers it later, and never twice. An event that fails
 * three times is left, with its attempts counted.
 */
@Component
public class CalendarEventDispatcher {

    private static final Logger log = LoggerFactory.getLogger(CalendarEventDispatcher.class);
    static final int MAX_ATTEMPTS = 3;

    private final JdbcTemplate jdbc;
    private final CalendarStore store;
    private final CalendarEventHandler handler;
    private final AppBookingNotifications app;
    private final TransactionTemplate transactions;
    private final Clock clock;

    CalendarEventDispatcher(
            JdbcTemplate jdbc,
            CalendarStore store,
            CalendarEventHandler handler,
            AppBookingNotifications app,
            TransactionTemplate transactions,
            Clock clock) {
        this.jdbc = jdbc;
        this.store = store;
        this.handler = handler;
        this.app = app;
        this.transactions = transactions;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${courtal.management.events-every:5s}")
    public void dispatch() {
        transactions.executeWithoutResult(status -> {
            List<UUID> waiting = jdbc.queryForList("""
                    SELECT id FROM calendar_events
                    WHERE delivered_at IS NULL AND attempts < ?
                    ORDER BY created_at
                    LIMIT 50
                    FOR UPDATE SKIP LOCKED
                    """, UUID.class, MAX_ATTEMPTS);
            for (UUID id : waiting) {
                deliver(id);
            }
        });
    }

    private void deliver(UUID id) {
        CalendarEvent event = jdbc.queryForObject(
                """
                SELECT id, booking_id, type, previous_court_name, previous_starts_at, previous_ends_at
                FROM calendar_events WHERE id = ?
                """,
                (rs, i) -> new CalendarEvent(
                        rs.getObject("id", UUID.class),
                        rs.getString("type"),
                        store.booking(rs.getObject("booking_id", UUID.class)).orElseThrow(),
                        rs.getString("previous_court_name"),
                        rs.getTimestamp("previous_starts_at") == null
                                ? null
                                : rs.getTimestamp("previous_starts_at").toInstant(),
                        rs.getTimestamp("previous_ends_at") == null
                                ? null
                                : rs.getTimestamp("previous_ends_at").toInstant()),
                id);
        try {
            if (PlayerBookings.APP.equals(event.booking().source())) {
                app.handle(event);
            } else {
                handler.handle(event);
            }
            jdbc.update(
                    "UPDATE calendar_events SET delivered_at = ?, attempts = attempts + 1 WHERE id = ?",
                    Timestamp.from(clock.instant()),
                    id);
        } catch (RuntimeException e) {
            log.warn("Calendar event {} not delivered: {}", id, e.getClass().getSimpleName());
            jdbc.update("UPDATE calendar_events SET attempts = attempts + 1 WHERE id = ?", id);
        }
    }
}
