package app.courtal.common.mail;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Sends a real email through SMTP and reads it back from Mailpit, the same service docker-compose runs. */
class EmailSenderTest extends IntegrationTest {

    static final GenericContainer<?> MAILPIT = new GenericContainer<>("axllent/mailpit:v1.34")
            .withExposedPorts(1025, 8025)
            .waitingFor(Wait.forHttp("/livez").forPort(8025));

    static {
        MAILPIT.start();
    }

    @DynamicPropertySource
    static void mail(DynamicPropertyRegistry registry) {
        registry.add("spring.mail.host", MAILPIT::getHost);
        registry.add("spring.mail.port", () -> MAILPIT.getMappedPort(1025));
    }

    @Autowired
    EmailSender emails;

    @Autowired
    JsonMapper json;

    @Test
    void emailArrivesInMailpit() throws Exception {
        emails.send(new Email("ana@example.com", "Your game is ready", "See you on Saturday."));

        JsonNode message = waitForFirstMessage();
        assertThat(message.get("Subject").asString()).isEqualTo("Your game is ready");
        assertThat(message.get("To").get(0).get("Address").asString()).isEqualTo("ana@example.com");
        assertThat(message.get("From").get("Address").asString()).isEqualTo("test@courtal.local");
        assertThat(message.get("Snippet").asString()).contains("See you on Saturday.");
    }

    private JsonNode waitForFirstMessage() throws Exception {
        HttpClient http = HttpClient.newHttpClient();
        URI messages =
                URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + "/api/v1/messages");
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (System.nanoTime() < deadline) {
            String body = http.send(HttpRequest.newBuilder(messages).build(), HttpResponse.BodyHandlers.ofString())
                    .body();
            JsonNode list = json.readTree(body).get("messages");
            if (list != null && !list.isEmpty()) {
                return list.get(0);
            }
            Thread.sleep(200);
        }
        throw new AssertionError("No email arrived in Mailpit");
    }
}
