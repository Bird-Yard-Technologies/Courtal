package app.courtal.management;

import app.courtal.management.CalendarEventHandler.CalendarEvent;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.notification.CourtReminderTimes.Moment;
import app.courtal.notification.NotificationTexts;
import app.courtal.notification.NotificationType;
import app.courtal.notification.Notifications;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Tells a player in Courtal what the venue did to a court they booked in the app (COURTAL-274), or to the court of a
 * game they organise, wherever it was booked (COURTAL-275).
 */
@Component
class AppBookingNotifications {

    private record Game(UUID id, UUID organiserId, Instant startsAt, int lengthMinutes) {}

    private final Notifications notifications;
    private final CalendarStore store;
    private final JdbcTemplate jdbc;

    AppBookingNotifications(Notifications notifications, CalendarStore store, JdbcTemplate jdbc) {
        this.notifications = notifications;
        this.store = store;
        this.jdbc = jdbc;
    }

    /**
     * Returns whether someone was told.
     *
     * @param instead WhatsApp could not tell them: the account their number is linked to hears it here
     */
    boolean handle(CalendarEvent event, boolean instead) {
        Booking b = event.booking();
        Game game = gameOf(b.id());
        UUID player = game != null ? game.organiserId() : b.userId();
        if (player == null && instead) {
            player = jdbc
                    .queryForList(
                            "SELECT user_id FROM whatsapp_links WHERE '+' || phone = ?", UUID.class, b.customerPhone())
                    .stream()
                    .findFirst()
                    .orElse(null);
        }
        if (player == null) {
            // Booked on WhatsApp, or the account was deleted meanwhile.
            return false;
        }
        notifications.forgetCourtConfirmation(b.id());
        String venue = store.venue(b.venueId()).orElseThrow().name();
        ZonedDateTime start = b.startsAt().atZone(Availability.ZONE);
        boolean moved = event.type().equals("booking_moved");
        boolean back = event.type().equals("booking_restored");
        boolean gameIsOff = game != null
                && (!moved && !back
                        || !b.startsAt().equals(game.startsAt())
                        || b.lengthMinutes() != game.lengthMinutes());
        notifications.notifyAboutCourt(
                player,
                moved || back ? NotificationType.court_booking_moved : NotificationType.court_booking_cancelled,
                game == null ? null : game.id(),
                b.id(),
                lang -> back
                        ? NotificationTexts.courtBookingRestored(lang, venue, start, b.courtName(), gameIsOff)
                        : moved
                                ? NotificationTexts.courtBookingMoved(
                                        lang,
                                        venue,
                                        start,
                                        b.endsAt().atZone(Availability.ZONE),
                                        b.courtName(),
                                        event.newPriceRon(),
                                        gameIsOff)
                                : NotificationTexts.courtBookingCancelled(
                                        lang, venue, start, b.paid() && b.priceRon() > 0, gameIsOff));
        return true;
    }

    /** Confirms what the player booked, or moved, in the app (COURTAL-373). */
    void confirm(UUID player, CalendarStore.Venue v, Booking b, Instant now) {
        Instant until = PlayerBookings.changeUntil(v, b);
        notifications.confirmCourt(
                player,
                b.id(),
                lang -> NotificationTexts.courtBookingMade(
                        lang,
                        v.name(),
                        b.courtName(),
                        b.startsAt().atZone(Availability.ZONE),
                        b.endsAt().atZone(Availability.ZONE),
                        b.priceRon(),
                        until.isAfter(now) ? until.atZone(Availability.ZONE) : null));
    }

    /** The player moved it elsewhere or cancelled it. */
    void forget(Booking b) {
        notifications.forgetCourtConfirmation(b.id());
    }

    /** Reminds whoever booked it (COURTAL-280). */
    void remind(UUID player, Booking b, Moment moment, Instant now) {
        String venue = store.venue(b.venueId()).orElseThrow().name();
        ZonedDateTime start = b.startsAt().atZone(Availability.ZONE);
        Game game = gameOf(b.id());
        notifications.remindOfCourt(
                player,
                game == null ? null : game.id(),
                b.id(),
                moment + ":" + b.startsAt().getEpochSecond(),
                lang -> NotificationTexts.courtReminder(
                        lang, venue, b.courtName(), start, LocalDate.ofInstant(now, Availability.ZONE)));
    }

    private Game gameOf(UUID bookingId) {
        return jdbc
                .query(
                        """
                        SELECT id, organiser_id, starts_at, length_minutes FROM games
                        WHERE court_booking_id = ? AND status = 'scheduled' AND organiser_id IS NOT NULL
                        """,
                        (rs, i) -> new Game(
                                rs.getObject("id", UUID.class),
                                rs.getObject("organiser_id", UUID.class),
                                rs.getTimestamp("starts_at") == null
                                        ? null
                                        : rs.getTimestamp("starts_at").toInstant(),
                                rs.getInt("length_minutes")),
                        bookingId)
                .stream()
                .findFirst()
                .orElse(null);
    }
}
