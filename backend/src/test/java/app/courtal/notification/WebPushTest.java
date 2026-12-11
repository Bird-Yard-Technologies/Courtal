package app.courtal.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.Signature;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import org.junit.jupiter.api.Test;

/** The encryption and signature of web push, checked the way a browser and a push service check them. */
class WebPushTest {

    static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-11T10:00:00Z"), ZoneOffset.UTC);

    final String[] vapid;
    final WebPush push;

    WebPushTest() throws Exception {
        vapid = TestPushService.vapidKeys();
        push = new WebPush(vapid[0], vapid[1], "mailto:support@courtal.ro", HttpClient.newHttpClient(), CLOCK);
    }

    @Test
    void theBrowserCanDecryptThePayload() throws Exception {
        try (TestPushService service = new TestPushService()) {
            TestPushService.Browser browser = service.browser("a");
            byte[] auth = Base64.getUrlDecoder().decode(browser.authSecret());
            byte[] uaPublic = Base64.getUrlDecoder().decode(browser.p256dh());
            String text = "{\"text\":\"Mara a cerut un loc în Fotbal 6v6\"}";

            byte[] body = push.encrypt(text.getBytes(StandardCharsets.UTF_8), uaPublic, auth);

            assertThat(TestPushService.decrypt(body, browser)).isEqualTo(text);
            // Header: 16-byte salt, record size 4096, the 65-byte sender key.
            assertThat(body[20]).isEqualTo((byte) 65);
            assertThat(body[21]).isEqualTo((byte) 4);
            // A fresh key and salt each time: the same text never looks the same twice.
            byte[] again = push.encrypt(text.getBytes(StandardCharsets.UTF_8), uaPublic, auth);
            assertThat(again).isNotEqualTo(body);
        }
    }

    @Test
    void anotherBrowserCannotDecryptIt() throws Exception {
        try (TestPushService service = new TestPushService()) {
            TestPushService.Browser mine = service.browser("mine");
            TestPushService.Browser other = service.browser("other");
            byte[] body = push.encrypt(
                    "secret".getBytes(StandardCharsets.UTF_8),
                    Base64.getUrlDecoder().decode(mine.p256dh()),
                    Base64.getUrlDecoder().decode(mine.authSecret()));

            assertThatThrownBy(() -> TestPushService.decrypt(body, other)).isInstanceOf(Exception.class);
        }
    }

    @Test
    void theVapidTokenIsSignedForThePushServiceOrigin() throws Exception {
        String token = push.token(URI.create("https://fcm.googleapis.com/fcm/send/abc"));
        String[] parts = token.split("\\.");
        assertThat(parts).hasSize(3);

        String claims = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        assertThat(claims)
                .contains("\"aud\":\"https://fcm.googleapis.com\"")
                .contains("\"sub\":\"mailto:support@courtal.ro\"")
                .contains("\"exp\":" + CLOCK.instant().plusSeconds(12 * 3600).getEpochSecond());

        Signature es256 = Signature.getInstance("SHA256withECDSAinP1363Format");
        es256.initVerify(WebPush.publicKey(Base64.getUrlDecoder().decode(vapid[0])));
        es256.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(es256.verify(Base64.getUrlDecoder().decode(parts[2]))).isTrue();
    }

    @Test
    void thePublicKeyIsTheOneConfigured() {
        assertThat(push.publicKey()).isEqualTo(vapid[0]);
    }

    @Test
    void badKeysStopTheAppAtStartup() {
        assertThatThrownBy(() -> new WebPush("not-a-key", vapid[1], "mailto:x@y.z", HttpClient.newHttpClient(), CLOCK))
                .isInstanceOf(IllegalStateException.class);
    }
}
