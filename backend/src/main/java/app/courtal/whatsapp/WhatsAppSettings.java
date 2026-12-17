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
    private final String calendarEventsSecret;
    private final String openaiApiKey;
    private final String openaiModel;
    private final String openaiReasoningEffort;
    private final String openaiBaseUrl;

    WhatsAppSettings(
            @Value("${courtal.whatsapp.access-token:}") String accessToken,
            @Value("${courtal.whatsapp.app-secret:}") String appSecret,
            @Value("${courtal.whatsapp.verify-token:}") String verifyToken,
            @Value("${courtal.whatsapp.phone-number-id:}") String phoneNumberId,
            @Value("${courtal.whatsapp.graph-url:https://graph.facebook.com/v23.0}") String graphUrl,
            @Value("${courtal.whatsapp.in-background:true}") boolean inBackground,
            @Value("${courtal.whatsapp.calendar.events-secret:}") String calendarEventsSecret,
            @Value("${courtal.whatsapp.assistant.api-key:}") String openaiApiKey,
            @Value("${courtal.whatsapp.assistant.model:gpt-6-luna}") String openaiModel,
            @Value("${courtal.whatsapp.assistant.reasoning-effort:none}") String openaiReasoningEffort,
            @Value("${courtal.whatsapp.assistant.base-url:https://api.openai.com/v1}") String openaiBaseUrl) {
        this.accessToken = accessToken.trim();
        this.appSecret = appSecret.trim();
        this.verifyToken = verifyToken.trim();
        this.phoneNumberId = phoneNumberId.trim();
        this.graphUrl = graphUrl.trim().replaceAll("/+$", "");
        this.inBackground = inBackground;
        this.calendarEventsSecret = calendarEventsSecret.trim();
        this.openaiApiKey = openaiApiKey.trim();
        this.openaiModel = openaiModel.trim().isEmpty() ? "gpt-6-luna" : openaiModel.trim();
        this.openaiReasoningEffort = openaiReasoningEffort.trim();
        this.openaiBaseUrl = openaiBaseUrl.trim();
    }

    /** OpenAI's API key for understanding typed messages (decision D34). Empty: the bot uses buttons only. */
    String openaiApiKey() {
        return openaiApiKey;
    }

    String openaiModel() {
        return openaiModel;
    }

    /** OpenAI's reasoning effort: {@code none}, which every model takes with tools on Chat Completions; empty sends none. */
    String openaiReasoningEffort() {
        return openaiReasoningEffort;
    }

    String openaiBaseUrl() {
        return openaiBaseUrl;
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

    /** The secret the venue calendar signs its events with. Empty: the events address answers 404. */
    String calendarEventsSecret() {
        return calendarEventsSecret;
    }

    /** Messages are handled in the background, so Meta gets its answer at once. Tests handle them in the request. */
    boolean inBackground() {
        return inBackground;
    }
}
