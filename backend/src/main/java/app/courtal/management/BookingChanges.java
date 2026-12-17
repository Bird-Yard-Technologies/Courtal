package app.courtal.management;

import app.courtal.management.CalendarStore.Booking;
import org.springframework.stereotype.Component;

/**
 * Where an admin's change to a booking is announced, so a WhatsApp player can hear it. For now it does nothing;
 * COURTAL-244 saves an event with the change and hands it to the bot.
 */
@Component
public class BookingChanges {

    /** The court, the start or the length of a booking changed. */
    public void moved(Booking before, Booking after) {}

    /** The venue cancelled a booking. */
    public void cancelled(Booking booking) {}
}
