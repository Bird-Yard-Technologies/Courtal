package app.courtal.management;

import app.courtal.management.CalendarEventHandler.Answer;
import app.courtal.management.CalendarEventHandler.CalendarEvent;
import app.courtal.management.CalendarEventHandler.Result;
import app.courtal.management.CalendarStore.Booking;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Hands the saved calendar events to the bot, or to the player's notifications for a booking made in the app, a few
 * seconds after the change (COURTAL-244). An event is marked delivered once it was taken, so a restart in between
 * delivers it later. One the player cannot be told of, or that fails three times, is for the staff to call about
 * ({@link PlayersToCall}, COURTAL-281).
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
    /** How long a move waits, so one corrected at once is one message (COURTAL-410). */
    private final Duration movesAfter;

    CalendarEventDispatcher(
            JdbcTemplate jdbc,
            CalendarStore store,
            CalendarEventHandler handler,
            AppBookingNotifications app,
            TransactionTemplate transactions,
            Clock clock,
            @Value("${courtal.management.moves-after:30s}") Duration movesAfter) {
        this.jdbc = jdbc;
        this.store = store;
        this.handler = handler;
        this.app = app;
        this.transactions = transactions;
        this.clock = clock;
        this.movesAfter = movesAfter;
    }

    /** Each event by itself, so what Meta says about one a moment later finds its message id saved. */
    @Scheduled(fixedDelayString = "${courtal.management.events-every:5s}")
    public void dispatch() {
        List<UUID> waiting = jdbc.queryForList("""
                SELECT id FROM calendar_events
                WHERE delivered_at IS NULL AND attempts < ?
                  AND (type <> 'booking_moved' OR created_at <= now() - make_interval(secs => ?))
                ORDER BY created_at
                LIMIT 50
                """, UUID.class, MAX_ATTEMPTS, (double) movesAfter.toSeconds());
        for (UUID id : waiting) {
            try {
                transactions.executeWithoutResult(status -> {
                    boolean mine = !jdbc.queryForList("""
                                SELECT id FROM calendar_events WHERE id = ? AND delivered_at IS NULL AND attempts < ?
                                FOR UPDATE SKIP LOCKED
                                """, UUID.class, id, MAX_ATTEMPTS)
                            .isEmpty();
                    if (mine) {
                        deliver(id);
                    }
                });
            } catch (RuntimeException e) {
                // Counted, so one that keeps failing neither repeats for ever nor holds up the others.
                log.error("Calendar event {} could not be handled", id, e);
                giveUpAfterTheLast(id);
            }
        }
    }

    private void deliver(UUID id) {
        CalendarEvent event = jdbc.queryForObject(
                """
                SELECT id, booking_id, type, previous_court_name, previous_starts_at, previous_ends_at,
                       previous_price_ron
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
                                : rs.getTimestamp("previous_ends_at").toInstant(),
                        (Integer) rs.getObject("previous_price_ron")),
                id);
        if (event.type().equals("booking_moved") && cancelWaits(event.booking().id())) {
            // The message about the cancel needs to know of it: next time.
            return;
        }
        event = asTheyKnowIt(event);
        if (nothingToSay(event)) {
            jdbc.update(
                    "UPDATE calendar_events SET delivered_at = ?, attempts = attempts + 1 WHERE id = ?",
                    Timestamp.from(clock.instant()),
                    id);
            return;
        }
        boolean onWhatsApp = PlayerBookings.WHATSAPP.equals(event.booking().source());
        Answer answer = new Answer(Result.NOT_POSSIBLE, null);
        if (onWhatsApp) {
            try {
                answer = handler.handle(event);
            } catch (RuntimeException e) {
                log.warn("Calendar event {} not delivered: {}", id, e.getClass().getSimpleName());
                answer = new Answer(Result.FAILED, null);
            }
            if (answer.result() == Result.FAILED && attempts(id) + 1 < MAX_ATTEMPTS) {
                jdbc.update("UPDATE calendar_events SET attempts = attempts + 1 WHERE id = ?", id);
                return;
            }
        }
        boolean told = answer.result() == Result.TOLD;
        // With a linked account they hear it in Courtal when WhatsApp cannot reach them.
        boolean inCourtal = app.handle(event, onWhatsApp && !told);
        Timestamp now = Timestamp.from(clock.instant());
        jdbc.update("""
                UPDATE calendar_events
                SET delivered_at = ?, attempts = attempts + 1, message_id = ?, not_told_at = ? WHERE id = ?
                """, now, answer.messageId(), onWhatsApp && !told && !inCourtal ? now : null, id);
    }

    private boolean cancelWaits(UUID bookingId) {
        return !jdbc.queryForList("""
                        SELECT id FROM calendar_events
                        WHERE booking_id = ? AND type = 'booking_cancelled' AND delivered_at IS NULL AND attempts < ?
                        """, UUID.class, bookingId, MAX_ATTEMPTS).isEmpty();
    }

    /** A booking moved and cancelled before the player heard of the move is cancelled at the hour they know. */
    private CalendarEvent asTheyKnowIt(CalendarEvent e) {
        if (!e.type().equals("booking_cancelled")) {
            return e;
        }
        Booking b = e.booking();
        return jdbc
                .query(
                        """
                        SELECT previous_court_name, previous_starts_at, previous_ends_at FROM calendar_events
                        WHERE booking_id = ? AND type = 'booking_moved' AND delivered_at IS NULL
                        ORDER BY created_at LIMIT 1
                        """,
                        (rs, i) -> new CalendarEvent(
                                e.id(),
                                e.type(),
                                b.at(
                                        rs.getString("previous_court_name"),
                                        rs.getTimestamp("previous_starts_at").toInstant(),
                                        rs.getTimestamp("previous_ends_at").toInstant()),
                                null,
                                null,
                                null,
                                null),
                        b.id())
                .stream()
                .findFirst()
                .orElse(e);
    }

    /**
     * A move taken back before the player heard of it, or of a booking cancelled since, which they hear by itself; or a
     * booking cancelled once it is over.
     */
    private boolean nothingToSay(CalendarEvent e) {
        if (e.type().equals("booking_cancelled")) {
            return !e.booking().endsAt().isAfter(clock.instant());
        }
        return e.type().equals("booking_moved")
                && (e.booking().status().equals("cancelled")
                        || e.booking().courtName().equals(e.previousCourtName())
                                && e.booking().startsAt().equals(e.previousStartsAt())
                                && e.booking().endsAt().equals(e.previousEndsAt()));
    }

    private void giveUpAfterTheLast(UUID id) {
        jdbc.update("""
                UPDATE calendar_events e
                SET attempts = e.attempts + 1,
                    not_told_at = CASE WHEN e.attempts + 1 >= ? AND b.source = 'whatsapp' THEN ?::timestamptz END
                FROM court_bookings b WHERE b.id = e.booking_id AND e.id = ?
                """, MAX_ATTEMPTS, Timestamp.from(clock.instant()), id);
    }

    private int attempts(UUID id) {
        Integer n = jdbc.queryForObject("SELECT attempts FROM calendar_events WHERE id = ?", Integer.class, id);
        return n == null ? 0 : n;
    }
}
