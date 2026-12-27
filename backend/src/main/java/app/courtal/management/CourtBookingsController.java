package app.courtal.management;

import app.courtal.api.CourtBookingsApi;
import app.courtal.api.model.CourtTimeDto;
import app.courtal.api.model.CourtTimesDto;
import app.courtal.api.model.MyCourtBookingDto;
import app.courtal.api.model.MyCourtBookingInputDto;
import app.courtal.api.model.MyCourtBookingMoveDto;
import app.courtal.api.model.MyCourtBookingsPageDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.PageCursor;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.Venue;
import app.courtal.management.CourtMembers.Member;
import app.courtal.management.PlayerBookings.Outcome;
import app.courtal.management.PlayerBookings.Player;
import app.courtal.management.PlayerBookings.Wanted;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.RestController;

/**
 * Booking a court in the app (COURTAL-274, decision D35), at the venues that let players do it. The rules are
 * {@link PlayerBookings}'. No answer says who holds a taken time, or gives a phone number, the player's own included.
 */
@RestController
class CourtBookingsController implements CourtBookingsApi {

    private final PlayerBookings bookings;
    private final CalendarStore store;
    private final CourtMembers members;
    private final LinkedPhones phones;
    private final JdbcTemplate jdbc;

    CourtBookingsController(
            PlayerBookings bookings,
            CalendarStore store,
            CourtMembers members,
            LinkedPhones phones,
            JdbcTemplate jdbc) {
        this.bookings = bookings;
        this.store = store;
        this.members = members;
        this.phones = phones;
        this.jdbc = jdbc;
    }

    @Override
    public ResponseEntity<CourtTimesDto> getCourtTimes(
            LocalDate day, String sportId, Integer lengthMinutes, String venueId, UUID moving) {
        UUID me = CurrentUser.id();
        String phone = phones.numberOf(me).orElse(null);
        Venue v = venue(venueId);
        if (store.courts(v.id(), true).stream().noneMatch(c -> c.sportIds().contains(sportId))) {
            throw ProblemHandler.fieldProblem("sportId", "This venue has no court for this sport.");
        }
        if (!v.lengthsMinutes().contains(lengthMinutes)) {
            throw ProblemHandler.fieldProblem("lengthMinutes", "This venue does not take bookings of this length.");
        }
        Booking own = moving == null
                ? null
                : bookings.mine(moving, me, phone)
                        .filter(b -> b.venueId().equals(v.id()))
                        .orElseThrow(CourtBookingsController::notFound);
        Optional<Member> member = members.on(
                v.id(), phone, day.atTime(12, 0).atZone(Availability.ZONE).toInstant());
        List<CourtTimeDto> times = bookings.times(v, day, sportId, lengthMinutes, member.isPresent(), own).stream()
                .map(t -> new CourtTimeDto(
                        t.startsAt().atOffset(ZoneOffset.UTC), t.endsAt().atOffset(ZoneOffset.UTC), t.priceRon()))
                .toList();
        return ResponseEntity.ok(new CourtTimesDto(
                day, sportId, lengthMinutes, member.map(Member::lastDay).orElse(null), times));
    }

    @Override
    public ResponseEntity<MyCourtBookingsPageDto> getMyCourtBookings(String when, String cursor, Integer limit) {
        UUID me = CurrentUser.id();
        PageCursor after = PageCursor.decode(cursor);
        List<Booking> found = bookings.mine(
                me,
                phones.numberOf(me).orElse(null),
                "upcoming".equals(when),
                after == null ? null : after.at(),
                after == null ? null : after.id(),
                limit + 1);
        List<Booking> page = found.size() > limit ? found.subList(0, limit) : found;
        String next = found.size() > limit
                ? new PageCursor(page.getLast().startsAt(), page.getLast().id()).encode()
                : null;
        Map<UUID, Venue> venues = new HashMap<>();
        return ResponseEntity.ok(new MyCourtBookingsPageDto(
                page.stream()
                        .map(b -> booking(
                                b,
                                venues.computeIfAbsent(
                                        b.venueId(), id -> store.venue(id).orElseThrow())))
                        .toList(),
                next));
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> bookCourt(MyCourtBookingInputDto in) {
        Venue v = venue(in.getVenueId());
        Outcome o = bookings.book(
                v.id(),
                player(CurrentUser.id()),
                new Wanted(in.getSportId(), in.getStartsAt().toInstant(), in.getLengthMinutes(), in.getPriceRon()),
                in.getIdempotencyKey());
        return ResponseEntity.status(HttpStatus.CREATED).body(done(o));
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> getMyCourtBooking(UUID bookingId) {
        return ResponseEntity.ok(booking(own(bookingId)));
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> moveMyCourtBooking(UUID bookingId, MyCourtBookingMoveDto in) {
        Booking b = own(bookingId);
        return ResponseEntity.ok(done(bookings.move(
                b,
                player(CurrentUser.id()),
                new Wanted(b.sportId(), in.getStartsAt().toInstant(), in.getLengthMinutes(), in.getPriceRon()))));
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> cancelMyCourtBooking(UUID bookingId) {
        return ResponseEntity.ok(done(bookings.cancel(own(bookingId))));
    }

    // ---------------------------------------------------------------- helpers

    private Venue venue(String courtalId) {
        return store.appVenues().stream()
                .filter(v -> v.courtalVenueId().equals(courtalId))
                .findFirst()
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "venue-not-bookable",
                        "Venue not bookable",
                        "This venue cannot be booked in Courtal."));
    }

    private Booking own(UUID bookingId) {
        UUID me = CurrentUser.id();
        return bookings.mine(bookingId, me, phones.numberOf(me).orElse(null))
                .orElseThrow(CourtBookingsController::notFound);
    }

    private static ApiException notFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND, "booking-not-found", "Booking not found", "This booking does not exist.");
    }

    /** What the venue sees of the player: their name, and their number if they linked it. */
    private Player player(UUID me) {
        String name = jdbc.queryForObject(
                "SELECT trim(concat_ws(' ', first_name, last_name)) FROM users WHERE id = ?", String.class, me);
        return new Player(
                PlayerBookings.APP,
                me,
                name == null || name.isEmpty() ? "Courtal" : name,
                phones.numberOf(me).orElse(null));
    }

    private MyCourtBookingDto done(Outcome o) {
        if (o.refusal() == null) {
            return booking(o.booking());
        }
        String type = switch (o.refusal()) {
            case "booking-past", "too-late-to-cancel" -> "too-late-to-change";
            default -> o.refusal();
        };
        String detail = switch (type) {
            case "slot-taken" -> "Someone has just booked this time.";
            case "price-changed" -> "The price has changed. Load the times again.";
            case "closed" -> "The venue is not open for all of that time.";
            case "too-soon" -> "This time is too close to now.";
            case "too-far-ahead" -> "This day cannot be booked yet.";
            case "length-not-offered" -> "This venue does not take bookings of this length.";
            case "sport-not-offered" -> "This venue has no court for this sport.";
            case "not-on-the-grid" -> "Bookings do not start at this minute.";
            case "too-late-to-change" -> "It is too late to change this booking here. Call the venue.";
            case "booking-cancelled" -> "This booking was cancelled.";
            case "too-many-bookings" -> "You already have 10 upcoming bookings at this venue.";
            case "idempotency-key-reused" -> "This key was used for a different booking.";
            case "app-bookings-off" -> "This venue takes no bookings in Courtal now.";
            default -> "Nothing was changed.";
        };
        throw new ApiException(
                HttpStatus.CONFLICT, type, "slot-taken".equals(type) ? "Time taken" : "Not booked", detail);
    }

    private MyCourtBookingDto booking(Booking b) {
        return booking(b, store.venue(b.venueId()).orElseThrow());
    }

    private static MyCourtBookingDto booking(Booking b, Venue v) {
        Instant until = PlayerBookings.changeUntil(v, b);
        return new MyCourtBookingDto(
                b.id(),
                v.courtalVenueId(),
                v.name(),
                b.courtName(),
                b.sportId(),
                b.startsAt().atOffset(ZoneOffset.UTC),
                b.endsAt().atOffset(ZoneOffset.UTC),
                b.lengthMinutes(),
                b.priceRon(),
                b.member(),
                MyCourtBookingDto.StatusEnum.fromValue(b.status()),
                b.cancelledBy() == null
                        ? null
                        : "venue".equals(b.cancelledBy())
                                ? MyCourtBookingDto.CancelledByEnum.VENUE
                                : MyCourtBookingDto.CancelledByEnum.ME,
                until.atOffset(ZoneOffset.UTC));
    }
}
