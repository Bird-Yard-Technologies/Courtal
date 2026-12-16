package app.courtal.whatsapp;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Where a player's chat with the bot is up to. Changed by {@link Bot}, kept by {@link WhatsAppChats}. */
final class Chat {

    enum Step {
        VENUE,
        SPORT,
        DAY,
        LENGTH,
        TIME,
        NAME,
        CONFIRM,
        DONE
    }

    final String phone;
    String language;
    String name;
    Step step = Step.VENUE;
    UUID venueId;
    String sportId;
    LocalDate day;
    Integer lengthMinutes;
    Instant startsAt;
    int page;
    UUID bookingKey;
    final boolean isNew;

    Chat(String phone, String language, boolean isNew) {
        this.phone = phone;
        this.language = language;
        this.isNew = isNew;
    }

    boolean romanian() {
        return "ro".equals(language);
    }

    /** Starts a new booking, keeping the language, the name and, if asked, the venue. */
    void restart(boolean keepVenue) {
        if (!keepVenue) {
            venueId = null;
        }
        sportId = null;
        day = null;
        lengthMinutes = null;
        startsAt = null;
        page = 0;
        bookingKey = null;
        step = venueId == null ? Step.VENUE : Step.SPORT;
    }
}
