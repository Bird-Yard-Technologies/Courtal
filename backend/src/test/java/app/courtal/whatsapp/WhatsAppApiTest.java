package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * The WhatsApp bot's addresses (COURTAL-222 to COURTAL-224, decision D30), with a Meta of our own on localhost: Meta's
 * check, signed and unsigned messages, the bot's answer, and a repeated message answered once.
 */
class WhatsAppApiTest extends IntegrationTest {

    static final FakeMeta META = new FakeMeta();

    @DynamicPropertySource
    static void meta(DynamicPropertyRegistry registry) {
        registry.add("courtal.whatsapp.graph-url", META::url);
    }

    @AfterAll
    static void stop() {
        META.close();
    }

    @BeforeEach
    void clear() {
        META.clear();
    }

    private static String message(String id, String from, String text) {
        return """
                {"object":"whatsapp_business_account","entry":[{"id":"102290129340398","changes":[{"field":"messages",
                "value":{"messaging_product":"whatsapp","metadata":{"display_phone_number":"15551967102",
                "phone_number_id":"1553182047874589"},"contacts":[{"profile":{"name":"Andrei"},"wa_id":"%s"}],
                "messages":[{"from":"%s","id":"%s","timestamp":"1765879200","type":"text","text":{"body":"%s"}}]}}]}]}
                """.formatted(from, from, id, text);
    }

    private HttpResponse<String> post(String body, String signature) throws Exception {
        HttpRequest.Builder r = HttpRequest.newBuilder(url("/api/v1/whatsapp/webhook"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body));
        if (signature != null) {
            r.header("X-Hub-Signature-256", signature);
        }
        return send(r.build());
    }

    private HttpResponse<String> postSigned(String body) throws Exception {
        return post(body, Signatures.sign("test-app-secret", body.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    void metasCheckGetsTheChallengeBackWithTheRightToken() throws Exception {
        HttpResponse<String> r = get(
                "/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=1158201444");
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.body()).isEqualTo("1158201444");

        HttpResponse<String> wrong =
                get("/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=guess&hub.challenge=1158201444");
        assertThat(wrong.statusCode()).isEqualTo(403);
        assertThat(wrong.body()).doesNotContain("1158201444");
    }

    @Test
    void aMessageWithoutTheRightSignatureIsNotRead() throws Exception {
        String body = message("wamid." + UUID.randomUUID(), "40700000001", "Rezervare demo");

        HttpResponse<String> none = post(body, null);
        assertThat(none.statusCode()).isEqualTo(401);
        assertThat(none.body()).contains("bad-signature");

        HttpResponse<String> forged = post(body, Signatures.sign("not-the-app-secret", body.getBytes()));
        assertThat(forged.statusCode()).isEqualTo(401);

        assertThat(META.sent()).isEmpty();
    }

    @Test
    void aSignedMessageGetsAnAnswerInThePlayersLanguage() throws Exception {
        HttpResponse<String> r = postSigned(message("wamid." + UUID.randomUUID(), "40700000001", "Rezervare demo"));
        assertThat(r.statusCode()).isEqualTo(200);

        assertThat(META.sent()).hasSize(1);
        FakeMeta.Sent sent = META.sent().getFirst();
        assertThat(sent.path()).isEqualTo("/v23.0/1553182047874589/messages");
        assertThat(sent.authorization()).isEqualTo("Bearer test-access-token");
        assertThat(sent.body().path("to").asString()).isEqualTo("40700000001");
        // The demo venue's sports, as buttons.
        assertThat(sent.body().path("interactive").path("body").path("text").asString())
                .isEqualTo("Salut. Baza demo Courtal. Ce vrei să joci?");
        assertThat(sent.body().path("interactive").path("action").path("buttons"))
                .hasSize(3);

        postSigned(message("wamid." + UUID.randomUUID(), "447700900123", "Hello"));
        assertThat(META.sent().get(1).body().path("text").path("body").asString())
                .isEqualTo("Hello. Here you can book a court, see your bookings or cancel one. Which venue would you "
                        + "like to book at? Write its name.");
    }

    @Test
    void aMessageMetaSendsTwiceIsAnsweredOnce() throws Exception {
        String body = message("wamid." + UUID.randomUUID(), "40700000001", "Rezervare demo");
        assertThat(postSigned(body).statusCode()).isEqualTo(200);
        assertThat(postSigned(body).statusCode()).isEqualTo(200);
        assertThat(META.sent()).hasSize(1);
    }
}
