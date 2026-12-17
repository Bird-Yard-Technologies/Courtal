package app.courtal.whatsapp;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * What the bot needs from the venue calendar, the one place bookings are kept (decision D30). {@link RemoteCalendar}
 * calls the calendar at {@code management.courtal.ro} ({@code api/venue-calendar/openapi.yaml}); {@link DemoCalendar}
 * is a small one of our own for pitches before that calendar is ready.
 */
interface VenueCalendar {

    record Venue(UUID id, String slug, String name, List<Court> courts, Rules rules) {

        /** The sports of the venue's courts, in the order the courts list them. */
        List<String> sportIds() {
            return courts.stream()
                    .flatMap(c -> c.sportIds().stream())
                    .distinct()
                    .toList();
        }
    }

    record Court(UUID id, String name, List<String> sportIds) {}

    record Rules(
            String confirmation,
            int slotStepMinutes,
            List<Integer> lengthsMinutes,
            int minNoticeMinutes,
            int maxDaysAhead,
            int cancelNoticeMinutes) {}

    record Slot(Instant startsAt, Instant endsAt, List<UUID> courtIds) {}

    record Booking(
            UUID id,
            UUID venueId,
            String courtName,
            String sportId,
            Instant startsAt,
            Instant endsAt,
            String status,
            String customerName,
            String customerPhone) {}

    record NewBooking(String sportId, Instant startsAt, int lengthMinutes, String customerName, String customerPhone) {}

    /** A booking made or cancelled, or the calendar's reason why not ({@code slot-taken}, {@code too-soon}...). */
    record Outcome(Booking booking, String refusal) {

        static Outcome of(Booking booking) {
            return new Outcome(booking, null);
        }

        static Outcome refused(String refusal) {
            return new Outcome(null, refusal);
        }
    }

    /** Thrown when the calendar cannot be reached or answers something unexpected. */
    class Unavailable extends RuntimeException {

        Unavailable(String message) {
            super(message);
        }
    }

    Optional<Venue> venueBySlug(String slug);

    /** At most 10 venues whose name contains the text. */
    List<Venue> searchVenues(String text);

    Optional<Venue> venue(UUID id);

    List<Slot> availability(UUID venueId, LocalDate day, String sportId, int lengthMinutes);

    Outcome book(UUID venueId, NewBooking booking, UUID idempotencyKey);

    /** The upcoming bookings for a phone number in E.164, soonest first. */
    List<Booking> upcoming(String phone);

    Outcome cancel(UUID bookingId);
}
