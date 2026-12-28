package app.courtal.whatsapp;

import app.courtal.common.error.ApiException;
import app.courtal.common.text.Accents;
import app.courtal.management.Availability;
import app.courtal.management.CalendarStore;
import app.courtal.management.CourtMembers;
import app.courtal.management.CourtPrices;
import app.courtal.management.PlayerBookings;
import app.courtal.management.SameTime;
import app.courtal.place.Places;
import app.courtal.user.Language;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * The venue calendar inside the app (COURTAL-243, decision D31): the bot asks it what its {@link VenueCalendar} asks,
 * and books into the same tables the venue's admins see. Only venues with WhatsApp turned on take bookings from the bot, and
 * bookings without a phone number are never given to it.
 *
 * <p>{@link #forAccount} is the same for a signed-in player (COURTAL-302), with the venues that take bookings in the app.
 */
@Component
class InAppCalendar implements VenueCalendar {

    private final CalendarStore store;
    private final CourtPrices prices;
    private final CourtMembers members;
    private final JdbcTemplate jdbc;
    private final PlayerBookings players;
    private final Places places;
    private final SameTime sameTime;
    /** The signed-in player, or {@code null} for the bot. */
    private final UUID account;

    @Autowired
    InAppCalendar(
            CalendarStore store,
            CourtPrices prices,
            CourtMembers members,
            JdbcTemplate jdbc,
            PlayerBookings players,
            Places places,
            SameTime sameTime) {
        this(store, prices, members, jdbc, players, places, sameTime, null);
    }

    private InAppCalendar(
            CalendarStore store,
            CourtPrices prices,
            CourtMembers members,
            JdbcTemplate jdbc,
            PlayerBookings players,
            Places places,
            SameTime sameTime,
            UUID account) {
        this.store = store;
        this.prices = prices;
        this.members = members;
        this.jdbc = jdbc;
        this.players = players;
        this.places = places;
        this.sameTime = sameTime;
        this.account = account;
    }

    @Override
    public VenueCalendar forAccount(UUID userId) {
        return new InAppCalendar(store, prices, members, jdbc, players, places, sameTime, userId);
    }

    /** Whether this player can book there: on WhatsApp or in the app, as the venue turned them on. */
    private boolean takes(CalendarStore.Venue v) {
        return account == null
                ? v.whatsappEnabled()
                : v.appBookingsEnabled() && v.courtalVenueId() != null || players.trialFor(v, account);
    }

    private PlayerBookings.Player player(String name, String phone) {
        return account == null
                ? new PlayerBookings.Player(PlayerBookings.WHATSAPP, null, name, phone)
                : players.inApp(account);
    }

    @Override
    public List<SameTime.Plan> sameTime(String phone, Instant from, Instant to) {
        return account == null ? sameTime.ofPhone(phone, from, to) : sameTime.of(account, from, to, null, null);
    }

    @Override
    public Optional<Venue> venueBySlug(String slug) {
        return store.venueBySlug(slug).filter(this::takes).map(this::venue);
    }

    @Override
    public List<VenueNames.Name> names() {
        return jdbc.query(
                "SELECT id, name FROM managed_venues WHERE " + bookable()
                        + " ORDER BY trial_of IS NOT NULL, name LIMIT 500",
                (rs, i) -> new VenueNames.Name(rs.getObject("id", UUID.class), rs.getString("name")));
    }

    @Override
    public List<City> cities() {
        return jdbc.query(
                """
                SELECT c.id, c.name_en, c.name_ro FROM cities c JOIN venues v ON v.city_id = c.id
                GROUP BY c.id, c.name_en, c.name_ro ORDER BY count(*) DESC, c.id
                """, (rs, i) -> new City(rs.getString("id"), rs.getString("name_en"), rs.getString("name_ro")));
    }

    @Override
    public Optional<City> city(String said) {
        String plain = Texts.fold(said);
        List<City> withVenues = cities();
        // "Cluj" is Cluj-Napoca, not a village with that in its name.
        for (City c : withVenues) {
            String name = Texts.fold(c.nameRo());
            if (name.equals(plain) || Texts.fold(c.nameEn()).equals(plain) || name.startsWith(plain + "-")) {
                return Optional.of(c);
            }
        }
        Optional<City> place = places.search(said, 1, Language.ro).stream()
                .findFirst()
                .flatMap(p -> places.find(p.getId(), Language.en)
                        .map(en -> new City(p.getCityId(), en.getCityName(), p.getCityName())));
        if (place.isPresent()) {
            return place;
        }
        // Heard not quite right.
        Map<UUID, City> byId =
                withVenues.stream().collect(Collectors.toMap(c -> UUID.nameUUIDFromBytes(c.id().getBytes()), c -> c));
        return VenueNames.closest(
                        said,
                        byId.entrySet().stream()
                                .map(e -> new VenueNames.Name(
                                        e.getKey(), e.getValue().nameRo()))
                                .toList())
                .stream()
                .findFirst()
                .map(n -> byId.get(n.id()));
    }

    @Override
    public Optional<City> cityAt(double lat, double lng) {
        try {
            Places.Entry e = places.at(lat, lng);
            return Optional.of(new City(e.cityId(), e.cityNameEn(), e.cityNameRo()));
        } catch (ApiException e) {
            return Optional.empty();
        }
    }

    @Override
    public Map<UUID, String> cityIds() {
        Map<UUID, String> out = new HashMap<>();
        jdbc.query(
                "SELECT m.id, v.city_id FROM managed_venues m JOIN venues v ON v.id IN (m.courtal_venue_id, m.trial_of)",
                rs -> {
                    out.put(rs.getObject("id", UUID.class), rs.getString("city_id"));
                });
        return out;
    }

    @Override
    public List<Listed> listed() {
        List<UUID> here = names().stream().map(VenueNames.Name::id).toList();
        return jdbc.query(
                """
                SELECT v.id, v.name, v.short_name, v.booking_how, v.booking_how_ro, v.address, v.phone,
                       v.city_id, v.booking_url,
                       ARRAY(SELECT s.sport_id FROM venue_sports s WHERE s.venue_id = v.id ORDER BY s.sport_id) AS sports
                FROM venues v
                WHERE NOT EXISTS (SELECT 1 FROM managed_venues m WHERE v.id IN (m.courtal_venue_id, m.trial_of) AND m.id = ANY (?))
                ORDER BY v.name, v.id
                LIMIT 5000
                """,
                (rs, i) -> new Listed(
                        rs.getString("id"),
                        rs.getString("name"),
                        rs.getString("short_name"),
                        List.of((String[]) rs.getArray("sports").getArray()),
                        rs.getString("booking_how"),
                        rs.getString("booking_how_ro"),
                        rs.getString("address"),
                        rs.getString("phone"),
                        rs.getString("city_id"),
                        rs.getString("booking_url")),
                (Object) here.toArray(UUID[]::new));
    }

    /** The venues this player can book, in SQL. The team's trials end once the venue takes bookings itself. */
    private String bookable() {
        if (account == null) {
            return "whatsapp_enabled";
        }
        String open = "app_bookings_enabled AND courtal_venue_id IS NOT NULL";
        return players.tries(account)
                ? "(" + open + " OR trial_of IS NOT NULL AND NOT EXISTS (SELECT 1 FROM managed_venues own"
                        + " WHERE own.courtal_venue_id = managed_venues.trial_of AND own.app_bookings_enabled))"
                : open;
    }

    @Override
    public List<Venue> searchVenues(String text) {
        List<UUID> ids =
                jdbc.queryForList("""
                SELECT id FROM managed_venues
                WHERE %s
                  AND %s LIKE ?
                ORDER BY trial_of IS NOT NULL, name
                LIMIT 10
                """.formatted(bookable(), Accents.sql("name")), UUID.class, Accents.anywhere(text));
        return ids.stream().map(this::venue).flatMap(Optional::stream).toList();
    }

    @Override
    public Optional<Venue> venue(UUID id) {
        return store.venue(id).filter(this::takes).map(this::venue);
    }

    @Override
    public Optional<Venue> venueOf(Booking b) {
        return store.venue(b.venueId()).map(this::venue);
    }

    @Override
    public Optional<Venue> notHere(String slug) {
        return store.venueBySlug(slug)
                .filter(v -> v.courtalVenueId() != null && !takes(v))
                .map(this::venue);
    }

    @Override
    public boolean open(UUID venueId, String sportId, LocalDate day) {
        return store.courts(venueId, true).stream()
                .anyMatch(c ->
                        c.sportIds().contains(sportId) && !store.hoursOn(c, day).isEmpty());
    }

    @Override
    public boolean canStart(UUID venueId, String sportId, int lengthMinutes, Instant startsAt) {
        return store
                .venue(venueId)
                .filter(this::takes)
                .map(v -> players.times(v, Texts.localDay(startsAt), sportId, lengthMinutes, false, null))
                .orElse(List.of())
                .stream()
                .anyMatch(t -> t.startsAt().equals(startsAt));
    }

    @Override
    public List<Slot> availability(UUID venueId, LocalDate day, String sportId, int lengthMinutes) {
        return store
                .venue(venueId)
                .filter(this::takes)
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
        String number = player(null, phone).phone();
        Optional<CourtMembers.Member> member = members.on(venueId, number, slot.startsAt());
        int price = prices.price(court, slot.startsAt(), lengthMinutes, member.isPresent());
        if (member.isPresent()) {
            return new Quote(court.name(), price, member.get().lastDay());
        }
        LocalDate day = Texts.localDay(slot.startsAt());
        LocalDate longAgo = Texts.localDay(Instant.now()).minusMonths(2);
        Optional<CourtMembers.Member> other = members.of(venueId, number)
                .filter(m -> m.lastDay().isAfter(longAgo))
                .filter(m -> prices.price(court, slot.startsAt(), lengthMinutes, true) != price);
        return new Quote(
                court.name(),
                price,
                null,
                other.map(CourtMembers.Member::lastDay)
                        .filter(last -> last.isBefore(day))
                        .orElse(null),
                other.map(CourtMembers.Member::firstDay)
                        .filter(first -> first.isAfter(day))
                        .orElse(null));
    }

    @Override
    public Info info(UUID venueId, LocalDate day) {
        CalendarStore.Venue v = store.venue(venueId).orElseThrow(() -> new Unavailable("The venue is gone"));
        List<CourtInfo> courts = new ArrayList<>();
        for (CalendarStore.Court c : store.courts(venueId, true)) {
            List<DayInfo> days = new ArrayList<>();
            for (LocalDate d = day; d.isBefore(day.plusWeeks(1)); d = d.plusDays(1)) {
                List<Availability.Interval> open = store.hoursOn(c, d);
                days.add(new DayInfo(
                        d,
                        open.stream().map(i -> hours(i.opens(), i.closes())).toList(),
                        open.isEmpty()
                                ? store.closedReason(c, d)
                                        .filter(r -> !r.isBlank())
                                        .orElse(null)
                                : null));
            }
            courts.add(new CourtInfo(
                    c.name(),
                    c.sportIds(),
                    c.surface(),
                    c.indoor(),
                    days,
                    prices.onDay(c, day, store.hoursOn(c, day)).stream()
                            .map(p -> new PriceInfo(
                                    hours(p.fromMinute(), p.toMinute()), p.perHourRon(), p.memberPerHourRon()))
                            .toList()));
        }
        return new Info(listed(v, "address"), v.about(), courts);
    }

    private static String hours(int from, int to) {
        return "%02d:%02d-%02d:%02d".formatted(from / 60, from % 60, to / 60, to % 60);
    }

    @Override
    public Outcome book(UUID venueId, NewBooking b, UUID idempotencyKey) {
        return outcome(players.book(
                venueId,
                player(b.customerName(), b.customerPhone()),
                new PlayerBookings.Wanted(b.sportId(), b.startsAt(), b.lengthMinutes(), b.priceRon()),
                idempotencyKey));
    }

    @Override
    public List<Booking> upcoming(String phone) {
        List<CalendarStore.Booking> mine = account == null
                ? store.upcomingForPhone(phone, 20)
                : players.coming(account, player(null, null).phone(), 20);
        return mine.stream().map(InAppCalendar::booking).toList();
    }

    @Override
    public Outcome cancel(UUID bookingId) {
        return own(bookingId).map(b -> outcome(players.cancel(b))).orElse(Outcome.refused("booking-not-found"));
    }

    @Override
    public Optional<Booking> bookedWith(UUID idempotencyKey) {
        return store.bookingByIdempotencyKey(idempotencyKey).map(InAppCalendar::booking);
    }

    @Override
    public Outcome move(
            Booking old, Instant startsAt, int lengthMinutes, String phone, Integer priceRon, UUID idempotencyKey) {
        if (players.gameOf(old.id()).isPresent()) {
            return Outcome.refused("booked-for-a-game");
        }
        return own(old.id())
                .map(b -> outcome(players.move(
                        b,
                        player(old.customerName(), phone),
                        new PlayerBookings.Wanted(b.sportId(), startsAt, lengthMinutes, priceRon))))
                .orElse(Outcome.refused("booking-not-found"));
    }

    @Override
    public List<Slot> timesToMoveTo(Booking old, LocalDate day) {
        CalendarStore.Booking b = own(old.id()).orElse(null);
        if (b == null) {
            return List.of();
        }
        CalendarStore.Venue v = store.venue(b.venueId()).orElseThrow();
        int length = (int) Duration.between(old.startsAt(), old.endsAt()).toMinutes();
        return players.times(v, day, b.sportId(), length, false, b).stream()
                .filter(t -> t.priceRon() != null && !t.startsAt().equals(old.startsAt()))
                .map(t -> new Slot(t.startsAt(), t.endsAt(), List.of()))
                .toList();
    }

    @Override
    public MovePrice movePrice(Booking old, Instant startsAt, int lengthMinutes) {
        CalendarStore.Booking b = own(old.id()).orElse(null);
        if (b == null) {
            return new MovePrice(null, "booking-not-found");
        }
        String refusal = players.whyNotMove(b, player(b.customerName(), b.customerPhone()));
        if (refusal != null) {
            return new MovePrice(null, refusal);
        }
        CalendarStore.Venue v = store.venue(b.venueId()).orElseThrow();
        String phone = account == null ? b.customerPhone() : player(null, null).phone();
        boolean member = members.on(v.id(), phone, startsAt).isPresent();
        return players.times(v, Texts.localDay(startsAt), b.sportId(), lengthMinutes, member, b).stream()
                .filter(t -> t.startsAt().equals(startsAt) && t.priceRon() != null)
                .findFirst()
                .map(t -> new MovePrice(t.priceRon(), null))
                .orElse(new MovePrice(null, null));
    }

    /** A player's booking; for a signed-in player only their own. */
    private Optional<CalendarStore.Booking> own(UUID id) {
        return (account == null
                        ? store.booking(id)
                        : players.mine(id, account, player(null, null).phone()))
                .filter(b -> b.kind().equals("booking") && (b.customerPhone() != null || b.userId() != null));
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
                listed(v, "phone"),
                courts,
                new Rules(
                        "instant",
                        v.slotStepMinutes(),
                        v.lengthsMinutes(),
                        v.minNoticeMinutes(),
                        v.maxDaysAhead(),
                        v.cancelNoticeMinutes()));
    }

    /** The number people book at, or the address, from the venue's page in Courtal's list. */
    private String listed(CalendarStore.Venue v, String column) {
        return v.listedAs() == null
                ? null
                : jdbc
                        .queryForList("SELECT " + column + " FROM venues WHERE id = ?", String.class, v.listedAs())
                        .stream()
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
                b.member(),
                b.paid());
    }
}
