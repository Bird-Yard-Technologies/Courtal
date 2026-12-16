package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.servlet.FilterChain;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** Signatures, reading Meta's bodies, the messages the bot sends, and the bot switched off (COURTAL-223). */
class WhatsAppUnitTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static WhatsAppSettings settings(String token) {
        return new WhatsAppSettings(
                token,
                "secret",
                "verify",
                "1553182047874589",
                "http://localhost:1/v23.0/",
                false,
                "demo",
                "",
                "",
                "",
                "",
                "",
                "",
                "");
    }

    @Test
    void aSignatureMatchesOnlyItsOwnBodyAndSecret() {
        byte[] body = "{\"object\":\"whatsapp_business_account\"}".getBytes(StandardCharsets.UTF_8);
        String good = Signatures.sign("secret", body);

        assertThat(good).matches("sha256=[0-9a-f]{64}");
        assertThat(Signatures.valid("secret", body, good)).isTrue();
        assertThat(Signatures.valid("secret", body, good.toUpperCase().replace("SHA256=", "sha256=")))
                .isTrue();
        assertThat(Signatures.valid("other", body, good)).isFalse();
        assertThat(Signatures.valid("secret", "{}".getBytes(), good)).isFalse();
        assertThat(Signatures.valid("secret", body, good.substring(7))).isFalse();
        assertThat(Signatures.valid("secret", body, null)).isFalse();
        // A known value: HMAC-SHA256("key", "The quick brown fox jumps over the lazy dog").
        assertThat(Signatures.sign("key", "The quick brown fox jumps over the lazy dog".getBytes()))
                .isEqualTo("sha256=f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
    }

    @Test
    void textButtonAndListAnswersAreRead() {
        JsonNode body = JSON.readTree("""
                {"object":"whatsapp_business_account","entry":[{"changes":[
                 {"field":"messages","value":{"contacts":[{"profile":{"name":" Andrei "},"wa_id":"40700000001"}],
                  "messages":[
                   {"from":"40700000001","id":"wamid.1","type":"text","text":{"body":" Rezervare demo "}},
                   {"from":"40700000001","id":"wamid.2","type":"interactive",
                    "interactive":{"type":"button_reply","button_reply":{"id":"sport:tennis","title":"Tenis"}}},
                   {"from":"40700000001","id":"wamid.3","type":"interactive",
                    "interactive":{"type":"list_reply","list_reply":{"id":"time:1","title":"19:00"}}},
                   {"from":"40700000001","id":"wamid.4","type":"image","image":{"id":"x"}},
                   {"from":"40700000001","id":"wamid.5","type":"audio",
                    "audio":{"mime_type":"audio/ogg; codecs=opus","id":"1234567890","voice":true}}]}},
                 {"field":"messages","value":{"statuses":[{"id":"wamid.sent","status":"delivered"}]}}]}]}
                """);

        List<IncomingMessage> messages = WebhookBody.messages(body);

        assertThat(messages)
                .containsExactly(
                        new IncomingMessage("wamid.1", "40700000001", "Andrei", "Rezervare demo", null),
                        new IncomingMessage("wamid.2", "40700000001", "Andrei", "Tenis", "sport:tennis"),
                        new IncomingMessage("wamid.3", "40700000001", "Andrei", "19:00", "time:1"),
                        new IncomingMessage("wamid.4", "40700000001", "Andrei", "", null),
                        new IncomingMessage("wamid.5", "40700000001", "Andrei", "", null, "1234567890"));
        assertThat(messages.getFirst().language()).isEqualTo("ro");
        assertThat(new IncomingMessage("x", "447700900123", null, "", null).language())
                .isEqualTo("en");
    }

    @Test
    void buttonsAndListsKeepToMetasLimits() {
        WhatsAppSender sender = new WhatsAppSender(settings("t"), JSON);
        List<WhatsAppSender.Choice> four = List.of(
                new WhatsAppSender.Choice("a", "Tenis"),
                new WhatsAppSender.Choice("b", "Fotbal"),
                new WhatsAppSender.Choice("c", "Baschet"),
                new WhatsAppSender.Choice("d", "Volei"));

        ObjectNode buttons = sender.buttonsMessage("40700000001", "Ce sport?", four);
        assertThat(buttons.path("interactive").path("action").path("buttons")).hasSize(3);
        assertThat(buttons.path("interactive")
                        .path("action")
                        .path("buttons")
                        .get(0)
                        .path("reply")
                        .path("id")
                        .asString())
                .isEqualTo("a");

        List<WhatsAppSender.Choice> rows = java.util.stream.IntStream.range(0, 12)
                .mapToObj(i -> new WhatsAppSender.Choice("r" + i, "A very long row title number " + i, "x".repeat(80)))
                .toList();
        ObjectNode list = sender.listMessage("40700000001", "Alege ora", "Ore libere", rows);
        JsonNode listRows =
                list.path("interactive").path("action").path("sections").get(0).path("rows");
        assertThat(listRows).hasSize(10);
        assertThat(listRows.get(0).path("title").asString()).hasSize(24).endsWith("…");
        assertThat(listRows.get(0).path("description").asString()).hasSize(72);
        assertThat(list.path("messaging_product").asString()).isEqualTo("whatsapp");
        assertThat(WhatsAppSender.cut("Ștefan", 6)).isEqualTo("Ștefan");
    }

    @Test
    void theBotIsOffUntilEverySettingIsThere() throws Exception {
        assertThat(settings("").on()).isFalse();
        assertThat(settings("t").on()).isTrue();
        assertThat(settings("t").graphUrl()).isEqualTo("http://localhost:1/v23.0");

        WhatsAppFilter off = new WhatsAppFilter(settings(""), JSON, java.time.Clock.systemUTC());
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/whatsapp/webhook");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = (req, res) -> {
            throw new AssertionError("the request went on");
        };
        off.doFilter(request, response, chain);
        assertThat(response.getStatus()).isEqualTo(404);
        assertThat(response.getContentType()).startsWith("application/problem+json");
    }
}
