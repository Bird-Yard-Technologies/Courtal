package app.courtal.management;

import app.courtal.api.ManagementSettingsApi;
import app.courtal.api.model.BookingsOutsideDto;
import app.courtal.api.model.ClosedDayDto;
import app.courtal.api.model.ClosedDayInputDto;
import app.courtal.api.model.ClosedDaySavedDto;
import app.courtal.api.model.ClosedDaysToReopenDto;
import app.courtal.api.model.CourtOrderDto;
import app.courtal.api.model.ManagedBookingRulesDto;
import app.courtal.api.model.ManagedCourtDto;
import app.courtal.api.model.ManagedCourtInputDto;
import app.courtal.api.model.ManagedCourtSavedDto;
import app.courtal.api.model.ManagedPriceDto;
import app.courtal.api.model.ManagedPriceExtraDto;
import app.courtal.api.model.ManagedPricesDto;
import app.courtal.api.model.ManagedVenueAboutDto;
import app.courtal.api.model.ManagedVenueAppBookingsDto;
import app.courtal.api.model.ManagedVenueWhatsAppDto;
import app.courtal.api.model.ManagedVenueWhatsAppInputDto;
import app.courtal.api.model.OpeningDayDto;
import app.courtal.api.model.OpeningHoursInputDto;
import app.courtal.api.model.OpeningHoursSavedDto;
import app.courtal.api.model.OpeningIntervalDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.management.Availability.Interval;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.Court;
import app.courtal.reference.ReferenceData;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code /api/v1/management/courts}, opening hours, closed days, booking rules and the WhatsApp switch: the calendar's
 * "Setări" (COURTAL-250). Shorter hours and closed days never remove bookings already made; the answer lists the ones
 * now outside, so the screen can show them.
 */
@RestController
class SettingsController implements ManagementSettingsApi {

    private final VenueAdmins admins;
    private final CalendarStore store;
    private final CalendarBookings bookings;
    private final CourtPrices prices;
    private final ManagementViews views;
    private final BookingRecords records;
    private final ReferenceData reference;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    SettingsController(
            VenueAdmins admins,
            CalendarStore store,
            CalendarBookings bookings,
            CourtPrices prices,
            ManagementViews views,
            BookingRecords records,
            ReferenceData reference,
            JdbcTemplate jdbc,
            Clock clock) {
        this.records = records;
        this.admins = admins;
        this.store = store;
        this.bookings = bookings;
        this.prices = prices;
        this.views = views;
        this.reference = reference;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    // ---------------------------------------------------------------- courts

    @Override
    @Transactional
    public ResponseEntity<ManagedCourtDto> createManagedCourt(ManagedCourtInputDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        checkSports(in.getSportIds());
        checkName(venue, null, in.getName());
        UUID id = store.addCourt(
                venue,
                in.getName().strip(),
                in.getSportIds(),
                in.getSurface() == null ? null : in.getSurface().getValue(),
                in.getIndoor(),
                in.getPricePerHourRon());
        if (in.getOpeningHours() != null) {
            store.setOpeningHours(venue, id, hours(in.getOpeningHours()));
        }
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(views.court(store.court(id).orElseThrow()));
    }

    @Override
    @Transactional
    public ResponseEntity<ManagedCourtSavedDto> updateManagedCourt(UUID courtId, ManagedCourtInputDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        store.lockSettings(venue);
        bookings.activeCourt(venue, courtId, "court-not-found");
        Versions.check(
                in.getVersion(), views.court(store.court(courtId).orElseThrow()).getVersion(), "court-changed");
        checkSports(in.getSportIds());
        checkName(venue, courtId, in.getName());
        jdbc.update("""
                UPDATE managed_courts
                SET name = ?, sport_ids = ?, surface = ?, indoor = ?, price_per_hour_ron = ?
                WHERE id = ?
                """, ps -> {
            ps.setString(1, in.getName().strip());
            ps.setArray(
                    2, ps.getConnection().createArrayOf("text", in.getSportIds().toArray()));
            ps.setString(3, in.getSurface() == null ? null : in.getSurface().getValue());
            ps.setObject(4, in.getIndoor());
            ps.setInt(5, in.getPricePerHourRon());
            ps.setObject(6, courtId);
        });
        store.setOpeningHours(venue, courtId, in.getOpeningHours() == null ? null : hours(in.getOpeningHours()));
        Court court = store.court(courtId).orElseThrow();
        return ResponseEntity.ok(new ManagedCourtSavedDto(views.court(court), outside(venue, courtId)));
    }

    /**
     * Two courts in use with one name cannot be told apart, in the calendar or by the bot (COURTAL-351). Capitals and
     * spaces make no difference: "Teren 1" is "teren  1" and "Teren1".
     */
    private void checkName(UUID venue, UUID courtId, String name) {
        boolean taken = store.courts(venue, true).stream()
                .anyMatch(c -> !c.id().equals(courtId)
                        && c.name().replaceAll("\\s", "").equalsIgnoreCase(name.replaceAll("\\s", "")));
        if (taken) {
            throw ProblemHandler.fieldProblem("name", "Another court has this name.");
        }
    }

    @Override
    public ResponseEntity<Void> deleteManagedCourt(UUID courtId) {
        UUID venue = admins.venueOf(CurrentUser.id());
        bookings.activeCourt(venue, courtId, "court-not-found");
        List<Booking> coming = coming(venue, courtId);
        if (!coming.isEmpty()) {
            throw new ApiException(
                            HttpStatus.CONFLICT,
                            "court-has-bookings",
                            "The court has bookings",
                            "Move or cancel this court's bookings first.")
                    .with("bookingCount", coming.size())
                    .with("bookings", records.views(coming.stream().limit(50).toList()));
        }
        jdbc.update("UPDATE managed_courts SET active = FALSE WHERE id = ?", courtId);
        return ResponseEntity.noContent().build();
    }

    @Override
    @Transactional
    public ResponseEntity<CourtOrderDto> setCourtOrder(CourtOrderDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        List<UUID> courts = store.courts(venue, true).stream().map(Court::id).toList();
        if (in.getCourtIds().size() != courts.size()
                || !new HashSet<>(in.getCourtIds()).equals(new HashSet<>(courts))) {
            throw ProblemHandler.fieldProblem("courtIds", "List every court of the venue exactly once.");
        }
        for (int i = 0; i < in.getCourtIds().size(); i++) {
            jdbc.update(
                    "UPDATE managed_courts SET sort_order = ? WHERE id = ?",
                    i + 1,
                    in.getCourtIds().get(i));
        }
        return ResponseEntity.ok(new CourtOrderDto(in.getCourtIds()));
    }

    // ---------------------------------------------------------------- prices

    @Override
    @Transactional
    public ResponseEntity<ManagedPricesDto> setManagedPrices(ManagedPricesDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        // Courts taken out too: a price saved before one was taken out can be sent back as it was read.
        Set<UUID> courts =
                new HashSet<>(store.courts(venue, false).stream().map(Court::id).toList());
        List<CourtPrices.Rule> rules = new ArrayList<>();
        for (ManagedPriceDto p : in.getPrices()) {
            rules.add(rule(
                    "prices",
                    courts,
                    new CourtPrices.Rule(
                            false,
                            p.getCourtIds(),
                            p.getWeekdays().stream().map(d -> d.ordinal() + 1).toList(),
                            minute("prices", p.getFromTime()),
                            minute("prices", p.getToTime()),
                            p.getFirstDay(),
                            p.getLastDay(),
                            p.getPerHourRon(),
                            p.getMemberPerHourRon())));
        }
        for (ManagedPriceExtraDto p : in.getExtras()) {
            rules.add(rule(
                    "extras",
                    courts,
                    new CourtPrices.Rule(
                            true,
                            p.getCourtIds(),
                            p.getWeekdays().stream().map(d -> d.ordinal() + 1).toList(),
                            minute("extras", p.getFromTime()),
                            minute("extras", p.getToTime()),
                            p.getFirstDay(),
                            p.getLastDay(),
                            p.getPerHourRon(),
                            null)));
        }
        if (!prices.replace(venue, rules, in.getVersion())) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "prices-changed",
                    "Prices changed",
                    "Someone else changed the prices in the meantime.");
        }
        return ResponseEntity.ok(ManagementViews.prices(prices.rules(venue)));
    }

    private static CourtPrices.Rule rule(String field, Set<UUID> courts, CourtPrices.Rule r) {
        if (!courts.containsAll(r.courtIds())) {
            throw ProblemHandler.fieldProblem(field, "Choose courts of this venue.");
        }
        if (new HashSet<>(r.weekdays()).size() != r.weekdays().size()) {
            throw ProblemHandler.fieldProblem(field, "Give each day of the week once.");
        }
        if (r.toMinute() <= r.fromMinute()) {
            throw ProblemHandler.fieldProblem(field, "The hours must end after they start.");
        }
        if (r.firstDay() != null && r.lastDay() != null && r.lastDay().isBefore(r.firstDay())) {
            throw ProblemHandler.fieldProblem(field, "The last day must not be before the first.");
        }
        return r;
    }

    // ---------------------------------------------------------------- hours and closed days

    @Override
    @Transactional
    public ResponseEntity<OpeningHoursSavedDto> setOpeningHours(OpeningHoursInputDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        store.lockSettings(venue);
        Versions.check(in.getVersion(), Versions.of(store.openingHours(venue, null)), "opening-hours-changed");
        store.setOpeningHours(venue, null, hours(in));
        return ResponseEntity.ok(
                new OpeningHoursSavedDto(ManagementViews.hours(store.openingHours(venue, null)), outside(venue, null)));
    }

    @Override
    @Transactional
    public ResponseEntity<ClosedDaySavedDto> addClosedDay(ClosedDayInputDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        if (in.getDate().isBefore(today())) {
            throw ProblemHandler.fieldProblem("date", "Choose today or a later day.");
        }
        LocalDate until = in.getUntil() == null ? in.getDate() : in.getUntil();
        if (until.isBefore(in.getDate()) || until.isAfter(in.getDate().plusYears(1))) {
            throw ProblemHandler.fieldProblem("until", "Choose a day after the first, within a year.");
        }
        if (in.getCourtId() != null) {
            bookings.activeCourt(venue, in.getCourtId(), "court-not-found");
        }
        String reason = in.getReason() == null || in.getReason().isBlank()
                ? null
                : in.getReason().strip();
        List<ClosedDayDto> closed = in.getDate()
                .datesUntil(until.plusDays(1))
                .map(day -> new ClosedDayDto(close(venue, in.getCourtId(), day, reason), day, in.getCourtId(), reason))
                .toList();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ClosedDaySavedDto(
                        closed,
                        outside(coming(venue, in.getCourtId()).stream()
                                .filter(b -> {
                                    LocalDate day = LocalDate.ofInstant(b.startsAt(), Availability.ZONE);
                                    return !day.isBefore(in.getDate()) && !day.isAfter(until);
                                })
                                .toList())));
    }

    /** One entry for each day and court: closing it again only changes the reason. */
    private UUID close(UUID venue, UUID court, LocalDate day, String reason) {
        List<UUID> same = jdbc.queryForList(
                "SELECT id FROM closed_days WHERE venue_id = ? AND day = ? AND court_id IS NOT DISTINCT FROM ?",
                UUID.class,
                venue,
                day,
                court);
        if (same.isEmpty()) {
            return store.addClosedDay(venue, court, day, reason);
        }
        jdbc.update("UPDATE closed_days SET reason = ? WHERE id = ?", reason, same.getFirst());
        return same.getFirst();
    }

    @Override
    public ResponseEntity<Void> reopenClosedDays(ClosedDaysToReopenDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        jdbc.update(
                "DELETE FROM closed_days WHERE venue_id = ? AND id = ANY (?)",
                venue,
                in.getClosedDayIds().toArray(UUID[]::new));
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<Void> deleteClosedDay(UUID closedDayId) {
        UUID venue = admins.venueOf(CurrentUser.id());
        if (jdbc.update("DELETE FROM closed_days WHERE id = ? AND venue_id = ?", closedDayId, venue) == 0) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND,
                    "closed-day-not-found",
                    "Closed day not found",
                    "This closed day does not exist.");
        }
        return ResponseEntity.noContent().build();
    }

    // ---------------------------------------------------------------- rules and WhatsApp

    @Override
    @Transactional
    public ResponseEntity<ManagedBookingRulesDto> setBookingRules(ManagedBookingRulesDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        store.lockSettings(venue);
        Versions.check(
                in.getVersion(),
                ManagementViews.rules(store.venue(venue).orElseThrow()).getVersion(),
                "booking-rules-changed");
        List<Integer> lengths = new ArrayList<>(new TreeSet<>(in.getLengthsMinutes()));
        jdbc.update("""
                UPDATE managed_venues
                SET slot_step_minutes = ?, lengths_minutes = ?, min_notice_minutes = ?, max_days_ahead = ?,
                    cancel_notice_minutes = ?
                WHERE id = ?
                """, ps -> {
            ps.setInt(1, in.getSlotStepMinutes().getValue());
            ps.setArray(2, ps.getConnection().createArrayOf("integer", lengths.toArray()));
            ps.setInt(3, in.getMinNoticeMinutes());
            ps.setInt(4, in.getMaxDaysAhead());
            ps.setInt(5, in.getCancelNoticeMinutes());
            ps.setObject(6, venue);
        });
        return ResponseEntity.ok(ManagementViews.rules(store.venue(venue).orElseThrow()));
    }

    @Override
    public ResponseEntity<ManagedVenueWhatsAppDto> setManagedVenueWhatsApp(ManagedVenueWhatsAppInputDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        store.setWhatsApp(venue, in.getEnabled());
        CalendarStore.Venue v = store.venue(venue).orElseThrow();
        return ResponseEntity.ok(new ManagedVenueWhatsAppDto(v.whatsappEnabled(), views.link(v.slug())));
    }

    @Override
    public ResponseEntity<ManagedVenueAppBookingsDto> setManagedVenueAppBookings(ManagedVenueAppBookingsDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        store.setAppBookings(venue, in.getEnabled());
        return ResponseEntity.ok(new ManagedVenueAppBookingsDto(in.getEnabled()));
    }

    @Override
    public ResponseEntity<ManagedVenueAboutDto> setManagedVenueAbout(ManagedVenueAboutDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        String about = in.getAbout().strip();
        store.setAbout(venue, about.isEmpty() ? null : about);
        return ResponseEntity.ok(new ManagedVenueAboutDto(about));
    }

    // ---------------------------------------------------------------- helpers

    private void checkSports(List<String> sportIds) {
        if (new HashSet<>(sportIds).size() != sportIds.size()) {
            throw ProblemHandler.fieldProblem("sportIds", "List each sport once.");
        }
        for (String s : sportIds) {
            if (!reference.sportExists(s)) {
                throw ProblemHandler.fieldProblem("sportIds", "Unknown sport: " + s + ".");
            }
        }
    }

    /** Opening hours from the screen: every weekday once, intervals on the half hour, earliest first, never overlapping. */
    static Map<Integer, List<Interval>> hours(OpeningHoursInputDto in) {
        Map<Integer, List<Interval>> out = new HashMap<>();
        Set<OpeningDayDto.WeekdayEnum> seen = new HashSet<>();
        for (OpeningDayDto day : in.getDays()) {
            if (!seen.add(day.getWeekday())) {
                throw ProblemHandler.fieldProblem("days", "Give each day of the week once.");
            }
            List<Interval> intervals = new ArrayList<>();
            int last = -1;
            for (OpeningIntervalDto i : day.getHours()) {
                int opens = minute("days", i.getOpensAt());
                int closes = minute("days", i.getClosesAt());
                if (closes <= opens || opens < last) {
                    throw ProblemHandler.fieldProblem(
                            "days", "Opening hours must close after they open, earliest first, without overlapping.");
                }
                last = closes;
                intervals.add(new Interval(opens, closes));
            }
            out.put(day.getWeekday().ordinal() + 1, intervals);
        }
        if (seen.size() != 7) {
            throw ProblemHandler.fieldProblem("days", "Give each day of the week once.");
        }
        return out;
    }

    static int minute(String field, String hhmm) {
        if (hhmm == null || !hhmm.matches("([01][0-9]|2[0-3]):(00|30)|24:00")) {
            throw ProblemHandler.fieldProblem(field, "Times are HH:mm, on the half hour.");
        }
        return Integer.parseInt(hhmm.substring(0, 2)) * 60 + Integer.parseInt(hhmm.substring(3));
    }

    /**
     * Bookings that have not ended and are now outside their court's opening hours or on a closed day: how many, and
     * the first 50, soonest first. For the whole venue, or one court.
     */
    private BookingsOutsideDto outside(UUID venue, UUID courtId) {
        return outside(coming(venue, courtId));
    }

    /** The bookings that have not ended, on one court or on all of them, soonest first. */
    private List<Booking> coming(UUID venue, UUID courtId) {
        return jdbc.query(
                "SELECT " + CalendarStore.BOOKING_COLUMNS
                        + " FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id"
                        + " WHERE b.venue_id = ? AND b.kind = 'booking' AND b.status = 'confirmed' AND b.ends_at > ?"
                        + (courtId == null ? "" : " AND b.court_id = '" + courtId + "'")
                        + " ORDER BY b.starts_at",
                CalendarStore.BOOKING,
                venue,
                Timestamp.from(clock.instant()));
    }

    private BookingsOutsideDto outside(List<Booking> coming) {
        Map<UUID, Court> courts = new HashMap<>();
        List<Booking> out = new ArrayList<>();
        for (Booking b : coming) {
            Court court =
                    courts.computeIfAbsent(b.courtId(), id -> store.court(id).orElseThrow());
            LocalDateTime start = LocalDateTime.ofInstant(b.startsAt(), Availability.ZONE);
            LocalDate day = start.toLocalDate();
            int from = start.getHour() * 60 + start.getMinute();
            int to = from + b.lengthMinutes();
            boolean inside = store.hoursOn(court, day).stream().anyMatch(i -> i.opens() <= from && to <= i.closes());
            if (!inside) {
                out.add(b);
            }
        }
        return new BookingsOutsideDto(
                out.size(), records.views(out.stream().limit(50).toList()));
    }

    private LocalDate today() {
        return LocalDate.now(clock.withZone(Availability.ZONE));
    }
}
