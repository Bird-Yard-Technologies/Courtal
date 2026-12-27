package app.courtal.management;

import app.courtal.management.CalendarEventHandler.CalendarEvent;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.notification.NotificationTexts;
import app.courtal.notification.NotificationType;
import app.courtal.notification.Notifications;
import java.time.ZonedDateTime;
import org.springframework.stereotype.Component;

/** Tells a player in Courtal what the venue did to a booking they made in the app (COURTAL-274). */
@Component
class AppBookingNotifications {

    private final Notifications notifications;
    private final CalendarStore store;

    AppBookingNotifications(Notifications notifications, CalendarStore store) {
        this.notifications = notifications;
        this.store = store;
    }

    void handle(CalendarEvent event) {
        Booking b = event.booking();
        if (b.userId() == null) {
            // The account was deleted meanwhile.
            return;
        }
        String venue = store.venue(b.venueId()).orElseThrow().name();
        ZonedDateTime start = b.startsAt().atZone(Availability.ZONE);
        boolean moved = event.type().equals("booking_moved");
        notifications.notifyAboutCourt(
                b.userId(),
                moved ? NotificationType.court_booking_moved : NotificationType.court_booking_cancelled,
                b.id(),
                lang -> moved
                        ? NotificationTexts.courtBookingMoved(lang, venue, start, b.courtName())
                        : NotificationTexts.courtBookingCancelled(lang, venue, start));
    }
}
