package app.courtal.management;

import app.courtal.management.Availability.CourtDay;
import app.courtal.management.Availability.FreeStart;
import app.courtal.management.Availability.Interval;
import app.courtal.management.Availability.Taken;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * The venue calendar's data (COURTAL-233, decisions D30 and D31): venues, courts, opening hours, closed days, and the
 * bookings and blocked times on the courts. The database keeps two of them from ever overlapping on a court
 * ({@code court_bookings_no_overlap}); this class turns that refusal into {@link SlotTaken}.
 */
@Component
public class CalendarStore {

    public record Venue(
            UUID id,
            String slug,
            String name,
            String courtalVenueId,
            boolean whatsappEnabled,
            int slotStepMinutes,
            List<Integer> lengthsMinutes,
            int minNoticeMinutes,
            int maxDaysAhead,
            int cancelNoticeMinutes,
            boolean appBookingsEnabled,
            String about,
            /** The venue in Courtal's list that this only pretends to be (COURTAL-375); null for a real calendar. */
            String trialOf) {

        /** The venue in Courtal's list this is, or pretends to be; null for neither. */
        public String listedAs() {
            return courtalVenueId != null ? courtalVenueId : trialOf;
        }
    }

    public record Court(
            UUID id,
            UUID venueId,
            String name,
            List<String> sportIds,
            String surface,
            Boolean indoor,
            int pricePerHourRon,
            int sortOrder,
            boolean active) {}

    /** A booking or a blocked time ({@code kind} is {@code booking} or {@code block}). */
    public record Booking(
            UUID id,
            UUID venueId,
            UUID courtId,
            String courtName,
            String kind,
            Instant startsAt,
            Instant endsAt,
            String status,
            String sportId,
            String source,
            String customerName,
            String customerPhone,
            int priceRon,
            boolean member,
            boolean paid,
            boolean noShow,
            String cancelledBy,
            String blockReason,
            int version,
            UUID userId,
            UUID seriesId) {

        public int lengthMinutes() {
            return (int) ((endsAt.getEpochSecond() - startsAt.getEpochSecond()) / 60);
        }

        /** The same booking as it was at another time. */
        Booking at(String court, Instant start, Instant end) {
            return new Booking(
                    id,
                    venueId,
                    courtId,
                    court,
                    kind,
                    start,
                    end,
                    status,
                    sportId,
                    source,
                    customerName,
                    customerPhone,
                    priceRon,
                    member,
                    paid,
                    noShow,
                    cancelledBy,
                    blockReason,
                    version,
                    userId,
                    seriesId);
        }
    }

    /** {@code userId} is whose booking it is when it was made in the app. */
    public record NewBooking(
            UUID venueId,
            UUID courtId,
            String sportId,
            Instant startsAt,
            int lengthMinutes,
            String source,
            String customerName,
            String customerPhone,
            int priceRon,
            boolean paid,
            UUID idempotencyKey,
            boolean member,
            UUID userId) {

        public NewBooking(
                UUID venueId,
                UUID courtId,
                String sportId,
                Instant startsAt,
                int lengthMinutes,
                String source,
                String customerName,
                String customerPhone,
                int priceRon,
                boolean paid,
                UUID idempotencyKey) {
            this(
                    venueId,
                    courtId,
                    sportId,
                    startsAt,
                    lengthMinutes,
                    source,
                    customerName,
                    customerPhone,
                    priceRon,
                    paid,
                    idempotencyKey,
                    false,
                    null);
        }
    }

    /** The court is taken for some of that time, by a booking or a block. */
    public static final class SlotTaken extends RuntimeException {

        SlotTaken() {
            super("slot-taken", null, false, false);
        }
    }

    static final String BOOKING_COLUMNS = """
            b.id, b.venue_id, b.court_id, c.name AS court_name, b.kind, b.starts_at, b.ends_at, b.status, b.sport_id,
            b.source, b.customer_name, b.customer_phone, b.price_ron, b.member, b.paid, b.no_show, b.cancelled_by,
            b.block_reason, b.version, b.user_id, b.series_id
            """;

    private final JdbcTemplate jdbc;
    private final Clock clock;

    CalendarStore(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    // ---------------------------------------------------------------- venues and courts

    public UUID createVenue(String slug, String name, String courtalVenueId) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO managed_venues (id, slug, name, courtal_venue_id) VALUES (?, ?, ?, ?)",
                id,
                slug,
                name,
                courtalVenueId);
        return id;
    }

    public Optional<Venue> venue(UUID id) {
        return jdbc.query("SELECT * FROM managed_venues WHERE id = ?", CalendarStore::venue, id).stream()
                .findFirst();
    }

    public Optional<Venue> venueBySlug(String slug) {
        return jdbc.query("SELECT * FROM managed_venues WHERE slug = ?", CalendarStore::venue, slug).stream()
                .findFirst();
    }

    /** The venues whose courts players can book in the app, the oldest first. */
    public List<Venue> appVenues() {
        return jdbc.query("""
                SELECT * FROM managed_venues
                WHERE app_bookings_enabled AND courtal_venue_id IS NOT NULL
                ORDER BY created_at, id
                """, CalendarStore::venue);
    }

    public void setAppBookings(UUID venueId, boolean enabled) {
        jdbc.update("UPDATE managed_venues SET app_bookings_enabled = ? WHERE id = ?", enabled, venueId);
    }

    /** What the venue tells players about itself; null for nothing. */
    public void setAbout(UUID venueId, String about) {
        jdbc.update("UPDATE managed_venues SET about = ? WHERE id = ?", about, venueId);
    }

    /** Why the court is closed all that day: an empty text when nobody said, and empty when it is not closed. */
    public Optional<String> closedReason(Court court, LocalDate day) {
        return jdbc.queryForList("""
                        SELECT coalesce(reason, '') FROM closed_days
                        WHERE venue_id = ? AND day = ? AND (court_id IS NULL OR court_id = ?)
                        ORDER BY court_id NULLS FIRST
                        LIMIT 1
                        """, String.class, court.venueId(), day, court.id()).stream()
                .findFirst();
    }

    /** The courts that are closed on every one of these days, such as outdoor ones in winter. */
    public List<UUID> closedThrough(UUID venueId, LocalDate first, int days) {
        return jdbc.queryForList("""
                SELECT c.id FROM managed_courts c
                WHERE c.venue_id = ?
                  AND (SELECT count(DISTINCT d.day) FROM closed_days d
                       WHERE d.venue_id = c.venue_id AND (d.court_id IS NULL OR d.court_id = c.id)
                         AND d.day >= ? AND d.day < ?) = ?
                """, UUID.class, venueId, first, first.plusDays(days), days);
    }

    public void setWhatsApp(UUID venueId, boolean enabled) {
        jdbc.update("UPDATE managed_venues SET whatsapp_enabled = ? WHERE id = ?", enabled, venueId);
    }

    public UUID addCourt(
            UUID venueId, String name, List<String> sportIds, String surface, Boolean indoor, int pricePerHourRon) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO managed_courts (id, venue_id, name, sport_ids, surface, indoor, price_per_hour_ron,
                                            sort_order)
                VALUES (?, ?, ?, ?, ?, ?, ?,
                        (SELECT coalesce(max(sort_order), 0) + 1 FROM managed_courts WHERE venue_id = ?))
                """, ps -> {
            ps.setObject(1, id);
            ps.setObject(2, venueId);
            ps.setString(3, name);
            ps.setArray(4, ps.getConnection().createArrayOf("text", sportIds.toArray()));
            ps.setString(5, surface);
            ps.setObject(6, indoor);
            ps.setInt(7, pricePerHourRon);
            ps.setObject(8, venueId);
        });
        return id;
    }

    /** The venue's courts in its order; with {@code activeOnly}, without the ones taken out. */
    public List<Court> courts(UUID venueId, boolean activeOnly) {
        return jdbc.query(
                "SELECT * FROM managed_courts WHERE venue_id = ?" + (activeOnly ? " AND active" : "")
                        + " ORDER BY sort_order, created_at",
                CalendarStore::court,
                venueId);
    }

    public Optional<Court> court(UUID courtId) {
        return jdbc.query("SELECT * FROM managed_courts WHERE id = ?", CalendarStore::court, courtId).stream()
                .findFirst();
    }

    // ---------------------------------------------------------------- opening hours and closed days

    /** Until the transaction ends, nobody else changes this venue's settings: they wait, and then see this change. */
    public void lockSettings(UUID venueId) {
        jdbc.queryForList("SELECT id FROM managed_venues WHERE id = ? FOR UPDATE", UUID.class, venueId);
    }

    /**
     * Replaces the opening hours of the venue ({@code courtId} null) or of one court. A weekday missing from the map,
     * or with no intervals, is closed. {@code null} hours for a court remove its own, so it has the venue's again.
     */
    @Transactional
    public void setOpeningHours(UUID venueId, UUID courtId, Map<Integer, List<Interval>> byWeekday) {
        if (courtId == null) {
            jdbc.update("DELETE FROM opening_hours WHERE venue_id = ? AND court_id IS NULL", venueId);
        } else {
            jdbc.update("DELETE FROM opening_hours WHERE venue_id = ? AND court_id = ?", venueId, courtId);
        }
        if (byWeekday == null) {
            return;
        }
        byWeekday.forEach((weekday, intervals) -> {
            for (Interval i : intervals) {
                jdbc.update("""
                        INSERT INTO opening_hours (venue_id, court_id, weekday, opens_minute, closes_minute)
                        VALUES (?, ?, ?, ?, ?)
                        """, venueId, courtId, weekday, i.opens(), i.closes());
            }
        });
    }

    /** The hours of the venue ({@code courtId} null) or of one court, by weekday 1 to 7; empty for a court with none. */
    public Map<Integer, List<Interval>> openingHours(UUID venueId, UUID courtId) {
        Map<Integer, List<Interval>> out = new TreeMap<>();
        jdbc.query(
                "SELECT weekday, opens_minute, closes_minute FROM opening_hours WHERE venue_id = ? AND "
                        + (courtId == null ? "court_id IS NULL" : "court_id = ?")
                        + " ORDER BY weekday, opens_minute",
                rs -> {
                    out.computeIfAbsent(rs.getInt(1), w -> new ArrayList<>())
                            .add(new Interval(rs.getInt(2), rs.getInt(3)));
                },
                courtId == null ? new Object[] {venueId} : new Object[] {venueId, courtId});
        return out;
    }

    public UUID addClosedDay(UUID venueId, UUID courtId, LocalDate day, String reason) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO closed_days (id, venue_id, court_id, day, reason) VALUES (?, ?, ?, ?, ?)",
                id,
                venueId,
                courtId,
                day,
                reason);
        return id;
    }

    /** When the court is open on a day: its own hours or else the venue's, and nothing on a closed day. */
    public List<Interval> hoursOn(Court court, LocalDate day) {
        Integer closed = jdbc.queryForObject(
                "SELECT count(*) FROM closed_days WHERE venue_id = ? AND day = ? AND (court_id IS NULL OR court_id = ?)",
                Integer.class,
                court.venueId(),
                day,
                court.id());
        if (closed != null && closed > 0) {
            return List.of();
        }
        Map<Integer, List<Interval>> own = openingHours(court.venueId(), court.id());
        Map<Integer, List<Interval>> hours = own.isEmpty() ? openingHours(court.venueId(), null) : own;
        return hours.getOrDefault(day.getDayOfWeek().getValue(), List.of());
    }

    // ---------------------------------------------------------------- free times

    /**
     * The free starts at a venue on a day, for a sport and a length, on its grid and from {@code earliest} on: what
     * the WhatsApp bot offers. Courts taken out, and courts without the sport, are left out.
     */
    public List<FreeStart> free(Venue venue, LocalDate day, String sportId, int lengthMinutes, Instant earliest) {
        return starts(venue, day, sportId, lengthMinutes, earliest, null).stream()
                .filter(f -> !f.courtIds().isEmpty())
                .toList();
    }

    /**
     * Every start at which a court for this sport is open for the whole length, with the courts free then: none when it
     * is taken. {@code moving} is a booking whose own time counts as free, and whose court comes first.
     */
    List<FreeStart> starts(
            Venue venue, LocalDate day, String sportId, int lengthMinutes, Instant earliest, Booking moving) {
        List<Court> courts = new ArrayList<>(courts(venue.id(), true).stream()
                .filter(c -> c.sportIds().contains(sportId))
                .toList());
        if (moving != null) {
            // Stable, so the others stay in the venue's order.
            courts.sort(Comparator.comparing(c -> !c.id().equals(moving.courtId())));
        }
        Instant from = Availability.at(day, 0);
        Instant to = day.plusDays(1).atStartOfDay(Availability.ZONE).toInstant();
        List<CourtDay> days = new ArrayList<>();
        for (Court court : courts) {
            days.add(new CourtDay(
                    court.id(), hoursOn(court, day), taken(court.id(), from, to, moving == null ? null : moving.id())));
        }
        return Availability.starts(day, days, venue.slotStepMinutes(), lengthMinutes, earliest);
    }

    /** What holds a court between two instants: confirmed bookings and blocks. */
    public List<Taken> taken(UUID courtId, Instant from, Instant to) {
        return taken(courtId, from, to, null);
    }

    private List<Taken> taken(UUID courtId, Instant from, Instant to, UUID except) {
        return jdbc.query(
                """
                SELECT starts_at, ends_at FROM court_bookings
                WHERE court_id = ? AND status = 'confirmed' AND starts_at < ? AND ends_at > ?
                  AND id IS DISTINCT FROM ?::uuid
                """,
                (rs, i) -> new Taken(
                        rs.getTimestamp(1).toInstant(), rs.getTimestamp(2).toInstant()),
                courtId,
                Timestamp.from(to),
                Timestamp.from(from),
                except);
    }

    // ---------------------------------------------------------------- bookings and blocks

    /** Saves a booking. Throws {@link SlotTaken} when the court is not free for the whole time. */
    public Booking book(NewBooking b) {
        UUID id = UUID.randomUUID();
        Instant end = b.startsAt().plusSeconds(b.lengthMinutes() * 60L);
        boolean byPlayer = !"manual".equals(b.source());
        insert(() -> jdbc.update(
                """
                INSERT INTO court_bookings (id, venue_id, court_id, kind, starts_at, ends_at, sport_id, source,
                                            customer_name, customer_phone, price_ron, paid,
                                            idempotency_key, member, user_id, player_change, player_change_at)
                VALUES (?, ?, ?, 'booking', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? THEN now() END)
                """,
                id,
                b.venueId(),
                b.courtId(),
                Timestamp.from(b.startsAt()),
                Timestamp.from(end),
                b.sportId(),
                b.source(),
                b.customerName(),
                b.customerPhone(),
                b.priceRon(),
                b.paid(),
                b.idempotencyKey(),
                b.member(),
                b.userId(),
                byPlayer ? "booked" : null,
                byPlayer));
        return booking(id).orElseThrow();
    }

    /** Blocks a time on a court. Throws {@link SlotTaken} when something already holds part of it. */
    public Booking block(UUID venueId, UUID courtId, Instant startsAt, int lengthMinutes, String reason) {
        UUID id = UUID.randomUUID();
        insert(() -> jdbc.update(
                """
                INSERT INTO court_bookings (id, venue_id, court_id, kind, starts_at, ends_at, block_reason)
                VALUES (?, ?, ?, 'block', ?, ?, ?)
                """,
                id,
                venueId,
                courtId,
                Timestamp.from(startsAt),
                Timestamp.from(startsAt.plusSeconds(lengthMinutes * 60L)),
                reason));
        return booking(id).orElseThrow();
    }

    /**
     * Moves a booking as the player asked, in one step, so the old time is free only once the new one is theirs. Empty
     * when it was changed or cancelled since {@code before} was read. Throws {@link SlotTaken}.
     * It stays paid while what was collected covers the new price, as in {@link Collected#covers}.
     */
    Optional<Booking> move(
            Booking before,
            UUID courtId,
            Instant startsAt,
            int lengthMinutes,
            int priceRon,
            boolean member,
            String phone) {
        int[] updated = new int[1];
        insert(() -> updated[0] = jdbc.update(
                """
                UPDATE court_bookings
                SET court_id = ?, starts_at = ?, ends_at = ?, price_ron = ?, own_price = FALSE, member = ?,
                    paid = collected_cash_ron + collected_card_ron + collected_other_ron >= ?
                        AND (paid OR collected_cash_ron + collected_card_ron + collected_other_ron > 0),
                    customer_phone = coalesce(customer_phone, ?), version = version + 1, updated_at = now(),
                    changed_at = now(), changed_by = NULL, changed_by_player = TRUE, player_change_at = now(),
                    player_change = CASE player_change WHEN 'booked' THEN 'booked' ELSE 'moved' END
                WHERE id = ? AND version = ? AND status = 'confirmed'
                """,
                courtId,
                Timestamp.from(startsAt),
                Timestamp.from(startsAt.plusSeconds(lengthMinutes * 60L)),
                priceRon,
                member,
                priceRon,
                phone,
                before.id(),
                before.version()));
        return updated[0] == 0 ? Optional.empty() : booking(before.id());
    }

    /** Cancels a booking, freeing the court. {@code by} is {@code customer} or {@code venue}. */
    public Optional<Booking> cancel(UUID bookingId, String by) {
        boolean byPlayer = "customer".equals(by);
        jdbc.update("""
                UPDATE court_bookings
                SET status = 'cancelled', cancelled_by = ?, version = version + 1, updated_at = now(),
                    changed_at = now(), changed_by = NULL, changed_by_player = ?,
                    player_change = CASE WHEN ? THEN 'cancelled' END, player_change_at = CASE WHEN ? THEN now() END
                WHERE id = ? AND kind = 'booking' AND status = 'confirmed'
                """, by, byPlayer, byPlayer, byPlayer, bookingId);
        return booking(bookingId);
    }

    public Optional<Booking> booking(UUID id) {
        return jdbc
                .query(
                        "SELECT " + BOOKING_COLUMNS
                                + " FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id WHERE b.id = ?",
                        BOOKING,
                        id)
                .stream()
                .findFirst();
    }

    public Optional<Booking> bookingByIdempotencyKey(UUID key) {
        return jdbc
                .query(
                        "SELECT " + BOOKING_COLUMNS
                                + " FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id"
                                + " WHERE b.idempotency_key = ?",
                        BOOKING,
                        key)
                .stream()
                .findFirst();
    }

    /**
     * The coming confirmed bookings of a WhatsApp number, soonest first: those made with the number, and those of the
     * account it is linked to. Also at a venue that takes no new ones on WhatsApp any more (COURTAL-370). A booking made in the app is its account's alone, so an
     * unlinked number no longer shows it.
     */
    public List<Booking> upcomingForPhone(String phone, int limit) {
        return jdbc.query(
                "SELECT " + BOOKING_COLUMNS + """
                         FROM court_bookings b
                        JOIN managed_courts c ON c.id = b.court_id
                        WHERE b.kind = 'booking' AND b.status = 'confirmed' AND b.ends_at > ?
                          AND (b.user_id IS NULL AND b.customer_phone = ?
                               OR b.user_id = (SELECT l.user_id FROM whatsapp_links l WHERE '+' || l.phone = ?))
                        ORDER BY b.starts_at
                        LIMIT ?
                        """, BOOKING, Timestamp.from(clock.instant()), phone, phone, limit);
    }

    /**
     * Runs an insert or update and turns the database's overlap refusal into {@link SlotTaken}. Two that want the same
     * time in the same instant can each wait for the other; the database then stops one, which lost the time too.
     *
     * <p>Inside a transaction the refusal undoes only this write, so the next court can be tried.
     */
    void insert(Runnable write) {
        boolean inside = TransactionSynchronizationManager.isActualTransactionActive();
        if (inside) {
            jdbc.execute("SAVEPOINT court_write");
        }
        try {
            write.run();
            if (inside) {
                jdbc.execute("RELEASE SAVEPOINT court_write");
            }
        } catch (RuntimeException e) {
            if (inside) {
                jdbc.execute("ROLLBACK TO SAVEPOINT court_write");
            }
            throw refused(e);
        }
    }

    private static RuntimeException refused(RuntimeException thrown) {
        try {
            throw thrown;
        } catch (DataIntegrityViolationException e) {
            return isOverlap(e) ? new SlotTaken() : e;
        } catch (PessimisticLockingFailureException e) {
            if (e.getMostSpecificCause() instanceof SQLException sql && "40P01".equals(sql.getSQLState())) {
                return new SlotTaken();
            }
            return e;
        }
    }

    static boolean isOverlap(DataIntegrityViolationException e) {
        Throwable cause = e.getMostSpecificCause();
        return cause instanceof SQLException sql
                && ("23P01".equals(sql.getSQLState())
                        || String.valueOf(sql.getMessage()).contains("court_bookings_no_overlap"));
    }

    // ---------------------------------------------------------------- mapping

    static final RowMapper<Booking> BOOKING = (rs, i) -> new Booking(
            rs.getObject("id", UUID.class),
            rs.getObject("venue_id", UUID.class),
            rs.getObject("court_id", UUID.class),
            rs.getString("court_name"),
            rs.getString("kind"),
            rs.getTimestamp("starts_at").toInstant(),
            rs.getTimestamp("ends_at").toInstant(),
            rs.getString("status"),
            rs.getString("sport_id"),
            rs.getString("source"),
            rs.getString("customer_name"),
            rs.getString("customer_phone"),
            rs.getInt("price_ron"),
            rs.getBoolean("member"),
            rs.getBoolean("paid"),
            rs.getBoolean("no_show"),
            rs.getString("cancelled_by"),
            rs.getString("block_reason"),
            rs.getInt("version"),
            rs.getObject("user_id", UUID.class),
            rs.getObject("series_id", UUID.class));

    static Venue venue(ResultSet rs, int i) throws SQLException {
        return new Venue(
                rs.getObject("id", UUID.class),
                rs.getString("slug"),
                rs.getString("name"),
                rs.getString("courtal_venue_id"),
                rs.getBoolean("whatsapp_enabled"),
                rs.getInt("slot_step_minutes"),
                ints(rs.getArray("lengths_minutes")),
                rs.getInt("min_notice_minutes"),
                rs.getInt("max_days_ahead"),
                rs.getInt("cancel_notice_minutes"),
                rs.getBoolean("app_bookings_enabled"),
                rs.getString("about"),
                rs.getString("trial_of"));
    }

    static Court court(ResultSet rs, int i) throws SQLException {
        return new Court(
                rs.getObject("id", UUID.class),
                rs.getObject("venue_id", UUID.class),
                rs.getString("name"),
                strings(rs.getArray("sport_ids")),
                rs.getString("surface"),
                (Boolean) rs.getObject("indoor"),
                rs.getInt("price_per_hour_ron"),
                rs.getInt("sort_order"),
                rs.getBoolean("active"));
    }

    private static List<Integer> ints(Array a) throws SQLException {
        return a == null
                ? List.of()
                : Arrays.stream((Object[]) a.getArray())
                        .map(o -> ((Number) o).intValue())
                        .toList();
    }

    private static List<String> strings(Array a) throws SQLException {
        return a == null
                ? List.of()
                : Arrays.stream((Object[]) a.getArray()).map(String::valueOf).toList();
    }
}
