package app.courtal.whatsapp;

import app.courtal.api.WhatsappApi;
import app.courtal.common.error.ApiException;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code /api/v1/whatsapp}: the addresses Meta and the venue calendar call for the WhatsApp booking bot (decision D30).
 * No sign-in; each checks its own signature. Built in COURTAL-223 and COURTAL-224.
 */
@RestController
class WhatsAppController implements WhatsappApi {

    @Override
    public ResponseEntity<String> verifyWhatsAppWebhook(String hubMode, String hubVerifyToken, String hubChallenge) {
        throw ApiException.notImplemented("The WhatsApp webhook");
    }

    @Override
    public ResponseEntity<Void> receiveWhatsAppWebhook(String xHubSignature256, Map<String, Object> requestBody) {
        throw ApiException.notImplemented("The WhatsApp webhook");
    }

    @Override
    public ResponseEntity<Void> receiveCalendarEvent(
            String xCourtalSignature, String xCourtalTimestamp, Map<String, Object> requestBody) {
        throw ApiException.notImplemented("Venue calendar events");
    }
}
