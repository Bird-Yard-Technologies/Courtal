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

    WhatsAppSettings(
            @Value("${courtal.whatsapp.access-token:}") String accessToken,
            @Value("${courtal.whatsapp.app-secret:}") String appSecret,
            @Value("${courtal.whatsapp.verify-token:}") String verifyToken,
            @Value("${courtal.whatsapp.phone-number-id:}") String phoneNumberId,
            @Value("${courtal.whatsapp.graph-url:https://graph.facebook.com/v23.0}") String graphUrl,
            @Value("${courtal.whatsapp.in-background:true}") boolean inBackground) {
        this.accessToken = accessToken.trim();
        this.appSecret = appSecret.trim();
        this.verifyToken = verifyToken.trim();
        this.phoneNumberId = phoneNumberId.trim();
        this.graphUrl = graphUrl.trim().replaceAll("/+$", "");
        this.inBackground = inBackground;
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

    /** Messages are handled in the background, so Meta gets its answer at once. Tests handle them in the request. */
    boolean inBackground() {
        return inBackground;
    }
}
