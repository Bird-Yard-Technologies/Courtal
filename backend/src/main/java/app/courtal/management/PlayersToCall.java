package app.courtal.management;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Players who do not know that the venue moved or cancelled their booking (COURTAL-281), for the staff to call: only a
 * booking's last change counts, until the time it was or is now has passed, or the staff say they called.
 */
@Component
public class PlayersToCall {

    public record ToCall(
            UUID bookingId, String change, String name, String phone, String courtName, Instant startsAt) {}

    private final JdbcTemplate jdbc;
    private final Clock clock;

    PlayersToCall(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public List<ToCall> of(UUID venueId) {
        return jdbc.query(
                """
                SELECT b.id, e.type, b.customer_name, b.customer_phone, c.name AS court_name, b.starts_at
                FROM calendar_events e
                JOIN court_bookings b ON b.id = e.booking_id
                JOIN managed_courts c ON c.id = b.court_id
                WHERE b.venue_id = ? AND e.not_told_at IS NOT NULL AND e.called_at IS NULL
                  AND b.customer_phone IS NOT NULL AND b.cancelled_by IS DISTINCT FROM 'customer'
                  AND greatest(b.ends_at, e.previous_ends_at) > ?
                  AND NOT EXISTS (SELECT 1 FROM calendar_events later
                                  WHERE later.booking_id = e.booking_id AND later.created_at > e.created_at)
                ORDER BY b.starts_at, b.id
                """,
                (rs, i) -> new ToCall(
                        rs.getObject("id", UUID.class),
                        rs.getString("type").equals("booking_moved") ? "moved" : "cancelled",
                        rs.getString("customer_name"),
                        rs.getString("customer_phone"),
                        rs.getString("court_name"),
                        rs.getTimestamp("starts_at").toInstant()),
                venueId,
                Timestamp.from(clock.instant()));
    }

    /** The staff told the player themselves. */
    public void called(UUID venueId, UUID bookingId) {
        jdbc.update("""
                UPDATE calendar_events e SET called_at = ? FROM court_bookings b
                WHERE b.id = e.booking_id AND b.venue_id = ? AND b.id = ?
                  AND e.not_told_at IS NOT NULL AND e.called_at IS NULL
                """, Timestamp.from(clock.instant()), venueId, bookingId);
    }

    /** Meta took this message and could not deliver it. Any other message's id changes nothing. */
    public void notDelivered(String messageId) {
        jdbc.update(
                "UPDATE calendar_events SET not_told_at = ? WHERE message_id = ? AND not_told_at IS NULL",
                Timestamp.from(clock.instant()),
                messageId);
    }
}
