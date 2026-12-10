package app.courtal.chat;

import app.courtal.api.model.ChatEventDto;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.broker.SimpleBrokerMessageHandler;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.util.MimeTypeUtils;
import tools.jackson.databind.json.JsonMapper;

/** Pushes chat events to the people connected to a chat, once the change is committed. Failures are only logged. */
@Component
class LiveChat {

    private static final Logger log = LoggerFactory.getLogger(LiveChat.class);

    private final ObjectProvider<SimpMessagingTemplate> template;
    private final ObjectProvider<SimpleBrokerMessageHandler> broker;
    private final LiveSubscriptions subscriptions;
    private final JsonMapper json;

    LiveChat(
            ObjectProvider<SimpMessagingTemplate> template,
            ObjectProvider<SimpleBrokerMessageHandler> broker,
            LiveSubscriptions subscriptions,
            JsonMapper json) {
        this.template = template;
        this.broker = broker;
        this.subscriptions = subscriptions;
        this.json = json;
    }

    @TransactionalEventListener(fallbackExecution = true)
    void on(ChatEvents.MessageSent e) {
        push(new ChatEventDto(ChatEventDto.TypeEnum.MESSAGE, e.chatId(), e.message()));
    }

    @TransactionalEventListener(fallbackExecution = true)
    void on(ChatEvents.SystemPosted e) {
        push(new ChatEventDto(ChatEventDto.TypeEnum.MESSAGE, e.chatId(), e.message()));
    }

    @TransactionalEventListener(fallbackExecution = true)
    void on(ChatEvents.ChatClosed e) {
        push(new ChatEventDto(ChatEventDto.TypeEnum.CLOSED, e.chatId(), null));
    }

    /** Ends the subscriptions of people who are no longer in the game. */
    @TransactionalEventListener(fallbackExecution = true)
    void on(ChatEvents.MembersRemoved e) {
        try {
            SimpleBrokerMessageHandler handler = broker.getObject();
            for (UUID userId : e.userIds()) {
                for (LiveSubscriptions.Subscription s : subscriptions.takeAll(e.chatId(), userId)) {
                    SimpMessageHeaderAccessor h = SimpMessageHeaderAccessor.create(SimpMessageType.UNSUBSCRIBE);
                    h.setSessionId(s.sessionId());
                    h.setSubscriptionId(s.subscriptionId());
                    handler.getSubscriptionRegistry()
                            .unregisterSubscription(MessageBuilder.createMessage(new byte[0], h.getMessageHeaders()));
                }
            }
        } catch (RuntimeException ex) {
            log.error("Could not end live subscriptions for {}", e, ex);
        }
    }

    private void push(ChatEventDto event) {
        try {
            SimpMessageHeaderAccessor h = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
            h.setContentType(MimeTypeUtils.APPLICATION_JSON);
            h.setLeaveMutable(true);
            template.getObject()
                    .send(
                            "/topic/chats/" + event.getChatId(),
                            MessageBuilder.createMessage(json.writeValueAsBytes(event), h.getMessageHeaders()));
        } catch (RuntimeException ex) {
            log.error("Could not push {} to chat {}", event.getType(), event.getChatId(), ex);
        }
    }
}
