package app.courtal.notification;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import app.courtal.management.CalendarStore;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-79: notifications reach people by email (Mailpit here) and by web push (a push service on localhost that
 * decrypts like a browser), following their settings.
 */
class NotificationDeliveryTest extends GameTestSupport {

    static final GenericContainer<?> MAILPIT = new GenericContainer<>("axllent/mailpit:v1.34")
            .withExposedPorts(1025, 8025)
            .waitingFor(Wait.forListeningPort());

    static final TestPushService PUSH_SERVICE;
    static final String[] VAPID;

    static {
        MAILPIT.start();
        try {
            PUSH_SERVICE = new TestPushService();
            VAPID = TestPushService.vapidKeys();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void services(DynamicPropertyRegistry registry) {
        registry.add("spring.mail.host", MAILPIT::getHost);
        registry.add("spring.mail.port", () -> MAILPIT.getMappedPort(1025));
        registry.add("courtal.push.vapid-public-key", () -> VAPID[0]);
        registry.add("courtal.push.vapid-private-key", () -> VAPID[1]);
        registry.add("courtal.web-url", () -> "https://courtal.test");
    }

    @AfterAll
    static void stop() {
        PUSH_SERVICE.close();
    }

    @Autowired
    NotificationDelivery delivery;

    Person andrei;
    Person mara;
    Person ioana;
    TestPushService.Browser andreisPhone;

    @BeforeEach
    void setUp() throws Exception {
        PUSH_SERVICE.clear();
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
        ioana = person("ioana", "en");
        andreisPhone = PUSH_SERVICE.browser("andrei-" + andrei.id());
        assertThat(subscribe(andrei, andreisPhone).statusCode()).isEqualTo(204);
        // Notification emails go only to confirmed addresses (COURTAL-167); the sign-up links are not needed here.
        jdbc.update("UPDATE users SET email_confirmed_at = now()");
        clearInbox();
    }

    void clearInbox() throws Exception {
        send(HttpRequest.newBuilder(mailpit("/api/v1/messages")).DELETE().build());
    }

    HttpResponse<String> subscribe(Person who, TestPushService.Browser browser) throws Exception {
        ObjectNode body = json.createObjectNode().put("endpoint", browser.endpoint());
        body.putObject("keys").put("p256dh", browser.p256dh()).put("auth", browser.authSecret());
        return call(who.token(), "POST", "/api/v1/me/push-subscriptions", body);
    }

    JsonNode settings(Person who) throws Exception {
        return ok(call(who.token(), "GET", "/api/v1/me/notification-settings", null));
    }

    void set(Person who, String type, boolean email, boolean push) throws Exception {
        ObjectNode body = json.createObjectNode();
        body.putArray("items").addObject().put("type", type).put("email", email).put("push", push);
        ok(call(who.token(), "PATCH", "/api/v1/me/notification-settings", body));
    }

    List<JsonNode> pushes(TestPushService.Browser browser) {
        return PUSH_SERVICE.received(browser).stream()
                .map(r -> json.readTree(r.payload()))
                .toList();
    }

    JsonNode inbox() throws Exception {
        return json.readTree(
                send(HttpRequest.newBuilder(mailpit("/api/v1/messages")).GET().build())
                        .body());
    }

    String emailText(String id) throws Exception {
        return json.readTree(send(HttpRequest.newBuilder(mailpit("/api/v1/message/" + id))
                                .GET()
                                .build())
                        .body())
                .get("Text")
                .asString();
    }

    static URI mailpit(String path) {
        return URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + path);
    }

    @Test
    void theDefaultsAndThePushKeyAreListed() throws Exception {
        JsonNode s = settings(mara);
        assertThat(s.get("pushPublicKey").asString()).isEqualTo(VAPID[0]);
        assertThat(s.get("items")).hasSize(NotificationType.values().length);
        for (JsonNode item : s.get("items")) {
            boolean chat = item.get("type").asString().equals("chat_message");
            assertThat(item.get("email").asBoolean()).as(item.toString()).isEqualTo(!chat);
            assertThat(item.get("push").asBoolean()).as(item.toString()).isTrue();
        }

        set(mara, "chat_message", false, false);
        JsonNode chat = null;
        for (JsonNode i : settings(mara).get("items")) {
            if (i.get("type").asString().equals("chat_message")) {
                chat = i;
            }
        }
        assertThat(chat.get("push").asBoolean()).isFalse();
        // Someone else's settings do not change.
        assertThat(settings(ioana).toString())
                .doesNotContain("\"type\":\"chat_message\",\"email\":false,\"push\":false");
    }

    @Autowired
    Notifications notifications;

    @Autowired
    CalendarStore courts;

    /** COURTAL-373: what they booked themselves is not unread, and is sent all the same. */
    @Test
    void aBookedCourtIsConfirmedByEmail() throws Exception {
        UUID venue = courts.createVenue("mail-court", "Baza de test", null);
        UUID court = courts.addCourt(venue, "Teren 1", List.of("tennis"), null, null, 100);
        UUID booking = courts.book(new CalendarStore.NewBooking(
                        venue,
                        court,
                        "tennis",
                        tomorrow.atTime(18, 0)
                                .atZone(ZoneId.of("Europe/Bucharest"))
                                .toInstant(),
                        60,
                        "app",
                        "Mara",
                        null,
                        100,
                        false,
                        null))
                .id();
        notifications.confirmCourt(mara.id(), booking, lang -> "Ai rezervat: Teren 1.\n100 RON.");
        assertThat(delivery.sendDue()).isZero();

        jdbc.update("UPDATE notification_deliveries SET due_at = now() - interval '1 second'");
        assertThat(delivery.sendDue()).isEqualTo(1);
        JsonNode message = inbox().get("messages").get(0);
        assertThat(message.get("Subject").asString()).isEqualTo("Ai rezervat: Teren 1.");
        assertThat(emailText(message.get("ID").asString()))
                .contains("100 RON.", "https://courtal.test/bookings/" + booking);
        jdbc.update("DELETE FROM managed_venues WHERE id = ?", venue);
    }

    @Test
    void aJoinRequestReachesTheOrganiserByEmailAndPush() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));
        ok(ask(mara, game, "def"));

        assertThat(delivery.sendDue()).isEqualTo(2);

        JsonNode mail = inbox();
        assertThat(mail.get("messages_count").asInt()).isEqualTo(1);
        JsonNode message = mail.get("messages").get(0);
        assertThat(message.get("To").get(0).get("Address").asString()).isEqualTo("andrei@example.com");
        assertThat(message.get("Subject").asString()).isEqualTo("Mara asked to join Football 6v6");
        String link = "https://courtal.test/g/" + game.get("code").asString();
        assertThat(emailText(message.get("ID").asString()))
                .contains("Mara asked to join Football 6v6")
                .contains("Open in Courtal: " + link)
                .contains("notification settings");

        List<TestPushService.Received> received = PUSH_SERVICE.received(andreisPhone);
        assertThat(received).hasSize(1);
        assertThat(received.getFirst().headers().get("content-encoding")).isEqualTo("aes128gcm");
        assertThat(received.getFirst().headers().get("authorization"))
                .startsWith("vapid t=")
                .contains("k=" + VAPID[0]);
        JsonNode push = json.readTree(received.getFirst().payload());
        assertThat(push.get("type").asString()).isEqualTo("join_request");
        assertThat(push.get("text").asString()).isEqualTo("Mara asked to join Football 6v6");
        assertThat(push.get("url").asString()).isEqualTo(link);
        assertThat(push.get("gameId").asString()).isEqualTo(game.get("id").asString());
        assertThat(push.get("tag").asString())
                .isEqualTo(push.get("notificationId").asString());

        // Nothing left, and nobody else heard about it.
        assertThat(delivery.sendDue()).isZero();
        assertThat(inbox().get("messages_count").asInt()).isEqualTo(1);
    }

    @Test
    void aGroupNotificationOpensTheGroupSheet() throws Exception {
        ObjectNode in = json.createObjectNode()
                .put("name", "Volei miercuri")
                .put("sportId", "volleyball")
                .put("cityId", "cluj");
        HttpResponse<String> created = call(andrei.token(), "POST", "/api/v1/groups", in);
        assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
        JsonNode group = json.readTree(created.body());
        String code = group.get("code").asString();
        ok(call(mara.token(), "POST", "/api/v1/group-invites/" + code + "/join", null));

        assertThat(delivery.sendDue()).isEqualTo(2);

        String link = "https://courtal.test/groups/" + group.get("id").asString();
        JsonNode message = inbox().get("messages").get(0);
        assertThat(message.get("Subject").asString()).isEqualTo("Mara asked to join the group Volei miercuri");
        assertThat(emailText(message.get("ID").asString())).contains("Open in Courtal: " + link);
        JsonNode push = pushes(andreisPhone).getFirst();
        assertThat(push.get("type").asString()).isEqualTo("group_join_request");
        assertThat(push.get("text").asString()).isEqualTo("Mara asked to join the group Volei miercuri");
        assertThat(push.get("groupId").asString()).isEqualTo(group.get("id").asString());
        assertThat(push.get("gameId").isNull()).isTrue();
        assertThat(push.get("url").asString()).isEqualTo(link);
    }

    @Test
    void aBurstSendsOneEmailAndUpdatesTheSamePush() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));
        ok(ask(mara, game, "def"));
        delivery.sendDue();
        ok(ask(ioana, game, "fwd"));
        delivery.sendDue();

        assertThat(inbox().get("messages_count").asInt()).isEqualTo(1);
        List<JsonNode> pushes = pushes(andreisPhone);
        assertThat(pushes).hasSize(2);
        assertThat(pushes.get(1).get("text").asString()).isEqualTo("2 people asked to join Football 6v6");
        assertThat(pushes.get(1).get("count").asInt()).isEqualTo(2);
        assertThat(pushes.get(1).get("tag").asString())
                .isEqualTo(pushes.get(0).get("tag").asString());
    }

    /** Every new time is emailed, also while the notification before it is unread (COURTAL-364). */
    @Test
    void changesInARowMakeOneEmailAndALaterOneMakesAnother() throws Exception {
        ObjectNode body = football(tomorrow, "19:00", true, "def");
        JsonNode game = create(andrei, body);
        ok(joinByLink(mara, game, "mid"));
        delivery.sendDue();
        clearInbox();
        String path = "/api/v1/games/" + game.get("id").asString();
        ok(call(andrei.token(), "PUT", path, body.put("startTime", "20:00")));
        ok(call(andrei.token(), "PUT", path, body.put("startTime", "20:30")));
        delivery.sendDue();
        assertThat(inbox().get("messages_count").asInt())
                .as("it waits for more changes")
                .isZero();

        twoMinutesLater();
        assertThat(inbox().get("messages_count").asInt()).isEqualTo(1);
        assertThat(inbox().get("messages").get(0).get("Subject").asString()).contains(", la 20:30, ");

        ok(call(andrei.token(), "PUT", path, body.put("startTime", "21:00")));
        twoMinutesLater();
        assertThat(inbox().get("messages_count").asInt()).isEqualTo(2);

        // Seen in the app before the email went out: no email.
        ok(call(andrei.token(), "PUT", path, body.put("startTime", "18:00")));
        ok(detail(mara, game));
        twoMinutesLater();
        assertThat(inbox().get("messages_count").asInt()).isEqualTo(2);
    }

    private void twoMinutesLater() {
        jdbc.update("UPDATE notification_deliveries SET due_at = due_at - interval '2 minutes'");
        delivery.sendDue();
    }

    @Test
    void emailsAreInTheRecipientsLanguage() throws Exception {
        TestPushService.Browser marasPhone = PUSH_SERVICE.browser("mara-" + mara.id());
        subscribe(mara, marasPhone);
        JsonNode game = create(mara, football(tomorrow, "19:00", true, "def"));
        ok(ask(andrei, game, "def"));
        delivery.sendDue();

        JsonNode message = inbox().get("messages").get(0);
        assertThat(message.get("Subject").asString()).isEqualTo("Andrei a cerut un loc în Fotbal 6v6");
        assertThat(emailText(message.get("ID").asString())).contains("Deschide în Courtal: ");
        assertThat(pushes(marasPhone).getFirst().get("text").asString())
                .isEqualTo("Andrei a cerut un loc în Fotbal 6v6");
    }

    /** COURTAL-399: the email and the push open the venue's times at the hour. */
    @Test
    void aFreedHourOpensTheVenueAtThatHour() throws Exception {
        UUID venue = UUID.randomUUID();
        UUID alert = UUID.randomUUID();
        String listed = jdbc.queryForObject("SELECT min(id) FROM venues", String.class);
        jdbc.update(
                "INSERT INTO managed_venues (id, slug, name, courtal_venue_id) VALUES (?, ?, 'Test', ?)",
                venue,
                "t-" + venue,
                listed);
        jdbc.update("""
                INSERT INTO court_alerts (id, user_id, venue_id, sport_id, starts_at, length_minutes, created_at)
                VALUES (?, ?, ?, 'tennis', to_timestamp(1798561800), 60, now())
                """, alert, andrei.id(), venue);
        try {
            notifications.courtIsFree(andrei.id(), alert, lang -> "Free again: Test");
            delivery.sendDue();
            String hour = "court:" + listed + ":tennis:60:1798561800";
            JsonNode message = inbox().get("messages").get(0);
            assertThat(emailText(message.get("ID").asString())).contains("https://courtal.test/courts?sheet=" + hour);
            JsonNode push = pushes(andreisPhone).getLast();
            assertThat("court:" + push.get("courtSheet").asString()).isEqualTo(hour);
            assertThat(push.get("url").asString()).endsWith(hour);
        } finally {
            jdbc.update("DELETE FROM managed_venues WHERE id = ?", venue);
        }
    }

    @Test
    void turningATypeOffStopsIt() throws Exception {
        set(andrei, "join_request", false, true);
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));
        ok(ask(mara, game, "def"));
        delivery.sendDue();
        assertThat(inbox().get("messages_count").asInt()).isZero();
        assertThat(PUSH_SERVICE.received(andreisPhone)).hasSize(1);

        ok(call(andrei.token(), "POST", "/api/v1/me/notifications/read", json.createObjectNode()));
        set(andrei, "join_request", true, false);
        ok(ask(ioana, game, "fwd"));
        delivery.sendDue();
        assertThat(inbox().get("messages_count").asInt()).isEqualTo(1);
        assertThat(PUSH_SERVICE.received(andreisPhone)).hasSize(1);

        // The in-app list still has both.
        JsonNode list = ok(call(andrei.token(), "GET", "/api/v1/me/notifications", null));
        assertThat(list.get("items")).hasSize(2);
    }

    @Test
    void noNotificationEmailGoesToAnAddressThatIsNotConfirmed() throws Exception {
        jdbc.update("UPDATE users SET email_confirmed_at = NULL WHERE id = ?", andrei.id());
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));
        ok(ask(mara, game, "def"));

        assertThat(delivery.sendDue()).isEqualTo(2);
        assertThat(inbox().get("messages_count").asInt()).isZero();
        // Push and the in-app list are not affected, and the email is not kept for later.
        assertThat(PUSH_SERVICE.received(andreisPhone)).hasSize(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_deliveries", Integer.class))
                .isZero();
        JsonNode list = ok(call(andrei.token(), "GET", "/api/v1/me/notifications", null));
        assertThat(list.get("items")).hasSize(1);

        // Andrei asks for the link and confirms his email with it.
        assertThat(call(andrei.token(), "POST", "/api/v1/auth/email-confirmation", null)
                        .statusCode())
                .isEqualTo(202);
        JsonNode link = inbox().get("messages").get(0);
        assertThat(link.get("To").get(0).get("Address").asString()).isEqualTo("andrei@example.com");
        Matcher m = Pattern.compile("https://courtal\\.test/confirm-email\\?token=(\\S+)")
                .matcher(emailText(link.get("ID").asString()));
        assertThat(m.find()).as("the email contains the link").isTrue();
        String token = URLDecoder.decode(m.group(1), StandardCharsets.UTF_8);
        HttpResponse<String> confirmed = send(HttpRequest.newBuilder(url("/api/v1/auth/email-confirmation/confirm"))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString("{\"token\":\"" + token + "\"}"))
                .build());
        assertThat(confirmed.statusCode()).as(confirmed.body()).isEqualTo(204);
        clearInbox();

        // The next request reaches him by email.
        ok(call(andrei.token(), "POST", "/api/v1/me/notifications/read", json.createObjectNode()));
        ok(ask(ioana, game, "fwd"));
        delivery.sendDue();
        JsonNode mail = inbox();
        assertThat(mail.get("messages_count").asInt()).isEqualTo(1);
        assertThat(mail.get("messages").get(0).get("Subject").asString()).isEqualTo("Ioana asked to join Football 6v6");
    }

    @Test
    void aNotificationReadInTheAppIsNotSent() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def"));
        ok(ask(mara, game, "def"));
        ok(call(andrei.token(), "POST", "/api/v1/me/notifications/read", json.createObjectNode()));

        assertThat(delivery.sendDue()).isEqualTo(2);
        assertThat(inbox().get("messages_count").asInt()).isZero();
        assertThat(PUSH_SERVICE.received(andreisPhone)).isEmpty();
    }

    @Test
    void aBrowserThePushServiceCallsGoneIsForgotten() throws Exception {
        PUSH_SERVICE.answer(andreisPhone, 410);
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));
        ok(ask(mara, game, "def"));
        delivery.sendDue();

        assertThat(PUSH_SERVICE.received(andreisPhone)).hasSize(1);
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM push_subscriptions WHERE user_id = ?", Integer.class, andrei.id()))
                .isZero();

        // No browser left: the next request queues no push at all.
        ok(ask(ioana, game, "fwd"));
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM notification_deliveries WHERE channel = 'push'", Integer.class))
                .isZero();
    }

    @Test
    void aFailingPushServiceIsTriedAgainLater() throws Exception {
        PUSH_SERVICE.answer(andreisPhone, 503);
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def"));
        ok(ask(mara, game, "def"));

        delivery.sendDue();
        Integer attempts = jdbc.queryForObject(
                "SELECT attempts FROM notification_deliveries WHERE channel = 'push'", Integer.class);
        assertThat(attempts).isEqualTo(1);
        // Not due again yet.
        assertThat(delivery.sendDue()).isZero();
        assertThat(PUSH_SERVICE.received(andreisPhone)).hasSize(1);
    }

    @Test
    void subscriptionsMustPointAtAPushService() throws Exception {
        ObjectNode body = json.createObjectNode().put("endpoint", "https://evil.example.com/collect");
        body.putObject("keys").put("p256dh", andreisPhone.p256dh()).put("auth", andreisPhone.authSecret());
        HttpResponse<String> r = call(mara.token(), "POST", "/api/v1/me/push-subscriptions", body);
        assertProblem(r, 400, "validation");
        assertThat(r.body()).contains("endpoint");

        body.put("endpoint", "https://fcm.googleapis.com/fcm/send/abc");
        body.putObject("keys").put("p256dh", "short").put("auth", andreisPhone.authSecret());
        r = call(mara.token(), "POST", "/api/v1/me/push-subscriptions", body);
        assertProblem(r, 400, "validation");
        assertThat(r.body()).contains("keys.p256dh");
    }

    @Test
    void aSharedBrowserMovesToWhoeverSignedInLastAndCanBeRemoved() throws Exception {
        assertThat(subscribe(mara, andreisPhone).statusCode()).isEqualTo(204);
        assertThat(jdbc.queryForObject(
                        "SELECT user_id::text FROM push_subscriptions WHERE endpoint = ?",
                        String.class,
                        andreisPhone.endpoint()))
                .isEqualTo(mara.id().toString());

        String q = "?endpoint=" + URLEncoder.encode(andreisPhone.endpoint(), StandardCharsets.UTF_8);
        // Not Andrei's any more: removing it is ignored.
        assertThat(call(andrei.token(), "DELETE", "/api/v1/me/push-subscriptions" + q, null)
                        .statusCode())
                .isEqualTo(204);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM push_subscriptions", Integer.class))
                .isEqualTo(1);
        assertThat(call(mara.token(), "DELETE", "/api/v1/me/push-subscriptions" + q, null)
                        .statusCode())
                .isEqualTo(204);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM push_subscriptions", Integer.class))
                .isZero();
    }
}
