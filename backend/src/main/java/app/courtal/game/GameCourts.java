package app.courtal.game;

import app.courtal.api.model.GameCourtDto;
import app.courtal.api.model.GameCourtInputDto;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.management.CalendarStore;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.Venue;
import app.courtal.management.PlayerBookings;
import app.courtal.management.PlayerBookings.Player;
import app.courtal.management.PlayerBookings.Wanted;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * The court of a game (COURTAL-275, decision D35): booked together with it, or a booking the organiser already has. It
 * runs inside the game's own transaction, so a court that cannot be had leaves no game, and the other way round. Only
 * this game has the court, not the next ones of its series.
 */
@Component
class GameCourts {

    /** Where and when a game is, to see whether an edit moved it. */
    record Place(String venueId, String sportId, Instant startsAt, int lengthMinutes) {

        static Place of(Game g) {
            return new Place(g.getVenueId(), g.getSportId(), g.getStartsAt(), g.getLengthMinutes());
        }
    }

    private final CalendarStore store;
    private final PlayerBookings bookings;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    GameCourts(CalendarStore store, PlayerBookings bookings, JdbcTemplate jdbc, Clock clock) {
        this.store = store;
        this.bookings = bookings;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** The game already made with this key, when a request that got no answer is sent again. */
    Optional<UUID> madeWith(UUID organiserId, GameCourtInputDto in) {
        if (in == null || in.getIdempotencyKey() == null) {
            return Optional.empty();
        }
        return jdbc.queryForList("""
                        SELECT g.id FROM games g JOIN court_bookings b ON b.id = g.court_booking_id
                        WHERE b.idempotency_key = ? AND g.organiser_id = ?
                        """, UUID.class, in.getIdempotencyKey(), organiserId).stream()
                .findFirst();
    }

    /** Gives a new or changed game its court, as asked. {@code before} is where it was, or {@code null} for a new one. */
    void set(UUID organiserId, Game game, GameCourtInputDto in, Place before) {
        Booking has = of(game).orElse(null);
        if (in == null) {
            boolean moved = !Place.of(game).equals(before);
            if (has != null && moved && !fits(has, game)) {
                throw conflict(
                        "court-booked",
                        "Court booked",
                        "This game has a court booked for the old time. Say what happens to it.");
            }
            if (has == null) {
                // The form said that there is no court: a cancelled one is not talked about any more.
                game.setCourtBookingId(null);
            }
            return;
        }
        switch (in.getAction()) {
            case BOOK -> game.setCourtBookingId(book(organiserId, game, in).id());
            case USE -> game.setCourtBookingId(use(organiserId, game, in).id());
            case MOVE -> move(organiserId, game, in, has);
            case LEAVE -> game.setCourtBookingId(null);
            case CANCEL -> {
                if (has != null) {
                    bookings.cancel(has).orProblem();
                }
                game.setCourtBookingId(null);
            }
        }
    }

    /** Lets go of a cancelled game's court, or cancels it too. */
    void gameCancelled(Game game, boolean cancelCourt) {
        if (cancelCourt) {
            of(game).ifPresent(b -> bookings.cancel(b).orProblem());
        }
        game.setCourtBookingId(null);
    }

    /** For the game sheet; the booking itself is only the organiser's. {@code null} when no court is booked. */
    GameCourtDto view(Game game, boolean organiser) {
        return of(game).map(b -> new GameCourtDto(
                        organiser ? b.id() : null,
                        b.courtName(),
                        GameMapper.utc(b.startsAt()),
                        GameMapper.utc(b.endsAt())))
                .orElse(null);
    }

    /** Whether the court it had was cancelled, and the game is as it was (COURTAL-418). */
    boolean cancelled(Game game) {
        return game.getStatus() == GameStatus.scheduled && game.getCourtBookingId() != null && of(game).isEmpty();
    }

    private Optional<Booking> of(Game game) {
        return game.getCourtBookingId() == null
                ? Optional.empty()
                : store.booking(game.getCourtBookingId()).filter(b -> "confirmed".equals(b.status()));
    }

    private Booking book(UUID organiserId, Game game, GameCourtInputDto in) {
        if (in.getPriceRon() == null) {
            throw ProblemHandler.fieldProblem("courtBooking.priceRon", "Send the price the player saw.");
        }
        if (in.getIdempotencyKey() == null) {
            throw ProblemHandler.fieldProblem("courtBooking.idempotencyKey", "Send a new key for each booking.");
        }
        Venue venue = game.getVenueId() == null
                ? null
                : store.appVenues().stream()
                        .filter(v -> v.courtalVenueId().equals(game.getVenueId()))
                        .findFirst()
                        .orElse(null);
        if (venue == null) {
            throw ProblemHandler.fieldProblem("courtBooking", "This venue cannot be booked in Courtal.");
        }
        return bookings.book(venue.id(), bookings.inApp(organiserId), wanted(game, in), in.getIdempotencyKey())
                .orProblem();
    }

    private Booking use(UUID organiserId, Game game, GameCourtInputDto in) {
        if (in.getBookingId() == null) {
            throw ProblemHandler.fieldProblem("courtBooking.bookingId", "Choose one of your bookings.");
        }
        Player me = bookings.inApp(organiserId);
        Booking b = bookings.mine(in.getBookingId(), organiserId, me.phone())
                .filter(x -> "confirmed".equals(x.status()) && x.endsAt().isAfter(clock.instant()))
                .orElseThrow(() -> ProblemHandler.fieldProblem(
                        "courtBooking.bookingId", "This is not one of your coming bookings."));
        if (!fits(b, game)) {
            throw ProblemHandler.fieldProblem(
                    "courtBooking.bookingId", "The game has to be where and when the court is booked.");
        }
        List<UUID> others = jdbc.queryForList(
                "SELECT id FROM games WHERE court_booking_id = ? AND id <> ?", UUID.class, b.id(), game.getId());
        if (!others.isEmpty()) {
            throw conflict("booked-for-a-game", "Booked for a game", "Another game is already played on this court.");
        }
        return b;
    }

    private void move(UUID organiserId, Game game, GameCourtInputDto in, Booking has) {
        if (has == null) {
            throw conflict("booking-cancelled", "Booking cancelled", "This game has no court booked any more.");
        }
        if (in.getPriceRon() == null) {
            throw ProblemHandler.fieldProblem("courtBooking.priceRon", "Send the price the player saw.");
        }
        Venue venue = store.venue(has.venueId()).orElseThrow();
        if (game.getStartsAt() == null
                || !Objects.equals(venue.courtalVenueId(), game.getVenueId())
                || !has.sportId().equals(game.getSportId())) {
            throw ProblemHandler.fieldProblem(
                    "courtBooking.action", "A court only moves to another time at the same venue, for the same sport.");
        }
        bookings.move(has, bookings.inApp(organiserId), wanted(game, in)).orProblem();
    }

    private static Wanted wanted(Game game, GameCourtInputDto in) {
        if (game.getStartsAt() == null) {
            throw ProblemHandler.fieldProblem("courtBooking", "Choose the day and the time first.");
        }
        return new Wanted(game.getSportId(), game.getStartsAt(), game.getLengthMinutes(), in.getPriceRon());
    }

    private boolean fits(Booking b, Game game) {
        return b.startsAt().equals(game.getStartsAt())
                && b.lengthMinutes() == game.getLengthMinutes()
                && b.sportId().equals(game.getSportId())
                && game.getVenueId() != null
                && game.getVenueId()
                        .equals(store.venue(b.venueId()).orElseThrow().courtalVenueId());
    }

    private static ApiException conflict(String type, String title, String detail) {
        return new ApiException(HttpStatus.CONFLICT, type, title, detail);
    }
}
