package app.courtal.management;

import app.courtal.api.CourtBookingsApi;
import app.courtal.api.model.CourtAlertDto;
import app.courtal.api.model.CourtAlertInputDto;
import app.courtal.api.model.CourtTimeDto;
import app.courtal.api.model.CourtTimesDto;
import app.courtal.api.model.MyCourtBookingDto;
import app.courtal.api.model.MyCourtBookingInputDto;
import app.courtal.api.model.MyCourtBookingMoveDto;
import app.courtal.api.model.MyCourtBookingsPageDto;
import app.courtal.api.model.MyPlanDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.PageCursor;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.game.CalendarFiles;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.Venue;
import app.courtal.management.CourtMembers.Member;
import app.courtal.management.PlayerBookings.Outcome;
import app.courtal.management.PlayerBookings.Wanted;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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
    private final CourtAlerts alerts;
    private final CourtMembers members;
    private final SameTime sameTime;
    private final LinkedPhones phones;
    private final CalendarFiles files;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final String webUrl;

    CourtBookingsController(
            PlayerBookings bookings,
            CalendarStore store,
            CourtAlerts alerts,
            CourtMembers members,
            SameTime sameTime,
            LinkedPhones phones,
            CalendarFiles files,
            JdbcTemplate jdbc,
            Clock clock,
            @Value("${courtal.web-url}") String webUrl) {
        this.bookings = bookings;
        this.store = store;
        this.alerts = alerts;
        this.members = members;
        this.sameTime = sameTime;
        this.phones = phones;
        this.files = files;
        this.jdbc = jdbc;
        this.clock = clock;
        this.webUrl = webUrl;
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
                bookings.inApp(CurrentUser.id()),
                new Wanted(in.getSportId(), in.getStartsAt().toInstant(), in.getLengthMinutes(), in.getPriceRon()),
                in.getIdempotencyKey());
        return ResponseEntity.status(HttpStatus.CREATED).body(booking(o.orProblem()));
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> getMyCourtBooking(UUID bookingId) {
        return ResponseEntity.ok(booking(own(bookingId)));
    }

    @Override
    public ResponseEntity<String> getMyCourtBookingCalendar(UUID bookingId) {
        Booking b = own(bookingId);
        Venue v = store.venue(b.venueId()).orElseThrow();
        String where = jdbc
                .queryForList(
                        "SELECT address FROM venues WHERE id = ? AND address IS NOT NULL",
                        String.class,
                        v.courtalVenueId())
                .stream()
                .findFirst()
                .map(address -> v.name() + ", " + address)
                .orElse(v.name());
        String file = files.render(new CalendarFiles.Event(
                b.id(),
                v.name() + ", " + b.courtName(),
                b.startsAt(),
                b.endsAt(),
                where,
                webUrl + "/games?sheet=booking:" + b.id(),
                "cancelled".equals(b.status()),
                b.version(),
                clock.instant()));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/calendar; charset=utf-8"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"courtal-booking.ics\"")
                .body(file);
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> moveMyCourtBooking(UUID bookingId, MyCourtBookingMoveDto in) {
        Booking b = own(bookingId);
        if (bookings.gameOf(b.id()).isPresent()) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "booked-for-a-game",
                    "Booked for a game",
                    "This court is booked for a game. Change the game's time instead.");
        }
        Outcome o = bookings.move(
                b,
                bookings.inApp(CurrentUser.id()),
                new Wanted(b.sportId(), in.getStartsAt().toInstant(), in.getLengthMinutes(), in.getPriceRon()));
        return ResponseEntity.ok(booking(o.orProblem()));
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> cancelMyCourtBooking(UUID bookingId) {
        return ResponseEntity.ok(booking(bookings.cancel(own(bookingId)).orProblem()));
    }

    @Override
    public ResponseEntity<List<MyPlanDto>> getMyPlansAt(
            LocalDate day, String startTime, Integer lengthMinutes, UUID exceptGameId, UUID exceptBookingId) {
        UUID me = CurrentUser.id();
        Instant from =
                day.atTime(LocalTime.parse(startTime)).atZone(Availability.ZONE).toInstant();
        boolean ro = "ro".equals(jdbc.queryForObject("SELECT language FROM users WHERE id = ?", String.class, me));
        return ResponseEntity.ok(
                sameTime.of(me, from, from.plusSeconds(lengthMinutes * 60L), exceptGameId, exceptBookingId).stream()
                        .map(p -> new MyPlanDto(
                                p.game() ? MyPlanDto.KindEnum.GAME : MyPlanDto.KindEnum.COURT,
                                ro ? p.titleRo() : p.titleEn(),
                                p.venueName(),
                                p.startsAt().atOffset(ZoneOffset.UTC),
                                p.endsAt().atOffset(ZoneOffset.UTC)))
                        .toList());
    }

    @Override
    public ResponseEntity<List<CourtAlertDto>> getMyCourtAlerts() {
        return ResponseEntity.ok(alerts.open(CurrentUser.id()).stream()
                .map(a -> alert(a, store.venue(a.venueId()).orElseThrow()))
                .toList());
    }

    @Override
    public ResponseEntity<CourtAlertDto> askForCourt(CourtAlertInputDto in) {
        Venue v = venue(in.getVenueId());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(alert(
                        alerts.ask(
                                CurrentUser.id(),
                                v,
                                in.getSportId(),
                                in.getStartsAt().toInstant(),
                                in.getLengthMinutes()),
                        v));
    }

    @Override
    public ResponseEntity<Void> deleteMyCourtAlert(UUID alertId) {
        alerts.takeBack(CurrentUser.id(), alertId);
        return ResponseEntity.noContent().build();
    }

    // ---------------------------------------------------------------- helpers

    private static CourtAlertDto alert(CourtAlerts.Alert a, Venue v) {
        return new CourtAlertDto(
                a.id(),
                v.courtalVenueId(),
                v.name(),
                a.sportId(),
                a.startsAt().atOffset(ZoneOffset.UTC),
                a.endsAt().atOffset(ZoneOffset.UTC),
                a.lengthMinutes());
    }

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

    private MyCourtBookingDto booking(Booking b) {
        return booking(b, store.venue(b.venueId()).orElseThrow());
    }

    private MyCourtBookingDto booking(Booking b, Venue v) {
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
                b.paid(),
                MyCourtBookingDto.StatusEnum.fromValue(b.status()),
                b.cancelledBy() == null
                        ? null
                        : "venue".equals(b.cancelledBy())
                                ? MyCourtBookingDto.CancelledByEnum.VENUE
                                : MyCourtBookingDto.CancelledByEnum.ME,
                until.atOffset(ZoneOffset.UTC),
                bookings.gameOf(b.id()).orElse(null));
    }
}
