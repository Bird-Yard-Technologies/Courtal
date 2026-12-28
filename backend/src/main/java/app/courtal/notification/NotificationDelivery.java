package app.courtal.notification;

import app.courtal.api.model.NotificationTypeDto;
import app.courtal.api.model.PushMessageDto;
import app.courtal.common.mail.Email;
import app.courtal.common.mail.EmailSender;
import app.courtal.user.Language;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Sends the waiting emails and pushes (COURTAL-79), a few seconds after the notification is stored. Each send reads
 * the notification's latest text, so a burst grouped in the meantime goes out once. A notification already read in
 * the app is not sent, nor an email to an address that is not confirmed yet (COURTAL-167). Failures are retried a few
 * times with a growing delay, then dropped.
 */
@Component
class NotificationDelivery {

    private static final Logger log = LoggerFactory.getLogger(NotificationDelivery.class);
    static final int MAX_ATTEMPTS = 5;
    private static final int BATCH = 50;

    private final NamedParameterJdbcTemplate jdbc;
    private final EmailSender email;
    private final PushSender push;
    private final PushSubscriptions subscriptions;
    private final JsonMapper json;
    private final Clock clock;
    private final String webUrl;

    NotificationDelivery(
            NamedParameterJdbcTemplate jdbc,
            EmailSender email,
            PushSender push,
            PushSubscriptions subscriptions,
            JsonMapper json,
            Clock clock,
            @Value("${courtal.web-url}") String webUrl) {
        this.jdbc = jdbc;
        this.email = email;
        this.push = push;
        this.subscriptions = subscriptions;
        this.json = json;
        this.clock = clock;
        this.webUrl = webUrl.replaceAll("/+$", "");
    }

    private record Due(
            UUID id,
            String channel,
            int attempts,
            UUID notificationId,
            UUID userId,
            NotificationType type,
            String text,
            int count,
            UUID gameId,
            UUID chatId,
            UUID groupId,
            UUID courtBookingId,
            String courtSheet,
            boolean read,
            String address,
            boolean confirmed,
            Language language,
            String inviteCode) {}

    @Scheduled(
            fixedDelayString = "${courtal.notifications.deliver-every:5s}",
            initialDelayString = "${courtal.notifications.deliver-every:5s}")
    public void run() {
        try {
            sendDue();
        } catch (RuntimeException e) {
            log.warn("Sending notifications failed", e);
        }
    }

    /** Sends what is due now; returns how many were sent or dropped. */
    @Transactional
    public int sendDue() {
        Instant now = clock.instant();
        List<Due> due = jdbc.query(
                "SELECT" + CourtSheets.COLUMN + """
                       , d.id, d.channel, d.attempts, n.id AS notification_id, n.user_id, n.type, n.text, n.count,
                       n.game_id, n.chat_id, n.group_id, n.court_booking_id, n.read_at IS NOT NULL AS read, u.email,
                       u.email_confirmed_at IS NOT NULL AS confirmed, u.language, g.invite_code
                FROM notification_deliveries d
                JOIN notifications n ON n.id = d.notification_id
                JOIN users u ON u.id = n.user_id
                LEFT JOIN games g ON g.id = n.game_id
                WHERE d.due_at <= :now
                ORDER BY d.due_at
                LIMIT :batch
                FOR UPDATE OF d SKIP LOCKED
                """,
                new MapSqlParameterSource().addValue("now", Timestamp.from(now)).addValue("batch", BATCH),
                (rs, i) -> new Due(
                        rs.getObject("id", UUID.class),
                        rs.getString("channel"),
                        rs.getInt("attempts"),
                        rs.getObject("notification_id", UUID.class),
                        rs.getObject("user_id", UUID.class),
                        NotificationType.valueOf(rs.getString("type")),
                        rs.getString("text"),
                        rs.getInt("count"),
                        rs.getObject("game_id", UUID.class),
                        rs.getObject("chat_id", UUID.class),
                        rs.getObject("group_id", UUID.class),
                        rs.getObject("court_booking_id", UUID.class),
                        rs.getString("court_sheet"),
                        rs.getBoolean("read"),
                        rs.getString("email"),
                        rs.getBoolean("confirmed"),
                        Language.valueOf(rs.getString("language")),
                        rs.getString("invite_code")));
        int finished = 0;
        for (Due d : due) {
            // A confirmation of what they did themselves is never unread.
            boolean old = d.read() && d.type() != NotificationType.court_booking_made;
            boolean done = old || (d.channel().equals("email") ? sendEmail(d) : sendPush(d));
            if (done || d.attempts() + 1 >= MAX_ATTEMPTS) {
                if (!done) {
                    log.warn("Gave up sending {} {} after {} attempts", d.channel(), d.notificationId(), MAX_ATTEMPTS);
                }
                jdbc.update("DELETE FROM notification_deliveries WHERE id = :id", Map.of("id", d.id()));
                finished++;
            } else {
                Duration wait = Duration.ofMinutes(1L << d.attempts());
                jdbc.update(
                        "UPDATE notification_deliveries SET attempts = attempts + 1, due_at = :due WHERE id = :id",
                        new MapSqlParameterSource()
                                .addValue("due", Timestamp.from(now.plus(wait)))
                                .addValue("id", d.id()));
            }
        }
        return finished;
    }

    /** The game's link when there is a game, the group sheet for the group types, the court booking, otherwise the website. */
    private String link(Due d) {
        if (d.inviteCode() != null) {
            return webUrl + "/g/" + d.inviteCode();
        }
        if (d.courtBookingId() != null) {
            return webUrl + "/bookings/" + d.courtBookingId();
        }
        if (d.courtSheet() != null) {
            return webUrl + "/courts?sheet=court:" + d.courtSheet();
        }
        return d.groupId() == null ? webUrl : webUrl + "/groups/" + d.groupId();
    }

    /** Done when sent; an address that is not confirmed gets nothing, and the email is dropped. */
    private boolean sendEmail(Due d) {
        if (!d.confirmed()) {
            return true;
        }
        try {
            email.send(new Email(
                    d.address(),
                    d.text().lines().findFirst().orElse(""),
                    NotificationTexts.email(d.language(), d.text(), link(d))));
            return true;
        } catch (RuntimeException e) {
            log.warn("Could not email notification {}", d.notificationId(), e);
            return false;
        }
    }

    /** Done when at least one browser got it, or none is left to try. */
    private boolean sendPush(Due d) {
        if (!push.enabled()) {
            return true;
        }
        List<WebPush.Subscription> browsers = subscriptions.of(d.userId());
        if (browsers.isEmpty()) {
            return true;
        }
        byte[] payload = json.writeValueAsString(new PushMessageDto(
                                d.notificationId(),
                                NotificationTypeDto.fromValue(d.type().name()),
                                d.text(),
                                d.count(),
                                d.gameId(),
                                d.chatId(),
                                d.groupId(),
                                d.courtBookingId(),
                                link(d),
                                d.notificationId().toString())
                        .courtSheet(d.courtSheet()))
                .getBytes(StandardCharsets.UTF_8);
        boolean anySent = false;
        boolean anyFailed = false;
        for (WebPush.Subscription browser : browsers) {
            switch (push.send(browser, payload)) {
                case SENT -> {
                    anySent = true;
                    subscriptions.sent(browser.endpoint());
                }
                case GONE -> subscriptions.forget(browser.endpoint());
                case FAILED -> anyFailed = true;
            }
        }
        return anySent || !anyFailed;
    }
}
