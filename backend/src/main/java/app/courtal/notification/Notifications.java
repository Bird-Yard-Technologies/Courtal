package app.courtal.notification;

import app.courtal.api.model.NotificationDto;
import app.courtal.api.model.NotificationTypeDto;
import app.courtal.api.model.NotificationsPageDto;
import app.courtal.common.PageCursor;
import app.courtal.user.Language;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Stores notifications per person and lists them. Every feature notifies through {@link #notify}; a burst of the same
 * type about the same game or chat updates the person's unread notification instead of adding another one.
 */
@Service
public class Notifications {

    /** Writes the text in the recipient's language, for how many events the notification now groups. */
    @FunctionalInterface
    public interface Text {
        String render(Language language, int count);
    }

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;
    private final NotificationSettings settings;
    private final PushSubscriptions subscriptions;
    private final PushSender push;

    Notifications(
            NamedParameterJdbcTemplate jdbc,
            Clock clock,
            NotificationSettings settings,
            PushSubscriptions subscriptions,
            PushSender push) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.settings = settings;
        this.subscriptions = subscriptions;
        this.push = push;
    }

    /**
     * Notifies one person. {@code groupKey} says what bursts are grouped by, usually the game or chat id. A recipient
     * who no longer exists is skipped.
     */
    @Transactional
    public void notify(UUID recipient, NotificationType type, UUID gameId, UUID chatId, String groupKey, Text text) {
        notify(recipient, type, gameId, chatId, null, groupKey, text);
    }

    /**
     * Notifies a player about their court booking (COURTAL-274); {@code gameId} is the game the court is for,
     * if any. A second change before they read it updates the text.
     */
    @Transactional
    public void notifyAboutCourt(
            UUID recipient, NotificationType type, UUID gameId, UUID courtBookingId, Function<Language, String> text) {
        send(
                recipient,
                type,
                gameId,
                null,
                null,
                courtBookingId,
                courtBookingId.toString(),
                (lang, n) -> text.apply(lang));
    }

    /**
     * Reminds a player of a booked court (COURTAL-280). {@code key} is one per reminder: the second must not disappear
     * into the first, unread one, which would send no email.
     */
    @Transactional
    public void remindOfCourt(
            UUID recipient, UUID gameId, UUID courtBookingId, String key, Function<Language, String> text) {
        send(
                recipient,
                NotificationType.court_booking_reminder,
                gameId,
                null,
                null,
                courtBookingId,
                courtBookingId + ":" + key,
                (lang, n) -> text.apply(lang));
    }

    /** The same, for a notification that opens a group sheet ({@code groupId}), such as a group invitation. */
    @Transactional
    public void notify(
            UUID recipient, NotificationType type, UUID gameId, UUID chatId, UUID groupId, String groupKey, Text text) {
        send(recipient, type, gameId, chatId, groupId, null, groupKey, text);
    }

    private void send(
            UUID recipient,
            NotificationType type,
            UUID gameId,
            UUID chatId,
            UUID groupId,
            UUID courtBookingId,
            String groupKey,
            Text text) {
        List<String> found =
                jdbc.queryForList("SELECT language FROM users WHERE id = :id", Map.of("id", recipient), String.class);
        if (found.isEmpty()) {
            return;
        }
        Language language = Language.valueOf(found.getFirst());
        Timestamp now = Timestamp.from(clock.instant());
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("id", UUID.randomUUID())
                .addValue("user", recipient)
                .addValue("type", type.name())
                .addValue("text", text.render(language, 1))
                .addValue("game", gameId)
                .addValue("chat", chatId)
                .addValue("group", groupId)
                .addValue("courtBooking", courtBookingId)
                .addValue("key", groupKey)
                .addValue("now", now);
        record Upserted(UUID id, int count) {}
        Upserted row = jdbc.queryForObject(
                """
                INSERT INTO notifications (id, user_id, type, text, game_id, chat_id, group_id,
                                           court_booking_id, group_key, created_at, updated_at)
                VALUES (:id, :user, :type, :text, :game, :chat, :group, :courtBooking, :key, :now, :now)
                ON CONFLICT (user_id, type, group_key) WHERE read_at IS NULL
                DO UPDATE SET count = notifications.count + 1, updated_at = :now
                RETURNING id, count
                """, p, (rs, i) -> new Upserted(rs.getObject("id", UUID.class), rs.getInt("count")));
        if (row.count() > 1) {
            jdbc.update(
                    "UPDATE notifications SET text = :text WHERE id = :id",
                    Map.of("text", text.render(language, row.count()), "id", row.id()));
        }
        // Email and push (COURTAL-79). A burst sends one email, when it starts; push follows every update, and the
        // browser replaces the earlier one.
        NotificationSettings.Channels channels = settings.of(recipient, type);
        if (channels.email() && row.count() == 1) {
            deliver(row.id(), "email", now);
        }
        if (channels.push() && push.enabled() && subscriptions.any(recipient)) {
            deliver(row.id(), "push", now);
        }
    }

    private void deliver(UUID notificationId, String channel, Timestamp now) {
        jdbc.update(
                """
                INSERT INTO notification_deliveries (id, notification_id, channel, due_at, created_at)
                VALUES (:id, :notification, :channel, :now, :now)
                ON CONFLICT (notification_id, channel) DO NOTHING
                """,
                new MapSqlParameterSource()
                        .addValue("id", UUID.randomUUID())
                        .addValue("notification", notificationId)
                        .addValue("channel", channel)
                        .addValue("now", now));
    }

    @Transactional(readOnly = true)
    public NotificationsPageDto list(UUID userId, String cursor, int limit) {
        PageCursor after = PageCursor.decode(cursor);
        MapSqlParameterSource p =
                new MapSqlParameterSource().addValue("user", userId).addValue("limit", limit + 1);
        String sql =
                "SELECT id, type, text, game_id, chat_id, group_id, court_booking_id, count, read_at, created_at, updated_at"
                        + " FROM notifications WHERE user_id = :user";
        if (after != null) {
            sql += " AND (updated_at, id) < (:afterAt, :afterId)";
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        sql += " ORDER BY updated_at DESC, id DESC LIMIT :limit";
        List<NotificationDto> rows = jdbc.query(
                sql,
                p,
                (rs, i) -> new NotificationDto(
                        rs.getObject("id", UUID.class),
                        NotificationTypeDto.fromValue(rs.getString("type")),
                        rs.getString("text"),
                        rs.getObject("game_id", UUID.class),
                        rs.getObject("chat_id", UUID.class),
                        rs.getObject("group_id", UUID.class),
                        rs.getObject("court_booking_id", UUID.class),
                        rs.getInt("count"),
                        rs.getTimestamp("read_at") != null,
                        rs.getTimestamp("created_at").toInstant().atOffset(ZoneOffset.UTC),
                        rs.getTimestamp("updated_at").toInstant().atOffset(ZoneOffset.UTC)));
        boolean more = rows.size() > limit;
        List<NotificationDto> page = more ? rows.subList(0, limit) : rows;
        Integer unread = jdbc.queryForObject(
                "SELECT count(*) FROM notifications WHERE user_id = :user AND read_at IS NULL",
                Map.of("user", userId),
                Integer.class);
        String next = null;
        if (more) {
            NotificationDto last = page.getLast();
            next = new PageCursor(last.getUpdatedAt().toInstant(), last.getId()).encode();
        }
        return new NotificationsPageDto(page, next, unread);
    }

    /** Marks these notifications read, or all of them when {@code ids} is empty. Other people's ids are ignored. */
    @Transactional
    public void markRead(UUID userId, List<UUID> ids) {
        Instant now = clock.instant();
        MapSqlParameterSource p =
                new MapSqlParameterSource().addValue("user", userId).addValue("now", Timestamp.from(now));
        String sql = "UPDATE notifications SET read_at = :now WHERE user_id = :user AND read_at IS NULL";
        if (ids != null && !ids.isEmpty()) {
            sql += " AND id IN (:ids)";
            p.addValue("ids", ids);
        }
        jdbc.update(sql, p);
    }
}
