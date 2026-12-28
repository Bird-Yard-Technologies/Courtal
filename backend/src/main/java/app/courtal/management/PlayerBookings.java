package app.courtal.management;

import app.courtal.common.error.ApiException;
import app.courtal.management.Availability.FreeStart;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.Court;
import app.courtal.management.CalendarStore.Venue;
import app.courtal.management.CourtPrices.Rule;
import app.courtal.safety.Team;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * What players do in a venue's calendar, in the app (COURTAL-274) and on WhatsApp (COURTAL-243): one set of rules for
 * both. Every "no" is a word, the same as in the contract's {@code CourtBookingRefused}. The staff's side is
 * {@link CalendarBookings}.
 */
@Component
public class PlayerBookings {

    public static final String APP = "app";
    public static final String WHATSAPP = "whatsapp";

    /** Coming bookings one player can have at one venue, made in the app. */
    static final int MOST_COMING = 10;

    /** Who books, and where. {@code userId} is for the app; {@code phone} is in E.164, or {@code null}. */
    public record Player(String source, UUID userId, String name, String phone) {}

    /** {@code priceRon} is what the player was told, so that another price is refused; {@code null} if nothing was. */
    public record Wanted(String sportId, Instant startsAt, int lengthMinutes, Integer priceRon) {}

    /** The booking, or why not. */
    public record Outcome(Booking booking, String refusal) {

        /** The booking, or the app's 409 that says why not. */
        public Booking orProblem() {
            if (refusal == null) {
                return booking;
            }
            String type = switch (refusal) {
                case "booking-past", "too-late-to-cancel" -> "too-late-to-change";
                default -> refusal;
            };
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    type,
                    "slot-taken".equals(type) ? "Time taken" : "Not booked",
                    switch (type) {
                        case "slot-taken" -> "Someone has just booked this time.";
                        case "price-changed" -> "The price has changed. Load the times again.";
                        case "closed" -> "The venue is not open for all of that time.";
                        case "too-soon" -> "This time is too close to now.";
                        case "too-far-ahead" -> "This day cannot be booked yet.";
                        case "length-not-offered" -> "This venue does not take bookings of this length.";
                        case "sport-not-offered" -> "This venue has no court for this sport.";
                        case "not-on-the-grid" -> "Bookings do not start at this minute.";
                        case "too-late-to-change" -> "It is too late to change this booking here. Call the venue.";
                        case "booking-cancelled" -> "This booking was cancelled.";
                        case "too-many-bookings" -> "You already have 10 upcoming bookings at this venue.";
                        case "idempotency-key-reused" -> "This key was used for a different booking.";
                        case "app-bookings-off" -> "This venue takes no bookings in Courtal now.";
                        default -> "Nothing was changed.";
                    });
        }

        static Outcome of(Booking booking) {
            return new Outcome(booking, null);
        }

        static Outcome refused(String refusal) {
            return new Outcome(null, refusal);
        }
    }

    /** A start and what it costs; {@code priceRon} is {@code null} when every court is taken. */
    public record Time(Instant startsAt, Instant endsAt, Integer priceRon) {}

    private final CalendarStore store;
    private final CourtPrices prices;
    private final CourtMembers members;
    private final LinkedPhones phones;
    private final Team team;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final ApplicationEventPublisher events;
    private final AppBookingNotifications confirmations;

    PlayerBookings(
            CalendarStore store,
            CourtPrices prices,
            CourtMembers members,
            LinkedPhones phones,
            Team team,
            JdbcTemplate jdbc,
            Clock clock,
            ApplicationEventPublisher events,
            AppBookingNotifications confirmations) {
        this.confirmations = confirmations;
        this.events = events;
        this.store = store;
        this.prices = prices;
        this.members = members;
        this.phones = phones;
        this.team = team;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** The signed-in player, as a venue sees them: their name, and their number if they linked it. */
    public Player inApp(UUID userId) {
        String name = jdbc.queryForObject(
                "SELECT trim(concat_ws(' ', first_name, last_name)) FROM users WHERE id = ?", String.class, userId);
        return new Player(
                APP,
                userId,
                name == null || name.isEmpty() ? "Courtal" : name,
                phones.numberOf(userId).orElse(null));
    }

    // ---------------------------------------------------------------- times

    /** The free starts on a day, with every court that is free. */
    public List<FreeStart> free(Venue v, LocalDate day, String sportId, int lengthMinutes) {
        if (!v.lengthsMinutes().contains(lengthMinutes) || !bookable(v, day)) {
            return List.of();
        }
        return store.free(v, day, sportId, lengthMinutes, earliest(v));
    }

    /**
     * The free and the taken starts on a day, each free one with the price of the court it would get.
     *
     * @param member whether the prices are a member's
     * @param moving the player's booking that would move, whose own time is free for them; or {@code null}
     */
    public List<Time> times(Venue v, LocalDate day, String sportId, int lengthMinutes, boolean member, Booking moving) {
        if (!bookable(v, day)) {
            return List.of();
        }
        List<Rule> rules = prices.rules(v.id());
        List<Court> courts = store.courts(v.id(), true);
        return store.starts(v, day, sportId, lengthMinutes, earliest(v), moving).stream()
                .map(s -> new Time(
                        s.startsAt(),
                        s.endsAt(),
                        s.courtIds().isEmpty()
                                ? null
                                : CourtPrices.price(
                                        rules,
                                        court(courts, s.courtIds().getFirst()),
                                        s.startsAt(),
                                        lengthMinutes,
                                        member)))
                .toList();
    }

    // ---------------------------------------------------------------- booking, moving, cancelling

    /** Books the first free court in the venue's order. The same key sent again gives the booking already made. */
    public Outcome book(UUID venueId, Player player, Wanted w, UUID idempotencyKey) {
        Optional<Booking> earlier = store.bookingByIdempotencyKey(idempotencyKey);
        if (earlier.isPresent()) {
            return repeated(earlier.get(), venueId, player, w);
        }
        Venue v = store.venue(venueId).orElse(null);
        if (v == null || !takes(v, player)) {
            return Outcome.refused(APP.equals(player.source()) ? "app-bookings-off" : "whatsapp-off");
        }
        String refusal = refusal(v, w);
        if (refusal != null) {
            return Outcome.refused(refusal);
        }
        if (coming(venueId, player) >= MOST_COMING) {
            return Outcome.refused("too-many-bookings");
        }
        boolean member = members.on(venueId, player.phone(), w.startsAt()).isPresent();
        return firstCourt(v, w, member, null, (court, price) -> {
            try {
                Booking made = store.book(new CalendarStore.NewBooking(
                        venueId,
                        court,
                        w.sportId(),
                        w.startsAt(),
                        w.lengthMinutes(),
                        player.source(),
                        player.name(),
                        player.phone(),
                        price,
                        false,
                        idempotencyKey,
                        member,
                        player.userId()));
                confirm(v, player, made);
                noLongerWaiting(player, made);
                return Outcome.of(made);
            } catch (DuplicateKeyException e) {
                // The same request, sent twice at the same instant.
                return repeated(store.bookingByIdempotencyKey(idempotencyKey).orElseThrow(), venueId, player, w);
            }
        });
    }

    /** Whoever has a court does not wait for the same hour any more (COURTAL-399). */
    private void noLongerWaiting(Player player, Booking b) {
        if (player.userId() != null) {
            jdbc.update(
                    "DELETE FROM court_alerts WHERE user_id = ? AND venue_id = ? AND told_at IS NULL"
                            + " AND starts_at < ? AND starts_at + length_minutes * interval '1 minute' > ?",
                    player.userId(),
                    b.venueId(),
                    Timestamp.from(b.endsAt()),
                    Timestamp.from(b.startsAt()));
        }
    }

    /**
     * Moves the player's booking to another time at the same venue, for the same sport, on its own court when that is
     * free. The old time is given up only when the new one is theirs.
     */
    public Outcome move(Booking booking, Player player, Wanted w) {
        Booking b = booking;
        // Again when the venue changes the booking in the same instant.
        for (int tries = 0; tries < 3; tries++) {
            if ("cancelled".equals(b.status())) {
                return Outcome.refused("booking-cancelled");
            }
            Venue v = store.venue(b.venueId()).orElseThrow();
            if (!takes(v, player)) {
                return Outcome.refused(APP.equals(player.source()) ? "app-bookings-off" : "whatsapp-off");
            }
            String late = tooLate(v, b);
            String refusal = late != null ? late : refusal(v, w);
            if (refusal != null) {
                return Outcome.refused(refusal);
            }
            boolean member = members.on(v.id(), player.phone(), w.startsAt()).isPresent();
            Booking before = b;
            Outcome moved = firstCourt(
                    v,
                    w,
                    member,
                    before,
                    (court, price) -> store.move(
                                    before, court, w.startsAt(), w.lengthMinutes(), price, member, player.phone())
                            .map(Outcome::of)
                            .orElse(null));
            if (moved != null) {
                if (moved.booking() != null) {
                    confirm(v, player, moved.booking());
                    noLongerWaiting(player, moved.booking());
                    knowsWhereItIs(moved.booking());
                }
                return moved;
            }
            b = store.booking(b.id()).orElseThrow();
        }
        return Outcome.refused("slot-taken");
    }

    /** The organiser cancelled the court of a game that goes on (COURTAL-368), unless the game went with it. */
    public record GameCourtCancelled(UUID gameId) {}

    /** Cancels the player's booking, until the venue's notice. One already cancelled is fine. */
    @Transactional
    public Outcome cancel(Booking b) {
        if ("cancelled".equals(b.status())) {
            return Outcome.of(b);
        }
        String late = tooLate(store.venue(b.venueId()).orElseThrow(), b);
        if (late != null) {
            return Outcome.refused(late);
        }
        gameOf(b.id()).ifPresent(game -> events.publishEvent(new GameCourtCancelled(game)));
        confirmations.forget(b);
        return Outcome.of(store.cancel(b.id(), "customer").orElseThrow());
    }

    /** The venue had just moved it and the player has not heard: they moved it from there, so there is nothing to tell. */
    private void knowsWhereItIs(Booking b) {
        jdbc.update("""
                UPDATE calendar_events SET delivered_at = ?, not_told_at = NULL
                WHERE booking_id = ? AND type = 'booking_moved' AND delivered_at IS NULL
                """, java.sql.Timestamp.from(clock.instant()), b.id());
    }

    /** By email, for what was done in the app; on WhatsApp the bot has just said it. */
    private void confirm(Venue v, Player player, Booking b) {
        if (APP.equals(player.source())) {
            confirmations.confirm(player.userId(), v, b, clock.instant());
        } else {
            confirmations.forget(b);
        }
    }

    /** Until when the player can move or cancel it. */
    static Instant changeUntil(Venue v, Booking b) {
        return b.startsAt().minus(Duration.ofMinutes(v.cancelNoticeMinutes()));
    }

    // ---------------------------------------------------------------- the player's own

    private static final String MINE =
            " b.kind = 'booking' AND (b.user_id = ? OR (b.user_id IS NULL AND b.customer_phone = ?::text))";

    /** One of the player's bookings: made in the app by them, or with their linked number. */
    public Optional<Booking> mine(UUID id, UUID userId, String phone) {
        return jdbc.query(select(MINE + " AND b.id = ?"), CalendarStore.BOOKING, userId, phone, id).stream()
                .findFirst();
    }

    /** The game this court is booked for, if it is still to be played: then only the game can be moved. */
    public Optional<UUID> gameOf(UUID bookingId) {
        return jdbc
                .queryForList(
                        "SELECT id FROM games WHERE court_booking_id = ? AND status = 'scheduled'",
                        UUID.class,
                        bookingId)
                .stream()
                .findFirst();
    }

    /** Why the player cannot move this booking to any time at all; {@code null} when they can. */
    public String whyNotMove(Booking b, Player player) {
        Venue v = store.venue(b.venueId()).orElseThrow();
        if ("cancelled".equals(b.status())) {
            return "booking-cancelled";
        }
        if (gameOf(b.id()).isPresent()) {
            return "booked-for-a-game";
        }
        return takes(v, player) ? tooLate(v, b) : APP.equals(player.source()) ? "app-bookings-off" : "whatsapp-off";
    }

    /** The player's coming bookings, soonest first. */
    public List<Booking> coming(UUID userId, String phone, int limit) {
        return mine(userId, phone, true, null, null, limit);
    }

    /**
     * The player's bookings after {@code afterStart} and {@code afterId}, when given: coming ones soonest first, or the
     * ended and cancelled ones newest first.
     */
    List<Booking> mine(UUID userId, String phone, boolean upcoming, Instant afterStart, UUID afterId, int limit) {
        Timestamp now = Timestamp.from(clock.instant());
        Timestamp after = afterStart == null ? null : Timestamp.from(afterStart);
        String when = upcoming
                ? " AND b.status = 'confirmed' AND b.ends_at > ?"
                : " AND (b.status = 'cancelled' OR b.ends_at <= ?)";
        String page =
                " AND (?::timestamptz IS NULL OR (b.starts_at, b.id) " + (upcoming ? ">" : "<") + " (?, ?::uuid))";
        String order = upcoming ? " ORDER BY b.starts_at, b.id" : " ORDER BY b.starts_at DESC, b.id DESC";
        return jdbc.query(
                select(MINE + when + page + order + " LIMIT ?"),
                CalendarStore.BOOKING,
                userId,
                phone,
                now,
                after,
                after,
                afterId,
                limit);
    }

    /**
     * Before an account is deleted: its coming bookings made in the app are cancelled, so no court is held for nobody,
     * and its name and number go from all of them. Bookings made on WhatsApp are the number's, not the account's.
     */
    public void forget(UUID userId) {
        jdbc.update("DELETE FROM court_alerts WHERE user_id = ?", userId);
        jdbc.update("""
                UPDATE court_bookings SET status = 'cancelled', cancelled_by = 'customer', version = version + 1,
                       changed_at = now(), changed_by = NULL, changed_by_player = TRUE,
                       player_change = 'cancelled', player_change_at = now()
                WHERE user_id = ? AND status = 'confirmed' AND starts_at > ?
                """, userId, Timestamp.from(clock.instant()));
        jdbc.update("""
                UPDATE court_bookings SET customer_name = NULL, customer_phone = NULL, note = NULL, updated_at = now()
                WHERE user_id = ?
                """, userId);
    }

    // ---------------------------------------------------------------- rules

    /** Tries to take a court for a price; {@code null} when the booking has to be read again. */
    private interface Take {
        Outcome on(UUID courtId, int priceRon);
    }

    /** The first free court at the price the player saw; another player may take one in the same instant. */
    private Outcome firstCourt(Venue v, Wanted w, boolean member, Booking moving, Take take) {
        ZonedDateTime local = w.startsAt().atZone(Availability.ZONE);
        LocalDate day = local.toLocalDate();
        Optional<FreeStart> start = store.starts(v, day, w.sportId(), w.lengthMinutes(), Instant.EPOCH, moving).stream()
                .filter(s -> s.startsAt().equals(w.startsAt()))
                .findFirst();
        if (start.isEmpty()) {
            return Outcome.refused("closed");
        }
        boolean otherPrice = false;
        for (UUID courtId : start.get().courtIds()) {
            int price = prices.price(store.court(courtId).orElseThrow(), w.startsAt(), w.lengthMinutes(), member);
            if (w.priceRon() != null && w.priceRon() != price) {
                otherPrice = true;
                continue;
            }
            try {
                return take.on(courtId, price);
            } catch (CalendarStore.SlotTaken e) {
                // Taken meanwhile: the next court.
            }
        }
        return Outcome.refused(otherPrice ? "price-changed" : "slot-taken");
    }

    /** Why the venue does not offer this time at all, taken or not; {@code null} when it does. */
    private String refusal(Venue v, Wanted w) {
        if (store.courts(v.id(), true).stream().noneMatch(c -> c.sportIds().contains(w.sportId()))) {
            return "sport-not-offered";
        }
        if (!v.lengthsMinutes().contains(w.lengthMinutes())) {
            return "length-not-offered";
        }
        ZonedDateTime local = w.startsAt().atZone(Availability.ZONE);
        int minute = local.getHour() * 60 + local.getMinute();
        if (minute % v.slotStepMinutes() != 0 || local.getSecond() != 0 || local.getNano() != 0) {
            return "not-on-the-grid";
        }
        if (w.startsAt().isBefore(earliest(v))) {
            return "too-soon";
        }
        return bookable(v, local.toLocalDate()) ? null : "too-far-ahead";
    }

    private String tooLate(Venue v, Booking b) {
        Instant now = clock.instant();
        if (!b.startsAt().isAfter(now)) {
            return "booking-past";
        }
        return changeUntil(v, b).isBefore(now) ? "too-late-to-cancel" : null;
    }

    private Outcome repeated(Booking b, UUID venueId, Player player, Wanted w) {
        boolean same = b.venueId().equals(venueId)
                && Objects.equals(b.userId(), player.userId())
                && b.startsAt().equals(w.startsAt())
                && b.lengthMinutes() == w.lengthMinutes()
                && b.sportId().equals(w.sportId());
        return same ? Outcome.of(b) : Outcome.refused("idempotency-key-reused");
    }

    /**
     * How many coming bookings the player made here themselves, in the app and on WhatsApp together when their number is
     * linked. Those the venue entered for them, such as a weekly one, do not count.
     */
    private int coming(UUID venueId, Player player) {
        UUID userId = player.userId() != null || player.phone() == null
                ? player.userId()
                : jdbc
                        .queryForList(
                                "SELECT user_id FROM whatsapp_links WHERE '+' || phone = ?", UUID.class, player.phone())
                        .stream()
                        .findFirst()
                        .orElse(null);
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM court_bookings b WHERE" + MINE
                        + " AND b.source IN ('app', 'whatsapp')"
                        + " AND b.venue_id = ? AND b.status = 'confirmed' AND b.ends_at > ?",
                Integer.class,
                userId,
                player.phone(),
                venueId,
                Timestamp.from(clock.instant()));
        return n == null ? 0 : n;
    }

    private boolean takes(Venue v, Player player) {
        return APP.equals(player.source())
                ? v.appBookingsEnabled() || trialFor(v, player.userId())
                : v.whatsappEnabled();
    }

    /** Whether this is a trial calendar and they are of the team, the only ones who may book it (COURTAL-375). */
    public boolean trialFor(Venue v, UUID userId) {
        return v.trialOf() != null && tries(userId);
    }

    /** Whether they may book the trial calendars. */
    public boolean tries(UUID userId) {
        return userId != null && team.has(userId);
    }

    private Instant earliest(Venue v) {
        return clock.instant().plus(Duration.ofMinutes(v.minNoticeMinutes()));
    }

    private boolean bookable(Venue v, LocalDate day) {
        LocalDate today = LocalDate.now(clock.withZone(Availability.ZONE));
        return !day.isBefore(today) && !day.isAfter(today.plusDays(v.maxDaysAhead()));
    }

    private static Court court(List<Court> courts, UUID id) {
        return courts.stream().filter(c -> c.id().equals(id)).findFirst().orElseThrow();
    }

    private static String select(String where) {
        return "SELECT " + CalendarStore.BOOKING_COLUMNS
                + " FROM court_bookings b JOIN managed_courts c ON c.id = b.court_id WHERE" + where;
    }
}
