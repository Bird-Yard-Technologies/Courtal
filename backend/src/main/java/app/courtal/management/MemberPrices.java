package app.courtal.management;

import app.courtal.management.CalendarBookings.BookingChange;
import app.courtal.management.CalendarStore.Booking;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * The bookings a customer already had when their membership began, was renewed or ended (COURTAL-408). They keep their
 * price until the staff say otherwise. Those with something collected, or with a price of the staff's own, always do.
 */
@Component
class MemberPrices {

    /** What the coming unpaid bookings cost together, and what they would with the membership as it is now. */
    record OldPrices(int bookings, int nowRon, int newRon) {}

    private record Old(Booking booking, int price) {}

    private final CalendarStore store;
    private final CalendarBookings bookings;
    private final CourtMembers members;
    private final CourtPrices prices;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    MemberPrices(
            CalendarStore store,
            CalendarBookings bookings,
            CourtMembers members,
            CourtPrices prices,
            JdbcTemplate jdbc,
            Clock clock) {
        this.store = store;
        this.bookings = bookings;
        this.members = members;
        this.prices = prices;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** With {@code change}, they get the new price at once. */
    @Transactional
    public OldPrices check(UUID venueId, List<String> phones, boolean change) {
        List<Old> old = old(venueId, phones);
        if (change) {
            for (Old o : old) {
                bookings.change(
                        venueId,
                        o.booking().id(),
                        new BookingChange(
                                o.booking().version(),
                                null,
                                null,
                                null,
                                null,
                                null,
                                null,
                                null,
                                null,
                                null,
                                null,
                                null,
                                true,
                                false,
                                null));
            }
        }
        return new OldPrices(
                old.size(),
                old.stream().mapToInt(o -> o.booking().priceRon()).sum(),
                old.stream().mapToInt(Old::price).sum());
    }

    private List<Old> old(UUID venueId, List<String> phones) {
        String[] numbers = phones.stream()
                .flatMap(p -> Phones.normalize(p).stream())
                .distinct()
                .toArray(String[]::new);
        return jdbc
                .query(
                        "SELECT " + CalendarStore.BOOKING_COLUMNS + """
                         FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id
                        WHERE b.venue_id = ? AND b.customer_phone = ANY (?) AND b.starts_at > ?
                          AND b.kind = 'booking' AND b.status = 'confirmed' AND NOT b.paid AND NOT b.own_price
                          AND b.collected_cash_ron + b.collected_card_ron + b.collected_other_ron = 0
                        ORDER BY b.starts_at
                        """,
                        CalendarStore.BOOKING,
                        venueId,
                        numbers,
                        Timestamp.from(clock.instant()))
                .stream()
                .filter(b -> member(b) != b.member())
                .map(b -> new Old(
                        b,
                        prices.price(
                                store.court(b.courtId()).orElseThrow(), b.startsAt(), b.lengthMinutes(), member(b))))
                .filter(o -> o.price() != o.booking().priceRon())
                .toList();
    }

    private boolean member(Booking b) {
        return members.on(b.venueId(), b.customerPhone(), b.startsAt()).isPresent();
    }
}
