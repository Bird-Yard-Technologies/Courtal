package app.courtal.management;

import app.courtal.management.CalendarStore.Booking;
import java.sql.Timestamp;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * An admin's change to a player's own booking, saved as an event in the same transaction as the change (COURTAL-244), so
 * the player hears it once it is done: on WhatsApp for one made there, in Courtal for one made in the app. Changes to bookings an admin added, or to a name or a payment, make
 * no event.
 */
@Component
public class BookingChanges {

    private final JdbcTemplate jdbc;

    BookingChanges(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** The court, the start or the length of a booking changed. */
    public void moved(Booking before, Booking after) {
        if (!forThePlayer(after)) {
            return;
        }
        // The player does not know of the last move yet: they hear one message, from what they know (COURTAL-410).
        boolean waiting = !jdbc.queryForList("""
                        SELECT id FROM calendar_events
                        WHERE booking_id = ? AND type = 'booking_moved' AND delivered_at IS NULL AND attempts = 0
                        FOR UPDATE
                        """, UUID.class, after.id())
                .isEmpty();
        if (waiting) {
            return;
        }
        jdbc.update(
                """
                INSERT INTO calendar_events (id, booking_id, type, previous_court_name, previous_starts_at,
                                             previous_ends_at, previous_price_ron)
                VALUES (?, ?, 'booking_moved', ?, ?, ?, ?)
                """,
                UUID.randomUUID(),
                after.id(),
                before.courtName(),
                Timestamp.from(before.startsAt()),
                Timestamp.from(before.endsAt()),
                before.priceRon());
    }

    /** The venue cancelled a booking. */
    public void cancelled(Booking booking) {
        if (!forThePlayer(booking)) {
            return;
        }
        jdbc.update(
                "INSERT INTO calendar_events (id, booking_id, type) VALUES (?, ?, 'booking_cancelled')",
                UUID.randomUUID(),
                booking.id());
    }

    /** The venue brought a cancelled booking back. */
    public void restored(Booking booking) {
        if (!forThePlayer(booking)) {
            return;
        }
        jdbc.update(
                "INSERT INTO calendar_events (id, booking_id, type) VALUES (?, ?, 'booking_restored')",
                UUID.randomUUID(),
                booking.id());
    }

    /** Whether someone has to hear it: the player who booked it, or the organiser of the game it is for. */
    private boolean forThePlayer(Booking b) {
        Integer games = jdbc.queryForObject(
                "SELECT count(*) FROM games WHERE court_booking_id = ? AND status = 'scheduled'",
                Integer.class,
                b.id());
        if (games != null && games > 0) {
            return true;
        }
        return PlayerBookings.WHATSAPP.equals(b.source()) ? b.customerPhone() != null : b.userId() != null;
    }
}
