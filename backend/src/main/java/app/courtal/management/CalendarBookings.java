package app.courtal.management;

import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.text.Accents;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.Court;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Stream;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * What the calendar's admins do with bookings and blocked times (COURTAL-236). An admin may go past opening hours,
 * closed days and the players' booking rules, but never the overlap rule, and never before today. Every change needs
 * the {@code version} the admin was looking at, so two admins at once never overwrite each other.
 */
@Component
public class CalendarBookings {

    /**
     * What changes on a booking. {@code paidWith} also makes it paid. {@code priceRon} is the staff's own price, and
     * {@code usualPrice} goes back to the venue's; null fields stay as they are. An empty phone or note takes it off. With {@code gaveBack},
     * the player has back what was collected above the price.
     */
    public record BookingChange(
            int version,
            String customerName,
            String customerPhone,
            UUID courtId,
            String sportId,
            Instant startsAt,
            Integer lengthMinutes,
            Boolean paid,
            Boolean noShow,
            String note,
            String paidWith,
            Integer priceRon,
            boolean usualPrice,
            boolean gaveBack,
            String gaveBackWith) {

        public BookingChange(
                int version,
                String customerName,
                String customerPhone,
                UUID courtId,
                String sportId,
                Instant startsAt,
                Integer lengthMinutes,
                Boolean paid,
                Boolean noShow) {
            this(
                    version,
                    customerName,
                    customerPhone,
                    courtId,
                    sportId,
                    startsAt,
                    lengthMinutes,
                    paid,
                    noShow,
                    null,
                    null,
                    null,
                    false,
                    false,
                    null);
        }
    }

    /**
     * What the staff can also say about a new booking (COURTAL-332 and COURTAL-333).
     *
     * @param paidWith {@code cash} or {@code card}, for one that is paid
     * @param priceRon the staff's own price instead of the venue's
     */
    public record Extras(String note, String paidWith, Integer priceRon) {

        static final Extras NONE = new Extras(null, null, null);
    }

    public record BlockChange(int version, UUID courtId, String reason, Instant startsAt, Integer lengthMinutes) {}

    private final CalendarStore store;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final BookingChanges changes;
    private final CourtPrices prices;
    private final CourtMembers members;
    private final BookingRecords records;

    CalendarBookings(
            CalendarStore store,
            JdbcTemplate jdbc,
            Clock clock,
            BookingChanges changes,
            CourtPrices prices,
            CourtMembers members,
            BookingRecords records) {
        this.records = records;
        this.store = store;
        this.jdbc = jdbc;
        this.clock = clock;
        this.changes = changes;
        this.prices = prices;
        this.members = members;
    }

    // ---------------------------------------------------------------- bookings

    @Transactional
    public Booking add(
            UUID venueId,
            String customerName,
            String customerPhone,
            UUID courtId,
            String sportId,
            Instant startsAt,
            int lengthMinutes,
            boolean paid) {
        return add(venueId, customerName, customerPhone, courtId, sportId, startsAt, lengthMinutes, paid, Extras.NONE);
    }

    @Transactional
    public Booking add(
            UUID venueId,
            String customerName,
            String customerPhone,
            UUID courtId,
            String sportId,
            Instant startsAt,
            int lengthMinutes,
            boolean paid,
            Extras extras) {
        Court court = activeCourt(venueId, courtId, "court-not-found");
        notBeforeToday("startsAt", startsAt);
        String phone = phone(customerPhone);
        boolean member = members.on(venueId, phone, startsAt).isPresent();
        CalendarStore.NewBooking booking = new CalendarStore.NewBooking(
                venueId,
                court.id(),
                sport(court, sportId),
                startsAt,
                lengthMinutes,
                "manual",
                customerName.strip(),
                phone,
                extras.priceRon() != null ? extras.priceRon() : prices.price(court, startsAt, lengthMinutes, member),
                paid || extras.paidWith() != null,
                null,
                member,
                null);
        Booking saved = orTaken(() -> orSaved(() -> store.book(booking), () -> justAdded(booking, extras)));
        records.added(saved, extras);
        return saved;
    }

    /**
     * Runs a save that may be a second try: when the answer to the first was lost on the way, what holds the time is
     * what it saved (COURTAL-330).
     */
    private static Booking orSaved(Supplier<Booking> save, Supplier<Optional<Booking>> saved) {
        try {
            return save.get();
        } catch (CalendarStore.SlotTaken e) {
            return saved.get().orElseThrow(() -> e);
        }
    }

    /** The same booking, added a moment ago and not touched since. */
    private Optional<Booking> justAdded(CalendarStore.NewBooking b, Extras extras) {
        return just(
                """
                kind = 'booking' AND source = 'manual' AND customer_name = ?
                AND customer_phone IS NOT DISTINCT FROM ?::text AND sport_id = ? AND paid = ?
                AND note IS NOT DISTINCT FROM ?::text AND price_ron = ?
                """,
                b.courtId(),
                b.startsAt(),
                b.lengthMinutes(),
                b.customerName(),
                b.customerPhone(),
                b.sportId(),
                b.paid(),
                BookingRecords.blankToNull(extras.note()),
                b.priceRon());
    }

    private Optional<Booking> just(String same, UUID courtId, Instant startsAt, int lengthMinutes, Object... args) {
        List<Object> all = new ArrayList<>(
                List.of(courtId, Timestamp.from(startsAt), Timestamp.from(startsAt.plusSeconds(lengthMinutes * 60L))));
        all.addAll(Arrays.asList(args));
        return jdbc.queryForList("""
                        SELECT id FROM court_bookings
                        WHERE court_id = ? AND starts_at = ? AND ends_at = ? AND status = 'confirmed' AND version = 1
                          AND created_at > now() - interval '10 minutes' AND """ + " " + same, UUID.class, all.toArray()).stream()
                .findFirst()
                .flatMap(store::booking);
    }

    @Transactional
    public Booking change(UUID venueId, UUID bookingId, BookingChange c) {
        Booking b = own(venueId, bookingId, "booking", "booking-not-found");
        if ("cancelled".equals(b.status()) && c.gaveBack()) {
            return gaveBack(b, c.version(), c.gaveBackWith());
        }
        if ("cancelled".equals(b.status())) {
            throw conflict("booking-cancelled", "Booking cancelled", "This booking was cancelled. Add a new one.");
        }
        if (b.version() != c.version()) {
            throw changed();
        }
        Court court = c.courtId() == null || c.courtId().equals(b.courtId())
                ? store.court(b.courtId()).orElseThrow()
                : activeCourt(venueId, c.courtId(), "court-not-found");
        Instant starts = c.startsAt() == null ? b.startsAt() : c.startsAt();
        int length = c.lengthMinutes() == null ? b.lengthMinutes() : c.lengthMinutes();
        boolean moved = !court.id().equals(b.courtId()) || !starts.equals(b.startsAt()) || length != b.lengthMinutes();
        if (c.startsAt() != null && !starts.equals(b.startsAt())) {
            notBeforeToday("startsAt", starts);
        }
        String sport = b.sportId();
        if (c.sportId() != null || !court.sportIds().contains(sport)) {
            sport = sport(
                    court, c.sportId() != null ? c.sportId() : (court.sportIds().size() == 1 ? null : sport));
        }
        String name =
                c.customerName() == null ? b.customerName() : c.customerName().strip();
        String phone = c.customerPhone() == null ? b.customerPhone() : phone(c.customerPhone());
        // A membership that ended or was added since does not touch a booking that stays where it is, until the staff
        // ask for the venue's price (COURTAL-377).
        boolean member = moved || c.usualPrice() || !Objects.equals(phone, b.customerPhone())
                ? members.on(venueId, phone, starts).isPresent()
                : b.member();
        // A price of the staff's own stays until they change it, also when the booking moves.
        boolean ownPrice = c.priceRon() != null || !c.usualPrice() && records.ownPrice(bookingId);
        int price = c.priceRon() != null
                ? c.priceRon()
                : !ownPrice && (moved || member != b.member() || c.usualPrice())
                        ? prices.price(court, starts, length, member)
                        : b.priceRon();
        // What was collected stays what it is: a higher price leaves the difference to collect (COURTAL-349).
        Collected collected = records.collected(bookingId);
        if (c.paidWith() != null || Boolean.TRUE.equals(c.paid())) {
            collected = collected.paid(price, c.paidWith());
        } else if (c.paid() != null) {
            collected = Collected.NOTHING;
        }
        if (c.gaveBack()) {
            collected = collected.downTo(price, c.gaveBackWith());
        }
        boolean paid = c.paidWith() != null || (c.paid() == null ? collected.covers(price, b.paid()) : c.paid());
        String finalSport = sport;
        int[] updated = new int[1];
        orTaken(() -> store.insert(() -> updated[0] = jdbc.update(
                """
                UPDATE court_bookings
                SET court_id = ?, starts_at = ?, ends_at = ?, sport_id = ?, customer_name = ?, customer_phone = ?,
                    price_ron = ?, own_price = ?, member = ?, paid = ?,
                    no_show = ?, version = version + 1, updated_at = now()
                WHERE id = ? AND version = ? AND status = 'confirmed'
                """,
                court.id(),
                Timestamp.from(starts),
                Timestamp.from(starts.plusSeconds(length * 60L)),
                finalSport,
                name,
                phone,
                price,
                ownPrice,
                member,
                paid,
                c.noShow() == null ? b.noShow() : c.noShow(),
                bookingId,
                c.version())));
        if (updated[0] == 0) {
            throw changed();
        }
        records.collected(bookingId, collected);
        records.changed(bookingId);
        if (c.note() != null) {
            records.note(bookingId, c.note());
        }
        Booking after = store.booking(bookingId).orElseThrow();
        if (moved) {
            changes.moved(b, after);
        }
        return after;
    }

    /** The player of a cancelled booking has their money back. Who cancelled it stays as it was. */
    private Booking gaveBack(Booking b, int version, String how) {
        int updated = jdbc.update("""
                UPDATE court_bookings SET paid = FALSE, version = version + 1, updated_at = now()
                WHERE id = ? AND version = ? AND status = 'cancelled'
                """, b.id(), version);
        if (updated == 0) {
            throw changed();
        }
        records.collected(b.id(), records.collected(b.id()).downTo(0, how));
        return store.booking(b.id()).orElseThrow();
    }

    /** Cancels a booking; one already cancelled is fine, whatever its version. */
    @Transactional
    public Booking cancel(UUID venueId, UUID bookingId, int version) {
        Booking b = own(venueId, bookingId, "booking", "booking-not-found");
        if ("cancelled".equals(b.status())) {
            return b;
        }
        if (b.version() != version) {
            throw changed();
        }
        int updated = jdbc.update("""
                UPDATE court_bookings
                SET status = 'cancelled', cancelled_by = 'venue', version = version + 1, updated_at = now()
                WHERE id = ? AND version = ? AND status = 'confirmed'
                """, bookingId, version);
        if (updated == 0) {
            throw changed();
        }
        records.changed(bookingId);
        Booking after = store.booking(bookingId).orElseThrow();
        changes.cancelled(after);
        return after;
    }

    /** Brings a cancelled booking back as it was, while its court is still free. One not cancelled is fine. */
    @Transactional
    public Booking restore(UUID venueId, UUID bookingId, int version) {
        Booking b = own(venueId, bookingId, "booking", "booking-not-found");
        if (!"cancelled".equals(b.status())) {
            return b;
        }
        if (b.version() != version) {
            throw changed();
        }
        activeCourt(venueId, b.courtId(), "court-not-found");
        notBeforeToday("startsAt", b.startsAt());
        int[] updated = new int[1];
        orTaken(() -> store.insert(() -> updated[0] = jdbc.update("""
                UPDATE court_bookings
                SET status = 'confirmed', cancelled_by = NULL, version = version + 1, updated_at = now()
                WHERE id = ? AND version = ? AND status = 'cancelled'
                """, bookingId, version)));
        if (updated[0] == 0) {
            throw changed();
        }
        records.changed(bookingId);
        Booking after = store.booking(bookingId).orElseThrow();
        changes.restored(after);
        return after;
    }

    // ---------------------------------------------------------------- blocks

    public Booking block(UUID venueId, UUID courtId, String reason, Instant startsAt, int lengthMinutes) {
        Court court = activeCourt(venueId, courtId, "court-not-found");
        notBeforeToday("startsAt", startsAt);
        return orTaken(() -> orSaved(
                () -> store.block(venueId, court.id(), startsAt, lengthMinutes, reason),
                () -> just("kind = 'block' AND block_reason = ?", court.id(), startsAt, lengthMinutes, reason)));
    }

    @Transactional
    public Booking changeBlock(UUID venueId, UUID blockId, BlockChange c) {
        Booking b = own(venueId, blockId, "block", "block-not-found");
        if (b.version() != c.version()) {
            throw conflict(
                    "block-changed", "Changed meanwhile", "Someone changed this blocked time meanwhile. Load again.");
        }
        Court court = c.courtId() == null || c.courtId().equals(b.courtId())
                ? store.court(b.courtId()).orElseThrow()
                : activeCourt(venueId, c.courtId(), "court-not-found");
        Instant starts = c.startsAt() == null ? b.startsAt() : c.startsAt();
        if (c.startsAt() != null && !starts.equals(b.startsAt())) {
            notBeforeToday("startsAt", starts);
        }
        int length = c.lengthMinutes() == null ? b.lengthMinutes() : c.lengthMinutes();
        int[] updated = new int[1];
        orTaken(() -> store.insert(() -> updated[0] = jdbc.update(
                """
                UPDATE court_bookings
                SET block_day = CASE
                        WHEN court_id = ? AND (starts_at AT TIME ZONE 'Europe/Bucharest')::date = ? THEN block_day END,
                    court_id = ?, starts_at = ?, ends_at = ?, block_reason = ?, version = version + 1, updated_at = now()
                WHERE id = ? AND version = ?
                """,
                court.id(),
                starts.atZone(Availability.ZONE).toLocalDate(),
                court.id(),
                Timestamp.from(starts),
                Timestamp.from(starts.plusSeconds(length * 60L)),
                c.reason() == null ? b.blockReason() : c.reason(),
                blockId,
                c.version())));
        if (updated[0] == 0) {
            throw conflict(
                    "block-changed", "Changed meanwhile", "Someone changed this blocked time meanwhile. Load again.");
        }
        return store.booking(blockId).orElseThrow();
    }

    /** Opens a blocked time again, with its other parts on that court and day when it was saved around bookings. */
    public void unblock(UUID venueId, UUID blockId) {
        own(venueId, blockId, "block", "block-not-found");
        jdbc.update("""
                DELETE FROM court_bookings b USING court_bookings one
                WHERE one.id = ? AND b.kind = 'block'
                  AND (b.id = one.id
                       OR (b.series_id = one.series_id AND b.court_id = one.court_id AND b.block_day = one.block_day))
                """, blockId);
    }

    // ---------------------------------------------------------------- reading

    /**
     * Confirmed bookings and blocks with any part between two instants, at a venue or on one court, soonest first: one
     * past midnight is on both its days.
     */
    public List<Booking> between(UUID venueId, UUID courtId, Instant from, Instant to) {
        return between(venueId, courtId, from, to, "confirmed");
    }

    /** The same for cancelled bookings. */
    List<Booking> cancelledBetween(UUID venueId, UUID courtId, Instant from, Instant to) {
        return between(venueId, courtId, from, to, "cancelled");
    }

    private List<Booking> between(UUID venueId, UUID courtId, Instant from, Instant to, String status) {
        List<Object> args = new ArrayList<>(List.of(venueId, status, Timestamp.from(from), Timestamp.from(to)));
        String court = "";
        if (courtId != null) {
            court = " AND b.court_id = ?";
            args.add(courtId);
        }
        return jdbc.query(
                "SELECT " + CalendarStore.BOOKING_COLUMNS
                        + " FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id"
                        + " WHERE b.venue_id = ? AND b.status = ? AND b.ends_at > ? AND b.starts_at < ?"
                        + court
                        + " ORDER BY b.starts_at, c.sort_order",
                CalendarStore.BOOKING,
                args.toArray());
    }

    /**
     * Bookings whose name has every word of the text, in any order, with or without diacritics and capitals, or whose
     * phone has its digits.
     * Coming ones first, soonest first, with the cancelled ones after them (COURTAL-405), then past ones, newest first.
     */
    public List<Booking> search(UUID venueId, String text, int offset, int limit) {
        String[] words =
                Stream.of(text.strip().split("\\s+")).map(Accents::anywhere).toArray(String[]::new);
        String digits = text.replaceAll("[^0-9]", "");
        if (digits.startsWith("00")) {
            digits = digits.substring(2);
        } else if (digits.startsWith("0")) {
            digits = digits.substring(1);
        }
        String phone = digits.length() >= 3 ? "%" + digits + "%" : null;
        // The last digits can begin with a 0 too, which is not the one before a number (COURTAL-413).
        String typed = text.replaceAll("[^0-9]", "");
        String part = typed.length() >= 3 ? "%" + typed + "%" : null;
        return jdbc.query(
                "SELECT " + CalendarStore.BOOKING_COLUMNS + """
                FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id
                WHERE b.venue_id = ? AND b.kind = 'booking'
                  AND (%s LIKE ALL (?::text[])
                       OR (?::text IS NOT NULL AND regexp_replace(coalesce(b.customer_phone, ''), '[^0-9]', '', 'g')
                                                   LIKE ANY (ARRAY[?, ?]::text[])))
                ORDER BY (b.ends_at > ?) DESC, (b.ends_at > ? AND b.status = 'confirmed') DESC,
                         CASE WHEN b.ends_at > ? THEN extract(epoch FROM b.starts_at)
                              ELSE -extract(epoch FROM b.starts_at) END,
                         b.id
                LIMIT ? OFFSET ?
                """.formatted(Accents.sql("b.customer_name")),
                CalendarStore.BOOKING,
                venueId,
                words,
                part,
                phone,
                part,
                Timestamp.from(clock.instant()),
                Timestamp.from(clock.instant()),
                Timestamp.from(clock.instant()),
                limit,
                offset);
    }

    // ---------------------------------------------------------------- checks

    Booking own(UUID venueId, UUID id, String kind, String notFound) {
        Optional<Booking> b = store.booking(id);
        if (b.isEmpty()
                || !b.get().venueId().equals(venueId)
                || !kind.equals(b.get().kind())) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND,
                    notFound,
                    kind.equals("block") ? "Blocked time not found" : "Booking not found",
                    kind.equals("block") ? "This blocked time does not exist." : "This booking does not exist.");
        }
        return b.get();
    }

    Court activeCourt(UUID venueId, UUID courtId, String type) {
        return store.court(courtId)
                .filter(c -> c.venueId().equals(venueId) && c.active())
                .orElseThrow(() ->
                        new ApiException(HttpStatus.NOT_FOUND, type, "Court not found", "This court does not exist."));
    }

    private void notBeforeToday(String field, Instant startsAt) {
        LocalDate today = LocalDate.now(clock.withZone(Availability.ZONE));
        if (startsAt.atZone(Availability.ZONE).toLocalDate().isBefore(today)) {
            throw ProblemHandler.fieldProblem(field, "A booking cannot start on a day that has passed.");
        }
    }

    private static String sport(Court court, String sportId) {
        if (sportId == null) {
            if (court.sportIds().size() == 1) {
                return court.sportIds().getFirst();
            }
            throw ProblemHandler.fieldProblem("sportId", "Choose the sport: this court has several.");
        }
        if (!court.sportIds().contains(sportId)) {
            throw ProblemHandler.fieldProblem("sportId", "This court does not have this sport.");
        }
        return sportId;
    }

    private static String phone(String typed) {
        if (typed == null || typed.isBlank()) {
            return null;
        }
        return Phones.normalize(typed)
                .orElseThrow(() -> ProblemHandler.fieldProblem("customerPhone", "This is not a phone number."));
    }

    /** The database's overlap refusal, as the calendar's {@code 409 slot-taken}. */
    private static <T> T orTaken(Supplier<T> write) {
        try {
            return write.get();
        } catch (CalendarStore.SlotTaken e) {
            throw conflict("slot-taken", "Time taken", "The court has a booking or a blocked time then.");
        }
    }

    private static void orTaken(Runnable write) {
        orTaken(() -> {
            write.run();
            return null;
        });
    }

    private static ApiException changed() {
        return conflict(
                "booking-changed",
                "Changed meanwhile",
                "Someone changed this booking meanwhile. Load the calendar again.");
    }

    private static ApiException conflict(String type, String title, String detail) {
        return new ApiException(HttpStatus.CONFLICT, type, title, detail);
    }
}
