package app.courtal.whatsapp;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The names of the message templates Meta approved ({@code infra/whatsapp-templates.md}). Only a template may go out later
 * than 24 hours after the player's last message. An empty name: not approved yet.
 */
@Component
class WhatsAppTemplates {

    private final String reminder;
    private final String moved;
    private final String cancelled;

    WhatsAppTemplates(
            @Value("${courtal.whatsapp.templates.reminder:}") String reminder,
            @Value("${courtal.whatsapp.templates.moved:}") String moved,
            @Value("${courtal.whatsapp.templates.cancelled:}") String cancelled) {
        this.reminder = reminder.trim();
        this.moved = moved.trim();
        this.cancelled = cancelled.trim();
    }

    /** Reminds of a booking: venue, then court, day and hours (COURTAL-280). */
    String reminder() {
        return reminder;
    }

    /** The venue moved a booking: venue, then where and when it is now, then before (COURTAL-281). */
    String moved() {
        return moved;
    }

    /** The venue cancelled a booking: venue, then court, day and hours (COURTAL-281). */
    String cancelled() {
        return cancelled;
    }
}
