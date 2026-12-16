package app.courtal.whatsapp;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The WhatsApp bot's settings (decision D30), from environment variables. The bot is off, and its addresses answer
 * 404, until the access token, app secret, verify token and phone number id are all set.
 */
@Component
class WhatsAppSettings {

    private final String accessToken;
    private final String appSecret;
    private final String verifyToken;
    private final String phoneNumberId;
    private final String graphUrl;
    private final boolean inBackground;
    private final String calendarMode;
    private final String calendarBaseUrl;
    private final String calendarApiKey;
    private final String calendarEventsSecret;
    private final String anthropicApiKey;
    private final String anthropicModel;

    WhatsAppSettings(
            @Value("${courtal.whatsapp.access-token:}") String accessToken,
            @Value("${courtal.whatsapp.app-secret:}") String appSecret,
            @Value("${courtal.whatsapp.verify-token:}") String verifyToken,
            @Value("${courtal.whatsapp.phone-number-id:}") String phoneNumberId,
            @Value("${courtal.whatsapp.graph-url:https://graph.facebook.com/v23.0}") String graphUrl,
            @Value("${courtal.whatsapp.in-background:true}") boolean inBackground,
            @Value("${courtal.whatsapp.calendar.mode:demo}") String calendarMode,
            @Value("${courtal.whatsapp.calendar.base-url:}") String calendarBaseUrl,
            @Value("${courtal.whatsapp.calendar.api-key:}") String calendarApiKey,
            @Value("${courtal.whatsapp.calendar.events-secret:}") String calendarEventsSecret,
            @Value("${courtal.whatsapp.assistant.api-key:}") String anthropicApiKey,
            @Value("${courtal.whatsapp.assistant.model:claude-haiku-5-5}") String anthropicModel) {
        this.accessToken = accessToken.trim();
        this.appSecret = appSecret.trim();
        this.verifyToken = verifyToken.trim();
        this.phoneNumberId = phoneNumberId.trim();
        this.graphUrl = graphUrl.trim().replaceAll("/+$", "");
        this.inBackground = inBackground;
        this.calendarMode = calendarMode.trim().toLowerCase(java.util.Locale.ROOT);
        this.calendarBaseUrl = calendarBaseUrl.trim();
        this.calendarApiKey = calendarApiKey.trim();
        this.calendarEventsSecret = calendarEventsSecret.trim();
        this.anthropicApiKey = anthropicApiKey.trim();
        this.anthropicModel = anthropicModel.trim().isEmpty() ? "claude-haiku-5-5" : anthropicModel.trim();
    }

    /** Anthropic's API key for understanding typed messages (decision D34). Empty: the bot uses buttons only. */
    String anthropicApiKey() {
        return anthropicApiKey;
    }

    String anthropicModel() {
        return anthropicModel;
    }

    boolean on() {
        return !accessToken.isEmpty() && !appSecret.isEmpty() && !verifyToken.isEmpty() && !phoneNumberId.isEmpty();
    }

    String accessToken() {
        return accessToken;
    }

    String appSecret() {
        return appSecret;
    }

    String verifyToken() {
        return verifyToken;
    }

    String phoneNumberId() {
        return phoneNumberId;
    }

    String graphUrl() {
        return graphUrl;
    }

    /** {@code remote}: the venue calendar at {@code calendarBaseUrl}. Anything else: the built-in demo calendar. */
    boolean remoteCalendar() {
        return "remote".equals(calendarMode);
    }

    String calendarBaseUrl() {
        return calendarBaseUrl;
    }

    String calendarApiKey() {
        return calendarApiKey;
    }

    /** The secret the venue calendar signs its events with. Empty: the events address answers 404. */
    String calendarEventsSecret() {
        return calendarEventsSecret;
    }

    /** Messages are handled in the background, so Meta gets its answer at once. Tests handle them in the request. */
    boolean inBackground() {
        return inBackground;
    }
}
