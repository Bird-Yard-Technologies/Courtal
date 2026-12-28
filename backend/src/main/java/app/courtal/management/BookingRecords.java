package app.courtal.management;

import app.courtal.api.model.CollectedMoneyDto;
import app.courtal.api.model.CourtBookingDto;
import app.courtal.api.model.MoneyMoveDto;
import app.courtal.api.model.PlayerChangeDto;
import app.courtal.api.model.TakenMoneyDto;
import app.courtal.auth.CurrentUser;
import app.courtal.management.CalendarStore.Booking;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * What only the venue's staff see about a booking (COURTAL-332): their note, how it was paid, who added and last changed it, and what
 * its player did that nobody has seen yet. Kept out of {@link Booking}, which the player's side reads too.
 */
@Component
class BookingRecords {

    private record Details(
            String note,
            Instant addedAt,
            String addedBy,
            Instant changedAt,
            String changedBy,
            boolean byPlayer,
            Collected collected,
            boolean ownPrice,
            int cancelledWithIt) {}

    /** More than this at once is not news any more; the calendar has them all. */
    private static final int MOST = 50;

    private final JdbcTemplate jdbc;
    private final Clock clock;

    BookingRecords(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    // ---------------------------------------------------------------- writing

    /** The signed-in staff member added it. */
    void added(Booking b, CalendarBookings.Extras extras) {
        jdbc.update(
                "UPDATE court_bookings SET added_by = ?, note = ?, own_price = ? WHERE id = ?",
                CurrentUser.idOrNull(),
                blankToNull(extras.note()),
                extras.priceRon() != null,
                b.id());
        collected(b.id(), b.paid() ? Collected.NOTHING.paid(b.priceRon(), extras.paidWith()) : Collected.NOTHING);
    }

    /** Also writes down what was taken or given back just now (COURTAL-409). */
    void collected(UUID bookingId, Collected collected) {
        jdbc.update(
                """
                INSERT INTO court_money (booking_id, venue_id, cash_ron, card_ron, other_ron, taken_by)
                SELECT id, venue_id, ? - collected_cash_ron, ? - collected_card_ron, ? - collected_other_ron, ?
                FROM court_bookings
                WHERE id = ? AND (collected_cash_ron, collected_card_ron, collected_other_ron) <> (?, ?, ?)
                """,
                collected.cash(),
                collected.card(),
                collected.other(),
                CurrentUser.idOrNull(),
                bookingId,
                collected.cash(),
                collected.card(),
                collected.other());
        jdbc.update("""
                UPDATE court_bookings
                SET collected_cash_ron = ?, collected_card_ron = ?, collected_other_ron = ? WHERE id = ?
                """, collected.cash(), collected.card(), collected.other(), bookingId);
    }

    /** The signed-in staff member changed it, so they know what its player did before. */
    void changed(UUID bookingId) {
        jdbc.update("""
                UPDATE court_bookings
                SET changed_at = now(), changed_by = ?, changed_by_player = FALSE,
                    player_change = NULL, player_change_at = NULL
                WHERE id = ?
                """, CurrentUser.idOrNull(), bookingId);
    }

    /** An empty note takes it off. */
    void note(UUID bookingId, String note) {
        jdbc.update("UPDATE court_bookings SET note = ? WHERE id = ?", blankToNull(note), bookingId);
    }

    /** Someone saw what a player did. Nothing happens when the player did something else since. */
    void seen(UUID venueId, UUID bookingId, Instant at) {
        jdbc.update("""
                UPDATE court_bookings SET player_change = NULL, player_change_at = NULL
                WHERE id = ? AND venue_id = ? AND player_change_at = ?
                """, bookingId, venueId, Timestamp.from(at));
    }

    /** Whether the staff gave it a price of its own. */
    boolean ownPrice(UUID bookingId) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject("SELECT own_price FROM court_bookings WHERE id = ?", Boolean.class, bookingId));
    }

    Collected collected(UUID bookingId) {
        return jdbc.queryForObject("""
                SELECT collected_cash_ron, collected_card_ron, collected_other_ron FROM court_bookings WHERE id = ?
                """, (rs, i) -> collected(rs), bookingId);
    }

    private static Collected collected(ResultSet rs) throws SQLException {
        return new Collected(
                rs.getInt("collected_cash_ron"), rs.getInt("collected_card_ron"), rs.getInt("collected_other_ron"));
    }

    static String blankToNull(String text) {
        return text == null || text.isBlank() ? null : text.strip();
    }

    // ---------------------------------------------------------------- reading

    /** Bookings as the staff see them, in the same order. */
    List<CourtBookingDto> views(List<Booking> bookings) {
        if (bookings.isEmpty()) {
            return List.of();
        }
        Map<UUID, Details> details = new HashMap<>();
        jdbc.query(
                """
                SELECT b.id, b.note, b.created_at, a.first_name AS added_by, b.changed_at, c.first_name AS changed_by,
                       b.changed_by_player, b.collected_cash_ron, b.collected_card_ron, b.collected_other_ron,
                       b.own_price,
                       CASE WHEN b.status = 'cancelled' AND b.series_id IS NOT NULL
                            THEN (SELECT count(*) FROM court_bookings n
                                  WHERE n.series_id = b.series_id AND n.starts_at > b.starts_at
                                    AND n.status = 'cancelled' AND n.changed_at = b.changed_at)
                            ELSE 0 END AS cancelled_with_it
                FROM court_bookings b LEFT JOIN users a ON a.id = b.added_by LEFT JOIN users c ON c.id = b.changed_by
                WHERE b.id = ANY (?)
                """,
                rs -> {
                    Timestamp changed = rs.getTimestamp("changed_at");
                    details.put(
                            rs.getObject("id", UUID.class),
                            new Details(
                                    rs.getString("note"),
                                    rs.getTimestamp("created_at").toInstant(),
                                    rs.getString("added_by"),
                                    changed == null ? null : changed.toInstant(),
                                    rs.getString("changed_by"),
                                    rs.getBoolean("changed_by_player"),
                                    collected(rs),
                                    rs.getBoolean("own_price"),
                                    rs.getInt("cancelled_with_it")));
                },
                (Object) bookings.stream().map(Booking::id).distinct().toArray(UUID[]::new));
        Map<UUID, List<MoneyMoveDto>> money = moneyOf(details.keySet());
        return bookings.stream()
                .map(b -> {
                    CourtBookingDto dto = view(b, details.get(b.id()));
                    return money.containsKey(b.id()) ? dto.money(money.get(b.id())) : dto;
                })
                .toList();
    }

    /** Every time money was taken or given back for these bookings, oldest first, and by whom (COURTAL-427). */
    private Map<UUID, List<MoneyMoveDto>> moneyOf(Collection<UUID> bookings) {
        Map<UUID, List<MoneyMoveDto>> money = new HashMap<>();
        jdbc.query(
                """
                SELECT m.booking_id, m.taken_at, u.first_name, m.cash_ron, m.card_ron, m.other_ron
                FROM court_money m LEFT JOIN users u ON u.id = m.taken_by
                WHERE m.booking_id = ANY (?)
                ORDER BY m.taken_at, m.id
                """,
                rs -> {
                    money.computeIfAbsent(rs.getObject("booking_id", UUID.class), id -> new ArrayList<>())
                            .add(new MoneyMoveDto(
                                    BookingsController.utc(
                                            rs.getTimestamp("taken_at").toInstant()),
                                    rs.getString("first_name"),
                                    rs.getInt("cash_ron"),
                                    rs.getInt("card_ron"),
                                    rs.getInt("other_ron")));
                },
                (Object) bookings.toArray(UUID[]::new));
        return money;
    }

    CourtBookingDto view(Booking b) {
        return views(List.of(b)).getFirst();
    }

    /** What was taken on each of these days, whatever day the bookings are on. None for a day without any. */
    List<TakenMoneyDto> taken(UUID venueId, LocalDate from, LocalDate to) {
        return jdbc.query(
                """
                SELECT (taken_at AT TIME ZONE 'Europe/Bucharest')::date AS day,
                       sum(cash_ron) AS cash, sum(card_ron) AS card, sum(other_ron) AS other
                FROM court_money
                WHERE venue_id = ? AND taken_at >= ? AND taken_at < ?
                GROUP BY day ORDER BY day
                """,
                (rs, i) -> new TakenMoneyDto(
                        rs.getDate("day").toLocalDate(), rs.getInt("cash"), rs.getInt("card"), rs.getInt("other")),
                venueId,
                Timestamp.from(from.atStartOfDay(Availability.ZONE).toInstant()),
                Timestamp.from(to.plusDays(1).atStartOfDay(Availability.ZONE).toInstant()));
    }

    /** What players did that nobody has seen, newest first, until the booking's time has passed. */
    List<PlayerChangeDto> news(UUID venueId) {
        List<String> changes = new ArrayList<>();
        List<Instant> times = new ArrayList<>();
        List<Booking> bookings = jdbc.query(
                "SELECT " + CalendarStore.BOOKING_COLUMNS + """
                , b.player_change, b.player_change_at
                FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id
                WHERE b.venue_id = ? AND b.player_change IS NOT NULL AND b.ends_at > ?
                ORDER BY b.player_change_at DESC, b.id LIMIT ?
                """,
                (rs, i) -> {
                    changes.add(rs.getString("player_change"));
                    times.add(rs.getTimestamp("player_change_at").toInstant());
                    return CalendarStore.BOOKING.mapRow(rs, i);
                },
                venueId,
                Timestamp.from(clock.instant()),
                MOST);
        List<CourtBookingDto> views = views(bookings);
        List<PlayerChangeDto> news = new ArrayList<>();
        for (int i = 0; i < views.size(); i++) {
            news.add(new PlayerChangeDto(
                    PlayerChangeDto.ChangeEnum.fromValue(changes.get(i)),
                    BookingsController.utc(times.get(i)),
                    views.get(i)));
        }
        return news;
    }

    private static CourtBookingDto view(Booking b, Details d) {
        String paidWith = b.paid() ? d.collected().with() : null;
        CourtBookingDto dto = new CourtBookingDto(
                b.id(),
                b.courtId(),
                b.courtName(),
                b.sportId(),
                BookingsController.utc(b.startsAt()),
                BookingsController.utc(b.endsAt()),
                b.lengthMinutes(),
                b.customerName(),
                b.customerPhone(),
                b.priceRon(),
                b.member(),
                b.paid(),
                b.noShow(),
                CourtBookingDto.StatusEnum.fromValue(b.status()),
                CourtBookingDto.SourceEnum.fromValue(b.source()),
                b.version(),
                b.seriesId(),
                d.note(),
                BookingsController.utc(d.addedAt()),
                d.addedBy(),
                d.changedAt() == null ? null : BookingsController.utc(d.changedAt()),
                d.changedBy(),
                d.byPlayer(),
                paidWith == null ? null : CourtBookingDto.PaidWithEnum.fromValue(paidWith),
                new CollectedMoneyDto(
                        d.collected().cash(),
                        d.collected().card(),
                        d.collected().other()),
                d.ownPrice());
        return d.cancelledWithIt() == 0 ? dto : dto.nextCancelled(d.cancelledWithIt());
    }
}
