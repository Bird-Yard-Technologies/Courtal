package app.courtal.photo;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.S3Object;
import tools.jackson.databind.JsonNode;

/** COURTAL-205: uploading a photo, what is kept of it, who can see it (decision D29, Q3), reporting and deleting it. */
class ProfilePhotosApiTest extends GameTestSupport {

    static final String BUCKET = "courtal-photo-test";

    static final GenericContainer<?> S3 = new GenericContainer<>("rustfs/rustfs:1.0.7")
            .withEnv("RUSTFS_ACCESS_KEY", "courtal")
            .withEnv("RUSTFS_SECRET_KEY", "courtal-test-secret")
            .withEnv("RUSTFS_REGION", "eu-central-1")
            .withExposedPorts(9000)
            .waitingFor(Wait.forListeningPort());

    static final GenericContainer<?> MAILPIT = new GenericContainer<>("axllent/mailpit:v1.34")
            .withExposedPorts(1025, 8025)
            .waitingFor(Wait.forHttp("/livez").forPort(8025));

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
        registry.add("courtal.team.emails", () -> "team@courtal.test");
    }

    static final HttpClient HTTP_BYTES = HttpClient.newHttpClient();

    @Autowired
    S3Client s3;

    @BeforeEach
    void emptyBucketAndInbox() throws Exception {
        if (s3.listBuckets().buckets().stream().noneMatch(b -> b.name().equals(BUCKET))) {
            s3.createBucket(b -> b.bucket(BUCKET));
        }
        files().forEach(key -> s3.deleteObject(b -> b.bucket(BUCKET).key(key)));
        send(HttpRequest.newBuilder(mailpit("/api/v1/messages")).DELETE().build());
    }

    // ---------------------------------------------------------------- uploading

    @Test
    void aPhonePhotoIsKeptSmallerAndWithoutThePlaceItWasTaken() throws Exception {
        Person mara = person("mara", "en");
        assertThat(me(mara).get("avatarUrl").isNull()).isTrue();
        byte[] upload = PhotoImagesTest.withExif(jpeg(1600, 1200), 6);
        assertThat(new String(upload, StandardCharsets.ISO_8859_1)).contains("GPS 46.7712");

        String address = ok(upload(mara, upload)).get("avatarUrl").asString();

        assertThat(address).startsWith("/api/v1/players/" + mara.id() + "/photo?v=");
        assertThat(me(mara).get("avatarUrl").asString()).isEqualTo(address);
        HttpResponse<byte[]> photo = photo(mara, address);
        assertThat(photo.statusCode()).isEqualTo(200);
        assertThat(photo.headers().firstValue("Content-Type")).hasValue("image/jpeg");
        assertThat(photo.headers().firstValue("Cache-Control"))
                .hasValueSatisfying(c -> assertThat(c).contains("private").doesNotContain("public"));
        assertThat(new String(photo.body(), StandardCharsets.ISO_8859_1)).doesNotContain("Exif", "GPS");
        BufferedImage kept = ImageIO.read(new ByteArrayInputStream(photo.body()));
        assertThat(kept.getWidth()).as("turned the right way up").isEqualTo(384);
        assertThat(kept.getHeight()).isEqualTo(512);
        // Only the new picture is stored, never the file that was sent.
        assertThat(files())
                .singleElement()
                .satisfies(key -> assertThat(
                                s3.getObjectAsBytes(b -> b.bucket(BUCKET).key(key))
                                        .asByteArray())
                        .isEqualTo(photo.body()));
    }

    @Test
    void aNewPhotoReplacesTheOldOneAndItsFile() throws Exception {
        Person mara = person("mara", "en");
        String first = ok(upload(mara, jpeg(300, 300))).get("avatarUrl").asString();
        String second = ok(upload(mara, jpeg(400, 300))).get("avatarUrl").asString();

        assertThat(second).isNotEqualTo(first);
        assertThat(photo(mara, first).statusCode()).isEqualTo(404);
        assertThat(photo(mara, second).statusCode()).isEqualTo(200);
        assertThat(files()).hasSize(1);
    }

    @Test
    void whatIsNotAPhotoOrIsTooLargeIsRefused() throws Exception {
        Person mara = person("mara", "en");
        assertPhotoError(upload(mara, "not a photo".getBytes(StandardCharsets.UTF_8)));
        assertPhotoError(upload(mara, Arrays.copyOf(jpeg(300, 300), (int) ProfilePhotos.MAX_BYTES + 1)));
        // More than the server reads of a file at all.
        assertPhotoError(upload(mara, Arrays.copyOf(jpeg(300, 300), 6 * 1024 * 1024 + 200_000)));
        assertPhotoError(upload(mara, null));

        assertThat(me(mara).get("avatarUrl").isNull()).isTrue();
        assertThat(files()).isEmpty();
    }

    @Test
    void uploadingIsRateLimited() throws Exception {
        Person mara = person("mara", "en");
        byte[] small = jpeg(40, 40);
        for (int i = 0; i < ProfilePhotos.PHOTOS_PER_HOUR; i++) {
            ok(upload(mara, small));
        }
        assertProblem(upload(mara, small), 429, "too-many-requests");
    }

    // ---------------------------------------------------------------- who sees it

    @Test
    void peopleInTheSameGameSeeItAndAStrangerSeesTheInitial() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "en");
        Person vlad = person("vlad", "en");
        String andreis = ok(upload(andrei, jpeg(300, 300))).get("avatarUrl").asString();
        String maras = ok(upload(mara, jpeg(300, 300))).get("avatarUrl").asString();
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "mid"));
        ok(joinByLink(mara, game, "mid"));

        JsonNode forMara = ok(detail(mara, game));
        assertThat(forMara.get("organiser").get("avatarUrl").asString()).isEqualTo(andreis);
        assertThat(avatarIn(forMara.get("players"), mara)).isEqualTo(maras);
        assertThat(avatarIn(ok(detail(andrei, game)).get("players"), mara)).isEqualTo(maras);
        assertThat(profile(andrei, mara).get("avatarUrl").asString()).isEqualTo(maras);
        assertThat(photo(andrei, maras).statusCode()).isEqualTo(200);

        // Vlad sees the open game, and everyone in it by their initial only.
        JsonNode forVlad = ok(detail(vlad, game));
        assertThat(forVlad.get("organiser").get("avatarUrl").isNull()).isTrue();
        assertThat(avatarIn(forVlad.get("players"), mara)).isNull();
        assertThat(forVlad.toString()).doesNotContain("/photo");
        assertThat(profile(vlad, mara).get("avatarUrl").isNull()).isTrue();
        // Knowing the address is not enough, with or without an account.
        HttpResponse<byte[]> refused = photo(vlad, maras);
        assertThat(refused.statusCode()).isEqualTo(404);
        assertThat(new String(refused.body(), StandardCharsets.UTF_8)).contains("photo-not-found");
        assertThat(get(maras).statusCode()).isEqualTo(401);

        // Still after the game, as the sheet and the chat stay.
        moveToThePast(game);
        jdbc.update("UPDATE games SET status = 'finished'");
        assertThat(photo(andrei, maras).statusCode()).isEqualTo(200);
    }

    @Test
    void theOrganiserSeesWhoIsAskingAndNotTheOtherWayRound() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "en");
        Person vlad = person("vlad", "en");
        String andreis = ok(upload(andrei, jpeg(300, 300))).get("avatarUrl").asString();
        String vlads = ok(upload(vlad, jpeg(300, 300))).get("avatarUrl").asString();
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "mid"));
        ok(joinByLink(mara, game, "fwd"));
        ok(ask(vlad, game, "mid"));

        JsonNode request = ok(detail(andrei, game)).get("requests").get(0);
        assertThat(request.get("player").get("avatarUrl").asString()).isEqualTo(vlads);
        assertThat(photo(andrei, vlads).statusCode()).isEqualTo(200);
        // Not a player in the game, and not someone who is waiting.
        assertThat(photo(mara, vlads).statusCode()).isEqualTo(404);
        assertThat(photo(vlad, andreis).statusCode()).isEqualTo(404);
        assertThat(ok(detail(vlad, game)).toString()).doesNotContain(andreis);

        ok(act(andrei, game, request.get("membershipId").asString(), "decline"));
        assertThat(photo(andrei, vlads).statusCode()).isEqualTo(404);
    }

    @Test
    void theChatShowsItUntilThePersonLeaves() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "en");
        String maras = ok(upload(mara, jpeg(300, 300))).get("avatarUrl").asString();
        JsonNode game = create(andrei, football(tomorrow, "19:00", false));
        ok(joinByLink(mara, game, "mid"));
        String chat = ok(call(
                        andrei.token(), "GET", "/api/v1/games/" + game.get("id").asString() + "/chat", null))
                .get("id")
                .asString();
        JsonNode sent = ok(call(
                mara.token(),
                "POST",
                "/api/v1/chats/" + chat + "/messages",
                json.createObjectNode().put("text", "Ajung la 18:20.")));
        assertThat(sent.get("sender").get("avatarUrl").asString()).isEqualTo(maras);

        assertThat(senderAvatar(andrei, chat)).isEqualTo(maras);
        JsonNode inbox = ok(call(andrei.token(), "GET", "/api/v1/chats", null));
        assertThat(inbox.get("items")
                        .get(0)
                        .get("lastMessage")
                        .get("sender")
                        .get("avatarUrl")
                        .asString())
                .isEqualTo(maras);

        ok(leave(mara, game));
        assertThat(senderAvatar(andrei, chat)).isNull();
    }

    // ---------------------------------------------------------------- removing and reporting

    @Test
    void removingThePhotoDeletesTheFile() throws Exception {
        Person mara = person("mara", "en");
        String address = ok(upload(mara, jpeg(300, 300))).get("avatarUrl").asString();

        assertThat(call(mara.token(), "DELETE", "/api/v1/me/photo", null).statusCode())
                .isEqualTo(204);

        assertThat(me(mara).get("avatarUrl").isNull()).isTrue();
        assertThat(photo(mara, address).statusCode()).isEqualTo(404);
        assertThat(files()).isEmpty();
        assertThat(call(mara.token(), "DELETE", "/api/v1/me/photo", null).statusCode())
                .as("also when there is none")
                .isEqualTo(204);
    }

    @Test
    void aReportBringsTheTeamThePhotoAndDeletingTheAccountDeletesEveryCopy() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "en");
        ok(upload(mara, jpeg(300, 300)));
        send(HttpRequest.newBuilder(mailpit("/api/v1/messages")).DELETE().build());

        JsonNode receipt = ok(call(
                andrei.token(),
                "POST",
                "/api/v1/reports",
                json.createObjectNode().put("userId", mara.id().toString()).put("reason", "offensive")));

        String copy = "reports/" + receipt.get("id").asString() + ".jpg";
        assertThat(files()).hasSize(2).contains(copy);
        JsonNode email = json.readTree(send(HttpRequest.newBuilder(mailpit("/api/v1/message/latest"))
                        .GET()
                        .build())
                .body());
        assertThat(email.get("Subject").asString()).isEqualTo("Report, player: offensive");
        assertThat(email.get("Text").asString()).contains("Photo: attached");
        assertThat(email.get("Attachments"))
                .singleElement()
                .satisfies(a -> assertThat(a.get("ContentType").asString()).isEqualTo("image/jpeg"));

        // The report outlives the photo, but not the account.
        call(mara.token(), "DELETE", "/api/v1/me/photo", null);
        assertThat(files()).containsExactly(copy);
        assertThat(call(mara.token(), "DELETE", "/api/v1/me?confirm=true", null).statusCode())
                .isEqualTo(204);
        assertThat(files()).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM reports WHERE photo_key IS NULL", Integer.class))
                .isEqualTo(1);
    }

    @Test
    void deletingTheAccountDeletesThePhoto() throws Exception {
        Person mara = person("mara", "en");
        ok(upload(mara, jpeg(300, 300)));

        assertThat(call(mara.token(), "DELETE", "/api/v1/me?confirm=true", null).statusCode())
                .isEqualTo(204);

        assertThat(files()).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM profile_photos", Integer.class))
                .isZero();
    }

    // ---------------------------------------------------------------- helpers

    static byte[] jpeg(int width, int height) {
        return PhotoImagesTest.encode(PhotoImagesTest.halves(width, height, BufferedImage.TYPE_INT_RGB), "jpeg");
    }

    List<String> files() {
        return s3.listObjectsV2(b -> b.bucket(BUCKET)).contents().stream()
                .map(S3Object::key)
                .toList();
    }

    static URI mailpit(String path) {
        return URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + path);
    }

    JsonNode me(Person who) throws Exception {
        return ok(call(who.token(), "GET", "/api/v1/me", null));
    }

    JsonNode profile(Person viewer, Person of) throws Exception {
        return ok(call(viewer.token(), "GET", "/api/v1/players/" + of.id() + "?sportId=football", null));
    }

    /** The address of this person's photo in a list of players, {@code null} when they show with their initial. */
    static String avatarIn(JsonNode players, Person who) {
        for (JsonNode p : players) {
            if (who.id().toString().equals(p.get("userId").asString())) {
                return p.get("avatarUrl").isNull() ? null : p.get("avatarUrl").asString();
            }
        }
        throw new AssertionError("Not in the list");
    }

    /** The photo next to the newest text message. */
    String senderAvatar(Person viewer, String chat) throws Exception {
        for (JsonNode m : ok(call(viewer.token(), "GET", "/api/v1/chats/" + chat + "/messages", null))
                .get("items")) {
            if (!m.get("sender").isNull()) {
                JsonNode avatar = m.get("sender").get("avatarUrl");
                return avatar.isNull() ? null : avatar.asString();
            }
        }
        throw new AssertionError("No text message");
    }

    HttpResponse<byte[]> photo(Person who, String address) throws Exception {
        return HTTP_BYTES.send(
                HttpRequest.newBuilder(url(address))
                        .header("Authorization", "Bearer " + who.token())
                        .build(),
                HttpResponse.BodyHandlers.ofByteArray());
    }

    /** Sends the form; without a photo, the form has another field only. */
    HttpResponse<String> upload(Person who, byte[] photo) throws Exception {
        String boundary = "courtal-" + UUID.randomUUID();
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        String head = photo == null
                ? "name=\"other\"\r\n\r\n"
                : "name=\"photo\"; filename=\"me.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n";
        body.write(("--" + boundary + "\r\nContent-Disposition: form-data; " + head).getBytes(StandardCharsets.UTF_8));
        body.write(photo == null ? "x".getBytes(StandardCharsets.UTF_8) : photo);
        body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        return send(HttpRequest.newBuilder(url("/api/v1/me/photo"))
                .header("Authorization", "Bearer " + who.token())
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .PUT(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()))
                .build());
    }

    void assertPhotoError(HttpResponse<String> r) {
        assertThat(r.statusCode()).as(r.body()).isEqualTo(400);
        assertThat(json.readTree(r.body()).get("errors").get(0).get("field").asString())
                .isEqualTo("photo");
    }
}
