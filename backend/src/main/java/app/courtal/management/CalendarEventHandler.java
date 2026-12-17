package app.courtal.management;

import java.time.Instant;
import java.util.UUID;

/** Who hears about an admin's change to a WhatsApp booking: the bot (COURTAL-244). */
public interface CalendarEventHandler {

    /** An event: {@code booking_cancelled} or {@code booking_moved}, with where and when it was before a move. */
    record CalendarEvent(
            UUID id,
            String type,
            CalendarStore.Booking booking,
            String previousCourtName,
            Instant previousStartsAt,
            Instant previousEndsAt) {}

    void handle(CalendarEvent event);
}
