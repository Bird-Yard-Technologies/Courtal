package app.courtal.management;

import app.courtal.api.ManagementBookingsApi;
import app.courtal.api.model.BlockSeriesInputDto;
import app.courtal.api.model.BlockTimeDto;
import app.courtal.api.model.BlockTimesDto;
import app.courtal.api.model.BookingWeekDto;
import app.courtal.api.model.BookingWeeksCheckDto;
import app.courtal.api.model.BookingWeeksDto;
import app.courtal.api.model.CourtBlockDto;
import app.courtal.api.model.CourtBlockInputDto;
import app.courtal.api.model.CourtBlockPatchDto;
import app.courtal.api.model.CourtBlockReasonDto;
import app.courtal.api.model.CourtBookingCancelDto;
import app.courtal.api.model.CourtBookingDto;
import app.courtal.api.model.CourtBookingInputDto;
import app.courtal.api.model.CourtBookingPatchDto;
import app.courtal.api.model.CourtBookingRestoreDto;
import app.courtal.api.model.CourtBookingSearchDto;
import app.courtal.api.model.CourtBookingsPageDto;
import app.courtal.api.model.PlayerToCallDto;
import app.courtal.api.model.RestoredBookingsDto;
import app.courtal.api.model.SavedBlockSeriesDto;
import app.courtal.api.model.ScheduleCourtDayDto;
import app.courtal.api.model.ScheduleCourtDto;
import app.courtal.api.model.ScheduleDto;
import app.courtal.api.model.SeenPlayerChangesDto;
import app.courtal.api.model.WeeklyBookingsDto;
import app.courtal.api.model.WeeklyBookingsInputDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ProblemHandler;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.Court;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code /api/v1/management/schedule}, {@code /bookings} and {@code /blocks}: the calendar's day and week, and what
 * its admins do with bookings and blocked times (COURTAL-236). Every call is for the signed-in admin's own venue.
 */
@RestController
class BookingsController implements ManagementBookingsApi {

    private final VenueAdmins admins;
    private final CalendarStore store;
    private final CalendarBookings bookings;
    private final WeeklyBookings weekly;
    private final PlayersToCall toCall;
    private final BookingRecords records;
    private final BlockSeries blocks;
    private final JdbcTemplate jdbc;

    BookingsController(
            VenueAdmins admins,
            CalendarStore store,
            CalendarBookings bookings,
            WeeklyBookings weekly,
            PlayersToCall toCall,
            BookingRecords records,
            BlockSeries blocks,
            JdbcTemplate jdbc) {
        this.blocks = blocks;
        this.records = records;
        this.toCall = toCall;
        this.admins = admins;
        this.store = store;
        this.bookings = bookings;
        this.weekly = weekly;
        this.jdbc = jdbc;
    }

    @Override
    public ResponseEntity<ScheduleDto> getSchedule(LocalDate from, LocalDate to, UUID courtId) {
        UUID venue = admins.venueOf(CurrentUser.id());
        if (to.isBefore(from) || to.isAfter(from.plusDays(6))) {
            throw ProblemHandler.fieldProblem("to", "Ask for one day, or at most 7 days from the first.");
        }
        Instant start = from.atStartOfDay(Availability.ZONE).toInstant();
        Instant end = to.plusDays(1).atStartOfDay(Availability.ZONE).toInstant();
        List<Court> all = store.courts(venue, false);
        if (courtId != null) {
            Court one = all.stream()
                    .filter(c -> c.id().equals(courtId))
                    .findFirst()
                    .orElseThrow(() -> new app.courtal.common.error.ApiException(
                            HttpStatus.NOT_FOUND, "court-not-found", "Court not found", "This court does not exist."));
            all = List.of(one);
        }
        List<Booking> items = bookings.between(venue, courtId, start, end);
        Set<UUID> withBookings = items.stream().map(Booking::courtId).collect(Collectors.toSet());
        List<Court> columns = all.stream()
                .filter(c -> c.active() || withBookings.contains(c.id()) || courtId != null)
                .toList();
        List<ScheduleCourtDayDto> days = new ArrayList<>();
        for (Court c : columns) {
            for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
                List<String> reasons = jdbc.queryForList(
                        "SELECT coalesce(reason, '') FROM closed_days WHERE venue_id = ? AND day = ?"
                                + " AND (court_id IS NULL OR court_id = ?) ORDER BY court_id NULLS FIRST",
                        String.class,
                        venue,
                        d,
                        c.id());
                days.add(new ScheduleCourtDayDto(
                        c.id(),
                        d,
                        store.hoursOn(c, d).stream()
                                .map(ManagementViews::interval)
                                .toList(),
                        reasons.isEmpty() || reasons.getFirst().isEmpty() ? null : reasons.getFirst()));
            }
        }
        return ResponseEntity.ok(new ScheduleDto(
                        columns.stream()
                                .map(c -> new ScheduleCourtDto(c.id(), c.name(), c.active()))
                                .toList(),
                        days,
                        records.views(items.stream()
                                .filter(b -> b.kind().equals("booking"))
                                .toList()),
                        items.stream()
                                .filter(b -> b.kind().equals("block"))
                                .map(BookingsController::block)
                                .toList(),
                        toCall.of(venue).stream()
                                .map(p -> new PlayerToCallDto(
                                        p.bookingId(),
                                        PlayerToCallDto.ChangeEnum.fromValue(p.change()),
                                        p.name(),
                                        p.phone(),
                                        p.courtName(),
                                        p.startsAt().atOffset(ZoneOffset.UTC)))
                                .toList(),
                        records.views(bookings.cancelledBetween(venue, courtId, start, end)),
                        records.news(venue))
                .taken(records.taken(venue, from, to)));
    }

    @Override
    public ResponseEntity<Void> playerWasCalled(UUID bookingId) {
        toCall.called(admins.venueOf(CurrentUser.id()), bookingId);
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<CourtBookingDto> createCourtBooking(CourtBookingInputDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        Booking b = bookings.add(
                venue,
                in.getCustomerName(),
                in.getCustomerPhone(),
                in.getCourtId(),
                in.getSportId(),
                in.getStartsAt().toInstant(),
                in.getLengthMinutes(),
                Boolean.TRUE.equals(in.getPaid()),
                new CalendarBookings.Extras(
                        in.getNote(),
                        in.getPaidWith() == null ? null : in.getPaidWith().getValue(),
                        in.getPriceRon()));
        return ResponseEntity.status(HttpStatus.CREATED).body(booking(b));
    }

    @Override
    public ResponseEntity<CourtBookingDto> getCourtBooking(UUID bookingId) {
        return ResponseEntity.ok(
                booking(bookings.own(admins.venueOf(CurrentUser.id()), bookingId, "booking", "booking-not-found")));
    }

    @Override
    public ResponseEntity<CourtBookingDto> updateCourtBooking(UUID bookingId, CourtBookingPatchDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        CalendarBookings.BookingChange change = new CalendarBookings.BookingChange(
                in.getVersion(),
                in.getCustomerName(),
                in.getCustomerPhone(),
                in.getCourtId(),
                in.getSportId(),
                in.getStartsAt() == null ? null : in.getStartsAt().toInstant(),
                in.getLengthMinutes(),
                in.getPaid(),
                in.getNoShow(),
                in.getNote(),
                in.getPaidWith() == null ? null : in.getPaidWith().getValue(),
                in.getPriceRon(),
                Boolean.TRUE.equals(in.getUsualPrice()),
                Boolean.TRUE.equals(in.getGaveBack()),
                in.getGaveBackWith() == null ? null : in.getGaveBackWith().getValue());
        Booking b = Boolean.TRUE.equals(in.getFollowing())
                ? weekly.change(venue, bookingId, change, days(in.getSkip()))
                : bookings.change(venue, bookingId, change);
        return ResponseEntity.ok(booking(b));
    }

    @Override
    public ResponseEntity<CourtBookingDto> cancelCourtBooking(UUID bookingId, CourtBookingCancelDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        return ResponseEntity.ok(booking(
                Boolean.TRUE.equals(in.getFollowing())
                        ? weekly.cancel(venue, bookingId, in.getVersion())
                        : bookings.cancel(venue, bookingId, in.getVersion())));
    }

    @Override
    public ResponseEntity<CourtBookingDto> restoreCourtBooking(UUID bookingId, CourtBookingRestoreDto in) {
        return ResponseEntity.ok(
                booking(bookings.restore(admins.venueOf(CurrentUser.id()), bookingId, in.getVersion())));
    }

    @Override
    public ResponseEntity<RestoredBookingsDto> restoreWeeklyBookings(UUID bookingId, CourtBookingRestoreDto in) {
        WeeklyBookings.Restored back = weekly.restore(admins.venueOf(CurrentUser.id()), bookingId, in.getVersion());
        return ResponseEntity.ok(new RestoredBookingsDto(records.views(back.bookings()), back.taken()));
    }

    @Override
    public ResponseEntity<Void> playerChangesSeen(SeenPlayerChangesDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        in.getChanges()
                .forEach(c -> records.seen(venue, c.getBookingId(), c.getAt().toInstant()));
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<BookingWeeksDto> checkBookingWeeks(BookingWeeksCheckDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        if ((in.getBookingId() == null) == (in.getUntil() == null)) {
            throw ProblemHandler.fieldProblem("until", "Send either the last day or the booking.");
        }
        Instant startsAt = in.getStartsAt().toInstant();
        List<WeeklyBookings.Week> weeks = in.getBookingId() == null
                ? weekly.weeks(venue, in.getCourtId(), startsAt, in.getLengthMinutes(), in.getUntil())
                : weekly.weeksFrom(venue, in.getBookingId(), in.getCourtId(), startsAt, in.getLengthMinutes());
        return ResponseEntity.ok(new BookingWeeksDto(weeks.stream()
                .map(w -> new BookingWeekDto(w.day(), utc(w.startsAt()), w.free(), w.open(), w.collectedRon()))
                .toList()));
    }

    @Override
    public ResponseEntity<WeeklyBookingsDto> createWeeklyBookings(WeeklyBookingsInputDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        List<Booking> saved = weekly.add(
                venue,
                new WeeklyBookings.NewSeries(
                        in.getSeriesId(),
                        in.getCustomerName(),
                        in.getCustomerPhone(),
                        in.getCourtId(),
                        in.getSportId(),
                        in.getStartsAt().toInstant(),
                        in.getLengthMinutes(),
                        Boolean.TRUE.equals(in.getPaid()),
                        in.getUntil(),
                        new CalendarBookings.Extras(
                                in.getNote(),
                                in.getPaidWith() == null
                                        ? null
                                        : in.getPaidWith().getValue(),
                                in.getPriceRon())),
                days(in.getSkip()));
        return ResponseEntity.status(HttpStatus.CREATED).body(new WeeklyBookingsDto(records.views(saved)));
    }

    private static Set<LocalDate> days(List<LocalDate> skip) {
        return skip == null ? Set.of() : Set.copyOf(skip);
    }

    @Override
    public ResponseEntity<CourtBookingsPageDto> searchCourtBookings(
            CourtBookingSearchDto in, String cursor, Integer limit) {
        UUID venue = admins.venueOf(CurrentUser.id());
        int max = limit == null ? 20 : limit;
        int offset = 0;
        if (cursor != null) {
            try {
                offset = Integer.parseInt(cursor);
            } catch (NumberFormatException e) {
                throw ProblemHandler.fieldProblem("cursor", "This cursor is not valid.");
            }
        }
        List<Booking> found = bookings.search(venue, in.getText(), offset, max + 1);
        return ResponseEntity.ok(new CourtBookingsPageDto(
                records.views(found.stream().limit(max).toList()),
                found.size() > max ? String.valueOf(offset + max) : null));
    }

    @Override
    public ResponseEntity<CourtBlockDto> createCourtBlock(CourtBlockInputDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        Booking b = bookings.block(
                venue,
                in.getCourtId(),
                in.getReason().getValue(),
                in.getStartsAt().toInstant(),
                in.getLengthMinutes());
        return ResponseEntity.status(HttpStatus.CREATED).body(block(b));
    }

    @Override
    public ResponseEntity<CourtBlockDto> updateCourtBlock(UUID blockId, CourtBlockPatchDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        Booking b = bookings.changeBlock(
                venue,
                blockId,
                new CalendarBookings.BlockChange(
                        in.getVersion(),
                        in.getCourtId(),
                        in.getReason() == null ? null : in.getReason().getValue(),
                        in.getStartsAt() == null ? null : in.getStartsAt().toInstant(),
                        in.getLengthMinutes()));
        return ResponseEntity.ok(block(b));
    }

    @Override
    public ResponseEntity<Void> deleteCourtBlock(UUID blockId, Boolean following) {
        UUID venue = admins.venueOf(CurrentUser.id());
        if (Boolean.TRUE.equals(following)) {
            blocks.unblockFollowing(venue, blockId);
        } else {
            bookings.unblock(venue, blockId);
        }
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<BlockTimesDto> checkBlockSeries(BlockSeriesInputDto in) {
        return ResponseEntity.ok(new BlockTimesDto(times(blocks.times(admins.venueOf(CurrentUser.id()), series(in)))));
    }

    @Override
    public ResponseEntity<SavedBlockSeriesDto> createBlockSeries(BlockSeriesInputDto in) {
        BlockSeries.Saved saved = blocks.add(admins.venueOf(CurrentUser.id()), series(in));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new SavedBlockSeriesDto(
                        saved.blocks().stream().map(BookingsController::block).toList(), times(saved.taken())));
    }

    private static BlockSeries.NewSeries series(BlockSeriesInputDto in) {
        return new BlockSeries.NewSeries(
                in.getSeriesId(),
                in.getCourtIds(),
                in.getReason().getValue(),
                in.getStartsAt().toInstant(),
                in.getLengthMinutes(),
                in.getEvery() == BlockSeriesInputDto.EveryEnum.WEEK,
                in.getUntil());
    }

    private static List<BlockTimeDto> times(List<BlockSeries.Time> times) {
        return times.stream()
                .map(t -> new BlockTimeDto(t.courtId(), t.day(), utc(t.startsAt()), utc(t.endsAt()), t.free()))
                .toList();
    }

    private CourtBookingDto booking(Booking b) {
        return records.view(b);
    }

    static CourtBlockDto block(Booking b) {
        return new CourtBlockDto(
                b.id(),
                b.courtId(),
                CourtBlockReasonDto.fromValue(b.blockReason()),
                utc(b.startsAt()),
                utc(b.endsAt()),
                b.lengthMinutes(),
                b.version(),
                b.seriesId());
    }

    static OffsetDateTime utc(Instant i) {
        return i.atOffset(ZoneOffset.UTC);
    }
}
