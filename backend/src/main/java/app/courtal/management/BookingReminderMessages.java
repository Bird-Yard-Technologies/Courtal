package app.courtal.management;

import app.courtal.management.CalendarStore.Booking;
import app.courtal.management.CalendarStore.Venue;

/** Reminds someone of their booking on WhatsApp (COURTAL-280). The bot implements it. */
public interface BookingReminderMessages {

    enum Outcome {
        SENT,
        /** It surely did not go out; it can be tried again. */
        FAILED,
        /** The bot is off, they turned reminders off, or Meta takes no message now. */
        NOT_POSSIBLE
    }

    /**
     * @param language the account's language, or {@code null}; the chat's own wins
     * @param canChange whether they can still move or cancel it themself
     */
    record Reminder(Booking booking, Venue venue, String language, boolean canChange) {}

    /** {@code phone} is in E.164. */
    Outcome remind(String phone, Reminder reminder);
}
