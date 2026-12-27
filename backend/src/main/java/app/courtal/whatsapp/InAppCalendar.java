package app.courtal.whatsapp;

import app.courtal.common.text.Accents;
import app.courtal.management.CalendarStore;
import app.courtal.management.CourtMembers;
import app.courtal.management.CourtPrices;
import app.courtal.management.PlayerBookings;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * The venue calendar inside the app (COURTAL-243, decision D31): the bot asks it what its {@link VenueCalendar} asks,
 * and books into the same tables the venue's admins see. Only venues with WhatsApp turned on exist for the bot, and
 * bookings without a phone number are never given to it.
 */
@Component
class InAppCalendar implements VenueCalendar {

    private final CalendarStore store;
    private final CourtPrices prices;
    private final CourtMembers members;
    private final JdbcTemplate jdbc;
    private final PlayerBookings players;

    InAppCalendar(
            CalendarStore store, CourtPrices prices, CourtMembers members, JdbcTemplate jdbc, PlayerBookings players) {
        this.store = store;
        this.prices = prices;
        this.members = members;
        this.jdbc = jdbc;
        this.players = players;
    }

    @Override
    public Optional<Venue> venueBySlug(String slug) {
        return store.venueBySlug(slug)
                .filter(CalendarStore.Venue::whatsappEnabled)
                .map(this::venue);
    }

    @Override
    public List<Venue> searchVenues(String text) {
        List<UUID> ids = jdbc.queryForList("""
                SELECT id FROM managed_venues
                WHERE whatsapp_enabled
                  AND %s LIKE ?
                ORDER BY name
                LIMIT 10
                """.formatted(Accents.sql("name")), UUID.class, Accents.anywhere(text));
        return ids.stream().map(this::venue).flatMap(Optional::stream).toList();
    }

    @Override
    public Optional<Venue> venue(UUID id) {
        return store.venue(id).filter(CalendarStore.Venue::whatsappEnabled).map(this::venue);
    }

    @Override
    public List<Slot> availability(UUID venueId, LocalDate day, String sportId, int lengthMinutes) {
        return store
                .venue(venueId)
                .filter(CalendarStore.Venue::whatsappEnabled)
                .map(v -> players.free(v, day, sportId, lengthMinutes))
                .orElse(List.of())
                .stream()
                .map(f -> new Slot(f.startsAt(), f.endsAt(), f.courtIds()))
                .toList();
    }

    @Override
    public Quote quote(UUID venueId, Slot slot, int lengthMinutes, String phone) {
        CalendarStore.Court court =
                store.court(slot.courtIds().getFirst()).orElseThrow(() -> new Unavailable("The court is gone"));
        Optional<CourtMembers.Member> member = members.on(venueId, phone, slot.startsAt());
        return new Quote(
                court.name(),
                prices.price(court, slot.startsAt(), lengthMinutes, member.isPresent()),
                member.map(CourtMembers.Member::lastDay).orElse(null));
    }

    @Override
    public Outcome book(UUID venueId, NewBooking b, UUID idempotencyKey) {
        return outcome(players.book(
                venueId,
                new PlayerBookings.Player(PlayerBookings.WHATSAPP, null, b.customerName(), b.customerPhone()),
                new PlayerBookings.Wanted(b.sportId(), b.startsAt(), b.lengthMinutes(), b.priceRon()),
                idempotencyKey));
    }

    @Override
    public List<Booking> upcoming(String phone) {
        return store.upcomingForPhone(phone, 20).stream()
                .map(InAppCalendar::booking)
                .toList();
    }

    @Override
    public Outcome cancel(UUID bookingId) {
        return store.booking(bookingId)
                .filter(b -> b.kind().equals("booking") && (b.customerPhone() != null || b.userId() != null))
                .map(b -> outcome(players.cancel(b)))
                .orElse(Outcome.refused("booking-not-found"));
    }

    private static Outcome outcome(PlayerBookings.Outcome o) {
        return o.booking() == null ? Outcome.refused(o.refusal()) : Outcome.of(booking(o.booking()));
    }

    private Venue venue(CalendarStore.Venue v) {
        List<Court> courts = new ArrayList<>();
        for (CalendarStore.Court c : store.courts(v.id(), true)) {
            courts.add(new Court(c.id(), c.name(), c.sportIds()));
        }
        return new Venue(
                v.id(),
                v.slug(),
                v.name(),
                phone(v),
                courts,
                new Rules(
                        "instant",
                        v.slotStepMinutes(),
                        v.lengthsMinutes(),
                        v.minNoticeMinutes(),
                        v.maxDaysAhead(),
                        v.cancelNoticeMinutes()));
    }

    /** The number people book at, from the venue's page in Courtal's list. */
    private String phone(CalendarStore.Venue v) {
        return v.courtalVenueId() == null
                ? null
                : jdbc.queryForList("SELECT phone FROM venues WHERE id = ?", String.class, v.courtalVenueId()).stream()
                        .filter(p -> p != null && !p.isBlank())
                        .findFirst()
                        .orElse(null);
    }

    static Booking booking(CalendarStore.Booking b) {
        return new Booking(
                b.id(),
                b.venueId(),
                b.courtName(),
                b.sportId(),
                b.startsAt(),
                b.endsAt(),
                b.status(),
                b.customerName(),
                b.customerPhone(),
                b.priceRon(),
                b.member());
    }
}
