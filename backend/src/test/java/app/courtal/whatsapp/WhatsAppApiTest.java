package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;

/**
 * The WhatsApp bot's addresses (COURTAL-222, decision D30): Meta and the venue calendar reach them without signing in
 * and without a CSRF token. Until COURTAL-223 and COURTAL-224 build them, they answer 501.
 */
class WhatsAppApiTest extends IntegrationTest {

    private static final String SIGNATURE = "sha256=" + "0".repeat(64);

    @Test
    void metasCheckReachesTheBotWithoutSigningIn() throws Exception {
        HttpResponse<String> r =
                get("/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1158201444");
        assertThat(r.statusCode()).isEqualTo(501);
    }

    @Test
    void metasMessagesReachTheBotWithoutSigningInOrACsrfToken() throws Exception {
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/whatsapp/webhook"))
                .header("Content-Type", "application/json")
                .header("X-Hub-Signature-256", SIGNATURE)
                .POST(HttpRequest.BodyPublishers.ofString("{\"object\":\"whatsapp_business_account\",\"entry\":[]}"))
                .build());
        assertThat(r.statusCode()).isEqualTo(501);
    }

    @Test
    void calendarEventsReachTheBotWithoutSigningInOrACsrfToken() throws Exception {
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/whatsapp/calendar-events"))
                .header("Content-Type", "application/json")
                .header("X-Courtal-Signature", SIGNATURE)
                .header("X-Courtal-Timestamp", "1765879200")
                .POST(HttpRequest.BodyPublishers.ofString("{}"))
                .build());
        assertThat(r.statusCode()).isEqualTo(501);
    }
}
