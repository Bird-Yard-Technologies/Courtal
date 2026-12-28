package app.courtal.whatsapp;

import app.courtal.management.SameTime;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * A venue calendar in memory with one demo venue (slug {@code demo}), for testing the bot's conversation without a
 * database. It follows the same rules as the real one ({@code InAppCalendar}): opening hours, the slot grid, notice,
 * days ahead and no overlaps.
 */
class DemoCalendar implements VenueCalendar {

    static final ZoneId ZONE = ZoneId.of("Europe/Bucharest");
    static final UUID VENUE_ID = UUID.fromString("0b9c6f5e-4a51-4d8e-9a3f-5d0a1c2e7b10");
    private static final LocalTime OPENS = LocalTime.of(8, 0);
    private static final LocalTime CLOSES = LocalTime.of(22, 0);
    /** The Sunday of the tests' week, unless a test closes another day. */
    LocalDate closed = LocalDate.of(2026, 12, 20);

    /** What the player already has, for every time a test asks about. */
    List<SameTime.Plan> already = List.of();

    @Override
    public List<SameTime.Plan> sameTime(String phone, Instant from, Instant to) {
        return already;
    }

    static final Venue VENUE = new Venue(
            VENUE_ID,
            "demo",
            "Baza demo Courtal",
            "0264 000 000",
            List.of(
                    new Court(UUID.fromString("6f1e2d3c-1111-4a2b-8c9d-0e1f2a3b4c5d"), "Teren 1", List.of("tennis")),
                    new Court(
                            UUID.fromString("6f1e2d3c-2222-4a2b-8c9d-0e1f2a3b4c5d"),
                            "Teren 2",
                            List.of("tennis", "padel")),
                    new Court(UUID.fromString("6f1e2d3c-3333-4a2b-8c9d-0e1f2a3b4c5d"), "Teren 3", List.of("football"))),
            new Rules("instant", 30, List.of(60, 90, 120), 60, 14, 240));

    private final Clock clock;
    private final List<Booking> bookings = new ArrayList<>();
    private final Map<UUID, UUID> byIdempotencyKey = new HashMap<>();

    DemoCalendar(Clock clock) {
        this.clock = clock;
    }

    /** A second venue, with padel only and nothing to book, for the tests that change venues. */
    static final Venue SECOND = new Venue(
            UUID.fromString("0b9c6f5e-4a51-4d8e-9a3f-5d0a1c2e7b11"),
            "vecina",
            "Baza Vecină",
            "0264 000 001",
            List.of(new Court(UUID.fromString("6f1e2d3c-4444-4a2b-8c9d-0e1f2a3b4c5d"), "Teren P", List.of("padel"))),
            VENUE.rules());

    boolean withSecond;

    /** A day the tennis courts are closed, while the others are open. */
    LocalDate noTennis;

    /** What the player with a membership that is not valid then is told. */
    LocalDate membershipEnds;

    LocalDate membershipStarts;

    @Override
    public boolean open(UUID venueId, String sportId, LocalDate day) {
        return !("tennis".equals(sportId) && day.equals(noTennis)) && VenueCalendar.super.open(venueId, sportId, day);
    }

    @Override
    public MovePrice movePrice(Booking old, Instant startsAt, int lengthMinutes) {
        if (old.startsAt()
                .isBefore(clock.instant().plus(Duration.ofMinutes(VENUE.rules().cancelNoticeMinutes())))) {
            return new MovePrice(null, "too-late-to-cancel");
        }
        boolean free =
                availability(old.venueId(), startsAt.atZone(ZONE).toLocalDate(), old.sportId(), lengthMinutes).stream()
                        .anyMatch(s -> s.startsAt().equals(startsAt));
        return new MovePrice(free ? perHour * lengthMinutes / 60 : null, null);
    }

    private List<Venue> venues() {
        return withSecond ? List.of(VENUE, SECOND) : List.of(VENUE);
    }

    @Override
    public Optional<Venue> venueBySlug(String slug) {
        return venues().stream().filter(v -> v.slug().equals(slug)).findFirst();
    }

    @Override
    public List<VenueNames.Name> names() {
        return venues().stream().map(v -> new VenueNames.Name(v.id(), v.name())).toList();
    }

    @Override
    public List<Venue> searchVenues(String text) {
        return venues().stream()
                .filter(v -> fold(v.name()).contains(fold(text)))
                .toList();
    }

    /** 100 lei an hour, 140 from 18:00 and 120 for members then; closed on the Sunday of the tests' week. */
    @Override
    public Info info(UUID venueId, LocalDate day) {
        List<DayInfo> days = new ArrayList<>();
        for (LocalDate d = day; d.isBefore(day.plusWeeks(1)); d = d.plusDays(1)) {
            boolean shut = d.equals(closed);
            days.add(new DayInfo(d, shut ? List.of() : List.of("08:00-22:00"), shut ? "Turneu" : null));
        }
        List<PriceInfo> prices =
                List.of(new PriceInfo("08:00-18:00", 100, 100), new PriceInfo("18:00-22:00", 140, 120));
        return new Info(
                "Strada Exemplu 1, Cluj-Napoca",
                "Parcare gratuită.",
                VENUE.courts().stream()
                        .map(c -> new CourtInfo(c.name(), c.sportIds(), "clay", null, days, prices))
                        .toList());
    }

    @Override
    public Optional<Venue> venue(UUID id) {
        return venues().stream().filter(v -> v.id().equals(id)).findFirst();
    }

    @Override
    public boolean canStart(UUID venueId, String sportId, int lengthMinutes, Instant startsAt) {
        LocalTime t = startsAt.atZone(ZONE).toLocalTime();
        return t.getMinute() % VENUE.rules().slotStepMinutes() == 0
                && !t.isBefore(OPENS)
                && !t.isAfter(CLOSES.minusMinutes(lengthMinutes));
    }

    @Override
    public synchronized List<Slot> availability(UUID venueId, LocalDate day, String sportId, int lengthMinutes) {
        if (!VENUE_ID.equals(venueId) || !VENUE.rules().lengthsMinutes().contains(lengthMinutes)) {
            return List.of();
        }
        Instant now = clock.instant();
        LocalDate today = LocalDate.now(clock.withZone(ZONE));
        if (day.equals(closed)
                || "tennis".equals(sportId) && day.equals(noTennis)
                || day.isBefore(today)
                || day.isAfter(today.plusDays(VENUE.rules().maxDaysAhead()))) {
            return List.of();
        }
        List<Slot> slots = new ArrayList<>();
        for (LocalTime t = OPENS;
                !t.plusMinutes(lengthMinutes).isAfter(CLOSES)
                        && !t.plusMinutes(lengthMinutes).equals(LocalTime.MIDNIGHT);
                t = t.plusMinutes(VENUE.rules().slotStepMinutes())) {
            Instant start = day.atTime(t).atZone(ZONE).toInstant();
            Instant end = start.plus(Duration.ofMinutes(lengthMinutes));
            if (start.isBefore(now.plus(Duration.ofMinutes(VENUE.rules().minNoticeMinutes())))) {
                continue;
            }
            List<UUID> free = VENUE.courts().stream()
                    .filter(c -> c.sportIds().contains(sportId))
                    .filter(c -> isFree(c, start, end))
                    .map(Court::id)
                    .toList();
            if (!free.isEmpty()) {
                slots.add(new Slot(start, end, free));
            }
        }
        return slots;
    }

    /** 100 lei an hour for everyone. */
    int perHour = 100;

    @Override
    public Quote quote(UUID venueId, Slot slot, int lengthMinutes, String phone) {
        String court = VENUE.courts().stream()
                .filter(c -> c.id().equals(slot.courtIds().getFirst()))
                .findFirst()
                .orElseThrow()
                .name();
        return new Quote(court, perHour * lengthMinutes / 60, null, membershipEnds, membershipStarts);
    }

    @Override
    public synchronized Outcome book(UUID venueId, NewBooking b, UUID idempotencyKey) {
        UUID earlier = byIdempotencyKey.get(idempotencyKey);
        if (earlier != null) {
            return bookings.stream()
                    .filter(x -> x.id().equals(earlier))
                    .findFirst()
                    .map(Outcome::of)
                    .orElseThrow();
        }
        LocalDate day = b.startsAt().atZone(ZONE).toLocalDate();
        Optional<Slot> slot = availability(venueId, day, b.sportId(), b.lengthMinutes()).stream()
                .filter(s -> s.startsAt().equals(b.startsAt()))
                .findFirst();
        if (slot.isEmpty()) {
            return Outcome.refused("slot-taken");
        }
        int price = perHour * b.lengthMinutes() / 60;
        if (b.priceRon() != null && b.priceRon() != price) {
            return Outcome.refused("price-changed");
        }
        Court court = VENUE.courts().stream()
                .filter(c -> c.id().equals(slot.get().courtIds().getFirst()))
                .findFirst()
                .orElseThrow();
        Booking made = new Booking(
                UUID.randomUUID(),
                venueId,
                court.name(),
                b.sportId(),
                b.startsAt(),
                b.startsAt().plus(Duration.ofMinutes(b.lengthMinutes())),
                "confirmed",
                b.customerName(),
                b.customerPhone(),
                price,
                false,
                false);
        bookings.add(made);
        byIdempotencyKey.put(idempotencyKey, made.id());
        return Outcome.of(made);
    }

    @Override
    public synchronized Optional<Booking> bookedWith(UUID idempotencyKey) {
        UUID id = byIdempotencyKey.get(idempotencyKey);
        return bookings.stream().filter(b -> b.id().equals(id)).findFirst();
    }

    @Override
    public synchronized List<Booking> upcoming(String phone) {
        Instant now = clock.instant();
        return bookings.stream()
                .filter(b -> b.customerPhone().equals(phone))
                .filter(b -> holds(b) && b.endsAt().isAfter(now))
                .sorted(Comparator.comparing(Booking::startsAt))
                .limit(20)
                .toList();
    }

    /** The venue moves a booking: it stays the same one, as in the real calendar. */
    synchronized void venueMoves(UUID bookingId, Instant startsAt) {
        bookings.replaceAll(b -> !b.id().equals(bookingId)
                ? b
                : new Booking(
                        b.id(),
                        b.venueId(),
                        b.courtName(),
                        b.sportId(),
                        startsAt,
                        startsAt.plus(Duration.between(b.startsAt(), b.endsAt())),
                        b.status(),
                        b.customerName(),
                        b.customerPhone(),
                        b.priceRon(),
                        b.member(),
                        b.paid()));
    }

    /** The venue marks a booking as paid. */
    synchronized void venueIsPaid(UUID bookingId) {
        bookings.replaceAll(b -> !b.id().equals(bookingId)
                ? b
                : new Booking(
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
                        b.member(),
                        true));
    }

    @Override
    public synchronized Outcome cancel(UUID bookingId) {
        for (int i = 0; i < bookings.size(); i++) {
            Booking b = bookings.get(i);
            if (!b.id().equals(bookingId)) {
                continue;
            }
            if ("cancelled".equals(b.status())) {
                return Outcome.of(b);
            }
            Instant now = clock.instant();
            if (!b.startsAt().isAfter(now)) {
                return Outcome.refused("booking-past");
            }
            if (b.startsAt().isBefore(now.plus(Duration.ofMinutes(VENUE.rules().cancelNoticeMinutes())))) {
                return Outcome.refused("too-late-to-cancel");
            }
            Booking cancelled = new Booking(
                    b.id(),
                    b.venueId(),
                    b.courtName(),
                    b.sportId(),
                    b.startsAt(),
                    b.endsAt(),
                    "cancelled",
                    b.customerName(),
                    b.customerPhone(),
                    b.priceRon(),
                    b.member(),
                    b.paid());
            bookings.set(i, cancelled);
            return Outcome.of(cancelled);
        }
        return Outcome.refused("booking-not-found");
    }

    private boolean isFree(Court court, Instant start, Instant end) {
        return bookings.stream()
                .filter(DemoCalendar::holds)
                .filter(b -> b.courtName().equals(court.name()))
                .noneMatch(b -> b.startsAt().isBefore(end) && start.isBefore(b.endsAt()));
    }

    private static boolean holds(Booking b) {
        return "confirmed".equals(b.status()) || "pending".equals(b.status());
    }

    static String fold(String s) {
        return Normalizer.normalize(s == null ? "" : s, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .trim();
    }
}
