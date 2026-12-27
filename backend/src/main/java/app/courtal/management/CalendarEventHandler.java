package app.courtal.management;

import java.time.Instant;
import java.util.UUID;

/** Who hears about an admin's change to a WhatsApp booking: the bot (COURTAL-244). */
public interface CalendarEventHandler {

    /** An event: {@code booking_cancelled}, {@code booking_restored} or {@code booking_moved}, with what it was before. */
    record CalendarEvent(
            UUID id,
            String type,
            CalendarStore.Booking booking,
            String previousCourtName,
            Instant previousStartsAt,
            Instant previousEndsAt,
            Integer previousPriceRon) {

        /** What it costs now, when the move changed that (COURTAL-371); {@code null} when it did not. */
        public Integer newPriceRon() {
            return previousPriceRon == null || previousPriceRon == booking.priceRon() ? null : booking.priceRon();
        }
    }

    enum Result {
        TOLD,
        /** It surely did not go out; it can be tried again. */
        FAILED,
        /** There is no way to write to the player now (COURTAL-281). */
        NOT_POSSIBLE
    }

    /** {@code messageId} is Meta's, so that a message it could not deliver after all is known; or {@code null}. */
    record Answer(Result result, String messageId) {}

    Answer handle(CalendarEvent event);
}
