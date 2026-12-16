package app.courtal.whatsapp;

import app.courtal.api.WhatsappApi;
import app.courtal.common.error.ApiException;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;

/**
 * {@code /api/v1/whatsapp}: the addresses Meta and the venue calendar call for the WhatsApp booking bot (decision D30).
 * No sign-in: {@link WhatsAppFilter} answers 404 while the bot is off and checks Meta's and the calendar's signatures
 * before this runs.
 */
@RestController
class WhatsAppController implements WhatsappApi {

    private final WhatsAppSettings settings;
    private final Inbox inbox;
    private final CalendarEvents events;
    private final JsonMapper json;

    WhatsAppController(WhatsAppSettings settings, Inbox inbox, CalendarEvents events, JsonMapper json) {
        this.settings = settings;
        this.inbox = inbox;
        this.events = events;
        this.json = json;
    }

    @Override
    public ResponseEntity<String> verifyWhatsAppWebhook(String hubMode, String hubVerifyToken, String hubChallenge) {
        if (!"subscribe".equals(hubMode) || !Signatures.same(hubVerifyToken, settings.verifyToken())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "forbidden", "Forbidden", "The verify token does not match.");
        }
        return ResponseEntity.ok().contentType(MediaType.TEXT_PLAIN).body(hubChallenge);
    }

    @Override
    public ResponseEntity<Void> receiveWhatsAppWebhook(String xHubSignature256, Map<String, Object> requestBody) {
        inbox.accept(json.valueToTree(requestBody));
        return ResponseEntity.ok().build();
    }

    @Override
    public ResponseEntity<Void> receiveCalendarEvent(
            String xCourtalSignature, String xCourtalTimestamp, Map<String, Object> requestBody) {
        events.accept(json.valueToTree(requestBody));
        return ResponseEntity.noContent().build();
    }
}
