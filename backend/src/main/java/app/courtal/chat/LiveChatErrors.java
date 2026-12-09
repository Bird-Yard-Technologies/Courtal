package app.courtal.chat;

import java.nio.charset.StandardCharsets;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.web.socket.messaging.StompSubProtocolErrorHandler;

/**
 * Turns a refused frame into an ERROR frame with a short code in its {@code message} header ({@code unauthorized},
 * {@code chat-not-found}), as {@code api/CHAT.md} describes. The server closes the connection after it.
 */
class LiveChatErrors extends StompSubProtocolErrorHandler {

    @Override
    public Message<byte[]> handleClientMessageProcessingError(Message<byte[]> clientMessage, Throwable ex) {
        for (Throwable t = ex; t != null; t = t.getCause()) {
            if (t instanceof LiveChatDenied denied) {
                StompHeaderAccessor error = StompHeaderAccessor.create(StompCommand.ERROR);
                error.setMessage(denied.code());
                error.setLeaveMutable(true);
                return MessageBuilder.createMessage(
                        denied.code().getBytes(StandardCharsets.UTF_8), error.getMessageHeaders());
            }
        }
        return super.handleClientMessageProcessingError(clientMessage, ex);
    }
}
