package app.courtal.bugreport;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import software.amazon.awssdk.services.s3.S3Client;
import tools.jackson.databind.JsonNode;

/** Sending bug reports with and without a screenshot, refusing non-images, and the team's access. */
class BugReportsApiTest extends GameTestSupport {

    static final String BUCKET = "courtal-bug-test";

    static final GenericContainer<?> S3 = new GenericContainer<>("rustfs/rustfs:1.0.7")
            .withEnv("RUSTFS_ACCESS_KEY", "courtal")
            .withEnv("RUSTFS_SECRET_KEY", "courtal-test-secret")
            .withEnv("RUSTFS_REGION", "eu-central-1")
            .withExposedPorts(9000)
            .waitingFor(Wait.forListeningPort());

    static final GenericContainer<?> MAILPIT = new GenericContainer<>("axllent/mailpit:v1.34")
            .withExposedPorts(1025, 8025)
            .waitingFor(Wait.forListeningPort());

    static {
        S3.start();
        MAILPIT.start();
    }

    @DynamicPropertySource
    static void services(DynamicPropertyRegistry registry) {
        registry.add("courtal.storage.endpoint", () -> "http://" + S3.getHost() + ":" + S3.getMappedPort(9000));
        registry.add("courtal.storage.access-key", () -> "courtal");
        registry.add("courtal.storage.secret-key", () -> "courtal-test-secret");
        registry.add("courtal.storage.bucket", () -> BUCKET);
        registry.add("spring.mail.host", MAILPIT::getHost);
        registry.add("spring.mail.port", () -> MAILPIT.getMappedPort(1025));
        registry.add("courtal.team.emails", () -> " Andrei@example.com , team@courtal.test");
    }

    /** The smallest valid PNG: the signature and enough bytes to be an image header. */
    static final byte[] PNG = {
        (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D, 'I', 'H', 'D', 'R', 0, 0, 0, 1, 0, 0, 0, 1
    };

    @Autowired
    S3Client s3;

    @BeforeEach
    void bucketAndInbox() throws Exception {
        if (s3.listBuckets().buckets().stream().noneMatch(b -> b.name().equals(BUCKET))) {
            s3.createBucket(b -> b.bucket(BUCKET));
        }
        clearInbox();
        jdbc.update("DELETE FROM bug_reports");
    }

    @Test
    void aReportWithoutAScreenshotReachesTheTeamsList() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        clearInbox(); // the links to confirm their emails (COURTAL-167)

        HttpResponse<String> sent = report(mara, fields("find", "  Send request stays grey.  ", "annoying"), null);
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(201);
        JsonNode receipt = json.readTree(sent.body());

        JsonNode list = ok(call(andrei.token(), "GET", "/api/v1/bug-reports", null));
        assertThat(list.get("items")).singleElement().satisfies(r -> {
            assertThat(r.get("id").asString()).isEqualTo(receipt.get("id").asString());
            assertThat(r.get("area").asString()).isEqualTo("find");
            assertThat(r.get("text").asString()).isEqualTo("Send request stays grey.");
            assertThat(r.get("severity").asString()).isEqualTo("annoying");
            assertThat(r.get("screen").asString()).isEqualTo("#find");
            assertThat(r.get("os").asString()).isEqualTo("iOS 18.2");
            assertThat(r.get("browser").isNull()).as("blank fields are null").isTrue();
            assertThat(r.get("hasScreenshot").asBoolean()).isFalse();
            assertThat(r.get("reporter").get("firstName").asString()).isEqualTo("Mara");
            assertThat(r.get("reporter").has("email")).isFalse();
        });
        assertThat(inboxCount()).as("only Blocks me is emailed").isZero();
        assertProblem(
                call(
                        andrei.token(),
                        "GET",
                        "/api/v1/bug-reports/" + receipt.get("id").asString() + "/screenshot",
                        null),
                404,
                "not-found");
    }

    @Test
    void aBlockingReportWithAScreenshotIsStoredAndEmailed() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        clearInbox(); // the links to confirm their emails (COURTAL-167)

        HttpResponse<String> sent = report(mara, fields("chat", "I cannot send anything.", "blocks"), PNG);
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(201);
        String id = json.readTree(sent.body()).get("id").asString();

        JsonNode r = ok(call(andrei.token(), "GET", "/api/v1/bug-reports?severity=blocks", null))
                .get("items")
                .get(0);
        assertThat(r.get("hasScreenshot").asBoolean()).isTrue();
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/bug-reports?severity=small", null))
                        .get("items"))
                .isEmpty();

        HttpResponse<byte[]> image = HTTP_BYTES.send(
                HttpRequest.newBuilder(url("/api/v1/bug-reports/" + id + "/screenshot"))
                        .header("Authorization", "Bearer " + andrei.token())
                        .build(),
                HttpResponse.BodyHandlers.ofByteArray());
        assertThat(image.statusCode()).isEqualTo(200);
        assertThat(image.headers().firstValue("Content-Type")).hasValue("image/png");
        assertThat(image.body()).isEqualTo(PNG);
        assertThat(s3.getObjectAsBytes(b -> b.bucket(BUCKET).key("bug-reports/" + id + ".png"))
                        .asByteArray())
                .isEqualTo(PNG);

        JsonNode inbox = json.readTree(get(mailpit("/api/v1/messages")).body());
        assertThat(inbox.get("messages_count").asInt())
                .as("one email per team member")
                .isEqualTo(2);
        assertThat(inbox.get("messages").get(0).get("Subject").asString()).isEqualTo("Bug report, blocks me: chat");
    }

    @Test
    void aFileThatIsNotAnImageIsRefusedAndNothingIsKept() throws Exception {
        Person mara = person("mara", "ro");
        byte[] text = "not really a png".getBytes(StandardCharsets.UTF_8);
        assertProblem(report(mara, fields("home", "Broken", "small"), text), 400, "validation");

        byte[] tooBig = Arrays.copyOf(PNG, (int) BugReports.MAX_SCREENSHOT_BYTES + 1);
        assertProblem(report(mara, fields("home", "Broken", "small"), tooBig), 400, "validation");

        assertThat(jdbc.queryForObject("SELECT count(*) FROM bug_reports", Integer.class))
                .isZero();
    }

    @Test
    void checksTheFields() throws Exception {
        Person mara = person("mara", "ro");
        assertProblem(report(mara, fields("home", "   ", "small"), null), 400, "validation");
        assertProblem(report(mara, fields("kitchen", "Broken", "small"), null), 400, "validation");
        assertProblem(report(mara, fields("home", "Broken", "urgent"), null), 400, "validation");
    }

    @Test
    void onlyTheTeamSeesReports() throws Exception {
        Person mara = person("mara", "ro");
        ok(report(mara, fields("home", "Broken", "small"), PNG));
        String id = jdbc.queryForObject("SELECT id::text FROM bug_reports", String.class);

        assertProblem(call(mara.token(), "GET", "/api/v1/bug-reports", null), 403, "forbidden");
        assertProblem(call(mara.token(), "GET", "/api/v1/bug-reports/" + id + "/screenshot", null), 403, "forbidden");
    }

    @Test
    void sendingIsRateLimited() throws Exception {
        Person mara = person("mara", "ro");
        for (int i = 0; i < BugReports.REPORTS_PER_HOUR; i++) {
            ok(report(mara, fields("home", "Report " + i, "small"), null));
        }
        assertProblem(report(mara, fields("home", "One more", "small"), null), 429, "too-many-requests");
    }

    @Test
    void imagesAreRecognisedByTheirFirstBytes() {
        assertThat(BugReports.ImageType.of(PNG)).isEqualTo(BugReports.ImageType.PNG);
        assertThat(BugReports.ImageType.of(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0}))
                .isEqualTo(BugReports.ImageType.JPEG);
        assertThat(BugReports.ImageType.of("RIFF\0\0\0\0WEBPVP8 ".getBytes(StandardCharsets.ISO_8859_1)))
                .isEqualTo(BugReports.ImageType.WEBP);
        assertThat(BugReports.ImageType.of("GIF89a".getBytes(StandardCharsets.ISO_8859_1)))
                .isNull();
    }

    // ---------------------------------------------------------------- helpers

    private static final java.net.http.HttpClient HTTP_BYTES = java.net.http.HttpClient.newHttpClient();

    static Map<String, String> fields(String area, String text, String severity) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("area", area);
        f.put("text", text);
        f.put("severity", severity);
        f.put("screen", "#" + area);
        f.put("device", "iPhone 13");
        f.put("os", "iOS 18.2");
        f.put("browser", " ");
        f.put("appVersion", "web 0.1.0");
        return f;
    }

    /** Posts the form as multipart/form-data, with the screenshot as an image/png part when given. */
    HttpResponse<String> report(Person who, Map<String, String> fields, byte[] screenshot) throws Exception {
        String boundary = "courtal-" + UUID.randomUUID();
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        for (Map.Entry<String, String> f : fields.entrySet()) {
            body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + f.getKey() + "\"\r\n"
                            + "Content-Type: text/plain; charset=UTF-8\r\n\r\n" + f.getValue() + "\r\n")
                    .getBytes(StandardCharsets.UTF_8));
        }
        if (screenshot != null) {
            body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"screenshot\";"
                            + " filename=\"screen.png\"\r\nContent-Type: image/png\r\n\r\n")
                    .getBytes(StandardCharsets.UTF_8));
            body.write(screenshot);
            body.write("\r\n".getBytes(StandardCharsets.UTF_8));
        }
        body.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        return send(HttpRequest.newBuilder(url("/api/v1/bug-reports"))
                .header("Authorization", "Bearer " + who.token())
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()))
                .build());
    }

    static URI mailpit(String path) {
        return URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + path);
    }

    HttpResponse<String> get(URI uri) throws Exception {
        return send(HttpRequest.newBuilder(uri).GET().build());
    }

    void clearInbox() throws Exception {
        send(HttpRequest.newBuilder(mailpit("/api/v1/messages")).DELETE().build());
    }

    int inboxCount() throws Exception {
        return json.readTree(get(mailpit("/api/v1/messages")).body())
                .get("messages_count")
                .asInt();
    }
}
