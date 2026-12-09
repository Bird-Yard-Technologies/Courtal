package app.courtal.chat;

import app.courtal.notification.NotificationTexts;
import app.courtal.notification.NotificationType;
import app.courtal.notification.Notifications;
import app.courtal.user.Language;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * "New message in {game}" for the chat's other members, grouped per chat while unread ({@code chat_message}). Opening
 * the chat marks them read. A failure is logged and never undoes the message.
 */
@Component
class ChatNotifications {

    private static final Logger log = LoggerFactory.getLogger(ChatNotifications.class);

    private final Notifications notifications;
    private final NamedParameterJdbcTemplate jdbc;

    ChatNotifications(Notifications notifications, NamedParameterJdbcTemplate jdbc) {
        this.notifications = notifications;
        this.jdbc = jdbc;
    }

    private record Titles(String en, String ro) {
        String in(Language lang) {
            return lang == Language.ro ? ro : en;
        }
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(ChatEvents.MessageSent e) {
        try {
            Titles titles = jdbc.queryForObject(
                    "SELECT f.title_en, f.title_ro FROM games g"
                            + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id WHERE g.id = :game",
                    Map.of("game", e.gameId()),
                    (rs, i) -> new Titles(rs.getString("title_en"), rs.getString("title_ro")));
            List<UUID> others = jdbc.queryForList(
                    "SELECT user_id FROM chat_members WHERE chat_id = :chat AND user_id <> :sender",
                    Map.of("chat", e.chatId(), "sender", e.senderId()),
                    UUID.class);
            for (UUID member : others) {
                notifications.notify(
                        member,
                        NotificationType.chat_message,
                        e.gameId(),
                        e.chatId(),
                        e.chatId().toString(),
                        (lang, n) -> NotificationTexts.chatMessage(lang, n, titles.in(lang)));
            }
        } catch (RuntimeException ex) {
            log.error("Could not notify about a message in chat {}", e.chatId(), ex);
        }
    }
}
