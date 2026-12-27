package app.courtal.whatsapp;

import app.courtal.common.text.Accents;
import app.courtal.management.Availability;
import app.courtal.management.CalendarStore;
import app.courtal.management.CourtMembers;
import app.courtal.management.CourtPrices;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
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
    private final Clock clock;

    InAppCalendar(CalendarStore store, CourtPrices prices, CourtMembers members, JdbcTemplate jdbc, Clock clock) {
        this.store = store;
        this.prices = prices;
        this.members = members;
        this.jdbc = jdbc;
        this.clock = clock;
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
        CalendarStore.Venue v = store.venue(venueId)
                .filter(CalendarStore.Venue::whatsappEnabled)
                .orElse(null);
        if (v == null || !v.lengthsMinutes().contains(lengthMinutes) || !bookable(v, day)) {
            return List.of();
        }
        return store.free(v, day, sportId, lengthMinutes, earliest(v)).stream()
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
        Optional<CalendarStore.Booking> earlier = store.bookingByIdempotencyKey(idempotencyKey);
        if (earlier.isPresent()) {
            return same(earlier.get(), venueId, b)
                    ? Outcome.of(booking(earlier.get()))
                    : Outcome.refused("idempotency-key-reused");
        }
        CalendarStore.Venue v = store.venue(venueId).orElse(null);
        if (v == null || !v.whatsappEnabled()) {
            return Outcome.refused("whatsapp-off");
        }
        List<CalendarStore.Court> courts = store.courts(venueId, true).stream()
                .filter(c -> c.sportIds().contains(b.sportId()))
                .toList();
        if (courts.isEmpty()) {
            return Outcome.refused("sport-not-offered");
        }
        if (!v.lengthsMinutes().contains(b.lengthMinutes())) {
            return Outcome.refused("length-not-offered");
        }
        ZonedDateTime local = b.startsAt().atZone(Availability.ZONE);
        int minute = local.getHour() * 60 + local.getMinute();
        if (minute % v.slotStepMinutes() != 0 || local.getSecond() != 0) {
            return Outcome.refused("not-on-the-grid");
        }
        if (b.startsAt().isBefore(earliest(v))) {
            return Outcome.refused("too-soon");
        }
        LocalDate day = local.toLocalDate();
        if (!bookable(v, day)) {
            return Outcome.refused("too-far-ahead");
        }
        Optional<Availability.FreeStart> free =
                store.free(v, day, b.sportId(), b.lengthMinutes(), Instant.EPOCH).stream()
                        .filter(f -> f.startsAt().equals(b.startsAt()))
                        .findFirst();
        if (free.isEmpty()) {
            return Outcome.refused(open(courts, day, minute, b.lengthMinutes()) ? "slot-taken" : "closed");
        }
        // The first free court in the venue's order; another player may take it in the same instant.
        boolean member = members.on(venueId, b.customerPhone(), b.startsAt()).isPresent();
        boolean otherPrice = false;
        for (UUID courtId : free.get().courtIds()) {
            CalendarStore.Court court = store.court(courtId).orElseThrow();
            int price = prices.price(court, b.startsAt(), b.lengthMinutes(), member);
            if (b.priceRon() != null && b.priceRon() != price) {
                otherPrice = true;
                continue;
            }
            try {
                return Outcome.of(booking(store.book(new CalendarStore.NewBooking(
                        venueId,
                        courtId,
                        b.sportId(),
                        b.startsAt(),
                        b.lengthMinutes(),
                        "whatsapp",
                        b.customerName(),
                        b.customerPhone(),
                        price,
                        false,
                        idempotencyKey,
                        member))));
            } catch (CalendarStore.SlotTaken e) {
                // Taken meanwhile: the next court.
            } catch (DuplicateKeyException e) {
                // The same request, sent twice at the same instant.
                CalendarStore.Booking same =
                        store.bookingByIdempotencyKey(idempotencyKey).orElseThrow();
                return Outcome.of(booking(same));
            }
        }
        return Outcome.refused(otherPrice ? "price-changed" : "slot-taken");
    }

    @Override
    public List<Booking> upcoming(String phone) {
        return store.upcomingForPhone(phone, 20).stream()
                .map(InAppCalendar::booking)
                .toList();
    }

    @Override
    public Outcome cancel(UUID bookingId) {
        CalendarStore.Booking b = store.booking(bookingId)
                .filter(x -> x.kind().equals("booking") && x.customerPhone() != null)
                .orElse(null);
        if (b == null) {
            return Outcome.refused("booking-not-found");
        }
        if ("cancelled".equals(b.status())) {
            return Outcome.of(booking(b));
        }
        Instant now = clock.instant();
        if (!b.startsAt().isAfter(now)) {
            return Outcome.refused("booking-past");
        }
        CalendarStore.Venue v = store.venue(b.venueId()).orElseThrow();
        if (b.startsAt().isBefore(now.plus(Duration.ofMinutes(v.cancelNoticeMinutes())))) {
            return Outcome.refused("too-late-to-cancel");
        }
        return Outcome.of(booking(store.cancel(bookingId, "customer").orElseThrow()));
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

    private Instant earliest(CalendarStore.Venue v) {
        return clock.instant().plus(Duration.ofMinutes(v.minNoticeMinutes()));
    }

    private boolean bookable(CalendarStore.Venue v, LocalDate day) {
        LocalDate today = LocalDate.now(clock.withZone(Availability.ZONE));
        return !day.isBefore(today) && !day.isAfter(today.plusDays(v.maxDaysAhead()));
    }

    /** Whether any of these courts is open for the whole time, taken or not. */
    private boolean open(List<CalendarStore.Court> courts, LocalDate day, int minute, int length) {
        return courts.stream()
                .anyMatch(c -> store.hoursOn(c, day).stream()
                        .anyMatch(i -> i.opens() <= minute && minute + length <= i.closes()));
    }

    private static boolean same(CalendarStore.Booking b, UUID venueId, NewBooking n) {
        return b.venueId().equals(venueId)
                && b.startsAt().equals(n.startsAt())
                && b.lengthMinutes() == n.lengthMinutes()
                && b.sportId().equals(n.sportId());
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
