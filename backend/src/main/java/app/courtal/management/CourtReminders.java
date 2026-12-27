package app.courtal.management;

import app.courtal.management.BookingReminderMessages.Outcome;
import app.courtal.management.BookingReminderMessages.Reminder;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.Venue;
import app.courtal.notification.CourtReminderTimes;
import app.courtal.notification.CourtReminderTimes.Due;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Reminds players of the courts they booked (COURTAL-280, decision D35), at {@link CourtReminderTimes}: on WhatsApp when
 * they booked there or linked their number, otherwise in Courtal, never both. Someone with an account whom WhatsApp cannot
 * reach hears it in Courtal. Bookings the staff took for somebody without an account are not reminded.
 *
 * <p>Each reminder is claimed in {@code court_booking_reminders} before it goes out, for the booking's start: a moved
 * booking gets the reminders of its new time, and a restart sends none twice.
 */
@Component
public class CourtReminders {

    private static final Logger log = LoggerFactory.getLogger(CourtReminders.class);
    static final int MAX_ATTEMPTS = 3;

    /**
     * @param account the player's account, or {@code null}
     * @param number the WhatsApp number to write to, or {@code null}
     */
    private record Coming(
            UUID bookingId, Instant startsAt, Instant timeSetAt, UUID account, String language, String number) {}

    private final JdbcTemplate jdbc;
    private final CalendarStore store;
    private final BookingReminderMessages whatsapp;
    private final AppBookingNotifications app;
    private final TransactionTemplate transactions;
    private final Clock clock;

    CourtReminders(
            JdbcTemplate jdbc,
            CalendarStore store,
            BookingReminderMessages whatsapp,
            AppBookingNotifications app,
            TransactionTemplate transactions,
            Clock clock) {
        this.jdbc = jdbc;
        this.store = store;
        this.whatsapp = whatsapp;
        this.app = app;
        this.transactions = transactions;
        this.clock = clock;
    }

    @Scheduled(
            fixedDelayString = "${courtal.notifications.remind-every:1m}",
            initialDelayString = "${courtal.notifications.remind-every:1m}")
    void run() {
        try {
            int sent = sendDue(clock.instant());
            if (sent > 0) {
                log.info("Sent {} court reminders", sent);
            }
        } catch (RuntimeException e) {
            log.warn("Sending court reminders failed: {}", e.getClass().getSimpleName());
        }
    }

    /** Sends the reminders due at {@code now}; returns how many went out. */
    public int sendDue(Instant now) {
        List<Coming> coming = jdbc.query(
                """
                SELECT b.id, b.starts_at, b.time_set_at, u.id AS account, u.language,
                       CASE WHEN mine.phone IS NOT NULL THEN '+' || mine.phone
                            WHEN b.source = 'whatsapp' THEN b.customer_phone END AS number
                FROM court_bookings b
                LEFT JOIN whatsapp_links l ON b.user_id IS NULL AND '+' || l.phone = b.customer_phone
                LEFT JOIN users u ON u.id = coalesce(b.user_id, l.user_id)
                LEFT JOIN whatsapp_links mine ON mine.user_id = u.id
                WHERE b.kind = 'booking' AND b.status = 'confirmed' AND b.starts_at > ? AND b.starts_at <= ?
                  AND (u.id IS NOT NULL OR b.source = 'whatsapp' AND b.customer_phone IS NOT NULL)
                ORDER BY b.starts_at
                """,
                (rs, i) -> new Coming(
                        rs.getObject("id", UUID.class),
                        rs.getTimestamp("starts_at").toInstant(),
                        rs.getTimestamp("time_set_at").toInstant(),
                        rs.getObject("account", UUID.class),
                        rs.getString("language"),
                        rs.getString("number")),
                Timestamp.from(now),
                Timestamp.from(now.plus(CourtReminderTimes.LOOK_AHEAD)));
        int sent = 0;
        for (Coming c : coming) {
            Due due = CourtReminderTimes.due(c.startsAt(), now);
            if (due == null || c.timeSetAt().isAfter(due.at())) {
                continue;
            }
            try {
                if (c.number() == null ? inCourtal(c, due, now) : onWhatsApp(c, due, now)) {
                    sent++;
                }
            } catch (RuntimeException e) {
                log.warn(
                        "Court reminder for booking {} not sent: {}",
                        c.bookingId(),
                        e.getClass().getSimpleName());
            }
        }
        return sent;
    }

    private boolean inCourtal(Coming c, Due due, Instant now) {
        return Boolean.TRUE.equals(transactions.execute(status -> {
            if (claim(c, due) == 0) {
                return false;
            }
            app.remind(c.account(), booking(c), due.moment(), now);
            finish(c, due, "sent");
            return true;
        }));
    }

    private boolean onWhatsApp(Coming c, Due due, Instant now) {
        int attempt = claim(c, due);
        if (attempt == 0) {
            return false;
        }
        Booking b = booking(c);
        Venue v = store.venue(b.venueId()).orElseThrow();
        boolean canChange =
                v.whatsappEnabled() && PlayerBookings.changeUntil(v, b).isAfter(now);
        Outcome outcome = whatsapp.remind(c.number(), new Reminder(b, v, c.language(), canChange));
        if (outcome == Outcome.SENT) {
            finish(c, due, "sent");
            return true;
        }
        if (outcome == Outcome.FAILED && attempt < MAX_ATTEMPTS) {
            finish(c, due, "failed");
            return false;
        }
        if (c.account() == null) {
            finish(c, due, "skipped");
            log.info("Court reminder for booking {} skipped: WhatsApp could not take it", c.bookingId());
            return false;
        }
        transactions.executeWithoutResult(status -> {
            app.remind(c.account(), b, due.moment(), now);
            finish(c, due, "sent");
        });
        return true;
    }

    private Booking booking(Coming c) {
        return store.booking(c.bookingId()).orElseThrow();
    }

    /** Which attempt this is, or 0 when the reminder is somebody else's to send, or was sent. */
    private int claim(Coming c, Due due) {
        return jdbc
                .queryForList(
                        """
                        INSERT INTO court_booking_reminders AS r
                          (booking_id, moment, starts_at, state, attempts, updated_at)
                        VALUES (?, ?, ?, 'sending', 1, ?)
                        ON CONFLICT (booking_id, moment, starts_at) DO UPDATE
                          SET state = 'sending', attempts = r.attempts + 1, updated_at = EXCLUDED.updated_at
                          WHERE r.state = 'failed' AND r.attempts < ?
                        RETURNING attempts
                        """,
                        Integer.class,
                        c.bookingId(),
                        due.moment().name(),
                        Timestamp.from(c.startsAt()),
                        Timestamp.from(clock.instant()),
                        MAX_ATTEMPTS)
                .stream()
                .findFirst()
                .orElse(0);
    }

    private void finish(Coming c, Due due, String state) {
        jdbc.update(
                """
                UPDATE court_booking_reminders SET state = ?, updated_at = ?
                WHERE booking_id = ? AND moment = ? AND starts_at = ?
                """,
                state,
                Timestamp.from(clock.instant()),
                c.bookingId(),
                due.moment().name(),
                Timestamp.from(c.startsAt()));
    }
}
