package app.courtal.chat;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

/** Who is subscribed to which chat on this backend, so that people who leave a game can be dropped from its chat. */
@Component
class LiveSubscriptions {

    record Subscription(String sessionId, String subscriptionId, UUID chatId, UUID userId) {}

    private final Map<String, Subscription> byKey = new ConcurrentHashMap<>();

    void add(String sessionId, String subscriptionId, UUID chatId, UUID userId) {
        byKey.put(key(sessionId, subscriptionId), new Subscription(sessionId, subscriptionId, chatId, userId));
    }

    void remove(String sessionId, String subscriptionId) {
        byKey.remove(key(sessionId, subscriptionId));
    }

    @EventListener
    void on(SessionDisconnectEvent e) {
        byKey.values().removeIf(s -> s.sessionId().equals(e.getSessionId()));
    }

    /** Forgets and returns this person's subscriptions to this chat. */
    List<Subscription> takeAll(UUID chatId, UUID userId) {
        List<Subscription> found = byKey.values().stream()
                .filter(s -> s.chatId().equals(chatId) && s.userId().equals(userId))
                .toList();
        found.forEach(s -> byKey.remove(key(s.sessionId(), s.subscriptionId())));
        return found;
    }

    private static String key(String sessionId, String subscriptionId) {
        return sessionId + "/" + subscriptionId;
    }
}
