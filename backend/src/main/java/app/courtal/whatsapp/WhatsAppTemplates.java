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

    WhatsAppTemplates(@Value("${courtal.whatsapp.templates.reminder:}") String reminder) {
        this.reminder = reminder.trim();
    }

    /** Reminds of a booking: venue, then court, day and hours (COURTAL-280). */
    String reminder() {
        return reminder;
    }
}
