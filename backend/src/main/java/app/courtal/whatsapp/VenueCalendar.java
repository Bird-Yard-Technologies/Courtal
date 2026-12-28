package app.courtal.whatsapp;

import app.courtal.management.SameTime;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * What the bot needs from the venue calendar, the one place bookings are kept (decisions D30, D31). {@link InAppCalendar}
 * is the calendar inside the app; the tests also have a small one in memory.
 */
interface VenueCalendar {

    /** {@code phone} is the venue's own booking number from Courtal's list, or {@code null}. */
    record Venue(UUID id, String slug, String name, String phone, List<Court> courts, Rules rules) {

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

    /**
     * What a player gets for a free time: the first free court, and the price of the whole booking in lei, or 0 when
     * the venue set none. {@code memberUntil} is the last day of their membership when the price is a member's. {@code
     * membershipEnds} is its last day when theirs is over by then, and {@code membershipStarts} its first day when it
     * has not begun by then, so that they pay more.
     */
    record Quote(
            String courtName,
            int priceRon,
            LocalDate memberUntil,
            LocalDate membershipEnds,
            LocalDate membershipStarts) {

        Quote(String courtName, int priceRon, LocalDate memberUntil, LocalDate membershipEnds) {
            this(courtName, priceRon, memberUntil, membershipEnds, null);
        }

        Quote(String courtName, int priceRon, LocalDate memberUntil) {
            this(courtName, priceRon, memberUntil, null);
        }
    }

    record Booking(
            UUID id,
            UUID venueId,
            String courtName,
            String sportId,
            Instant startsAt,
            Instant endsAt,
            String status,
            String customerName,
            String customerPhone,
            int priceRon,
            boolean member,
            boolean paid) {}

    /** {@code priceRon} is what the player was told, so that another price is refused; {@code null} if nothing was. */
    record NewBooking(
            String sportId,
            Instant startsAt,
            int lengthMinutes,
            String customerName,
            String customerPhone,
            Integer priceRon) {

        NewBooking(String sportId, Instant startsAt, int lengthMinutes, String customerName, String customerPhone) {
            this(sportId, startsAt, lengthMinutes, customerName, customerPhone, null);
        }
    }

    /** A booking made or cancelled, or the calendar's reason why not ({@code slot-taken}, {@code price-changed}...). */
    record Outcome(Booking booking, String refusal) {

        static Outcome of(Booking booking) {
            return new Outcome(booking, null);
        }

        static Outcome refused(String refusal) {
            return new Outcome(null, refusal);
        }
    }

    /** What a player may ask about a venue. {@code address} and {@code about}, its own words, are null when not known. */
    record Info(String address, String about, List<CourtInfo> courts) {}

    /** {@code surface} and {@code indoor} are null when the venue did not say. {@code days} are a week. */
    record CourtInfo(
            String name,
            List<String> sportIds,
            String surface,
            Boolean indoor,
            List<DayInfo> days,
            List<PriceInfo> prices) {}

    /** When it is open: "08:00-22:00". With no hours it is closed, for {@code reason} when the venue gave one. */
    record DayInfo(LocalDate day, List<String> hours, String reason) {}

    /** What an hour costs on the first of the days, extras such as floodlights included. */
    record PriceInfo(String hours, int perHourRon, int memberPerHourRon) {}

    /** Thrown when the calendar cannot be reached or answers something unexpected. */
    class Unavailable extends RuntimeException {

        Unavailable(String message) {
            super(message);
        }
    }

    /** What the player already has at that time, only to tell them (COURTAL-421). */
    default List<SameTime.Plan> sameTime(String phone, Instant from, Instant to) {
        return List.of();
    }

    Optional<Venue> venueBySlug(String slug);

    /** At most 10 venues whose name contains the text. */
    List<Venue> searchVenues(String text);

    /** The names of all venues that take this player's bookings, at most 500. */
    List<VenueNames.Name> names();

    /**
     * A venue in Courtal's list that this player cannot book through the calendar, with how people book there.
     * {@code address}, {@code phone} and {@code bookingUrl}, its own page for booking, are null when not known.
     */
    record Listed(
            String id,
            String name,
            String shortName,
            List<String> sportIds,
            String howEn,
            String howRo,
            String address,
            String phone,
            String cityId,
            String bookingUrl) {

        String how(boolean romanian) {
            return romanian ? howRo : howEn;
        }
    }

    /** A city of Romania. */
    record City(String id, String nameEn, String nameRo) {

        String name(boolean romanian) {
            return romanian ? nameRo : nameEn;
        }
    }

    /** The cities with a venue in Courtal, those with the most first. */
    default List<City> cities() {
        return List.of();
    }

    /** The city of the place that was named, a village near it too; also one without venues. */
    default Optional<City> city(String said) {
        return Optional.empty();
    }

    /** The city a location is in or belongs to; empty outside Romania. */
    default Optional<City> cityAt(double lat, double lng) {
        return Optional.empty();
    }

    /** The city id of the venues of {@link #names}; the demo venue has none and is offered in every city. */
    default Map<UUID, String> cityIds() {
        return Map.of();
    }

    /** All venues in Courtal's list that {@link #names} does not have. */
    default List<Listed> listed() {
        return List.of();
    }

    Optional<Venue> venue(UUID id);

    /** The venue of a booking that was already made, also when it takes no new ones here any more (COURTAL-370). */
    default Optional<Venue> venueOf(Booking b) {
        return venue(b.venueId());
    }

    /** A venue of Courtal's list by its link's word, when it takes no bookings here. */
    default Optional<Venue> notHere(String slug) {
        return Optional.empty();
    }

    /** Whether a court for this sport opens on that day at all, however booked it is. */
    default boolean open(UUID venueId, String sportId, LocalDate day) {
        return info(venueId, day).courts().stream()
                .filter(c -> c.sportIds().contains(sportId))
                .flatMap(c -> c.days().stream())
                .anyMatch(d -> d.day().equals(day) && !d.hours().isEmpty());
    }

    /** Whether a booking can start then, if a court is free. */
    boolean canStart(UUID venueId, String sportId, int lengthMinutes, Instant startsAt);

    List<Slot> availability(UUID venueId, LocalDate day, String sportId, int lengthMinutes);

    /** The court and price of one of {@link #availability}'s times, for the player with this phone number. */
    Quote quote(UUID venueId, Slot slot, int lengthMinutes, String phone);

    /** The hours of the week from {@code day} on, the prices of that day, and what else is known about a venue. */
    Info info(UUID venueId, LocalDate day);

    Outcome book(UUID venueId, NewBooking booking, UUID idempotencyKey);

    /** The upcoming bookings for a phone number in E.164, soonest first. */
    List<Booking> upcoming(String phone);

    Outcome cancel(UUID bookingId);

    /** The booking made with this key, whatever became of it. */
    default Optional<Booking> bookedWith(UUID idempotencyKey) {
        return Optional.empty();
    }

    /**
     * Moves a booking of the player with this number to another time at its venue. The old time is given up only when
     * the new one is theirs: here by booking first and cancelling then.
     */
    default Outcome move(
            Booking old, Instant startsAt, int lengthMinutes, String phone, Integer priceRon, UUID idempotencyKey) {
        Outcome made = book(
                old.venueId(),
                new NewBooking(old.sportId(), startsAt, lengthMinutes, old.customerName(), phone, priceRon),
                idempotencyKey);
        if (made.booking() == null) {
            return made;
        }
        Outcome cancelled = cancel(old.id());
        if (cancelled.booking() == null) {
            cancel(made.booking().id());
            return cancelled;
        }
        return made;
    }

    /** The times on a day the player's booking can move to, at the same length and with its own time free for it. */
    default List<Slot> timesToMoveTo(Booking old, LocalDate day) {
        int length =
                (int) java.time.Duration.between(old.startsAt(), old.endsAt()).toMinutes();
        return availability(old.venueId(), day, old.sportId(), length).stream()
                .filter(s -> !s.startsAt().equals(old.startsAt()))
                .toList();
    }

    /** What a move would cost, or the calendar's reason why not; both {@code null} when that time is not free. */
    record MovePrice(Integer priceRon, String refusal) {}

    /** What moving the player's booking to this time would cost. Moves nothing. */
    default MovePrice movePrice(Booking old, Instant startsAt, int lengthMinutes) {
        throw new UnsupportedOperationException();
    }

    /**
     * The same calendar for a signed-in player: the venues that take bookings in the app, and the player's bookings
     * and prices by their account. The phone numbers given to it are not used.
     */
    default VenueCalendar forAccount(UUID userId) {
        throw new UnsupportedOperationException();
    }
}
