package app.courtal.chat;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

/**
 * Checks every frame a client sends on the live connection.
 *
 * <ul>
 *   <li>{@code CONNECT}: signs in with {@code Authorization: Bearer} (apps), or with the website's session cookie from
 *       the handshake plus {@code X-XSRF-TOKEN}, which must match the {@code XSRF-TOKEN} cookie.
 *   <li>{@code SUBSCRIBE}: only to {@code /topic/chats/{chatId}}, and only by the chat's members. Checked every time.
 *   <li>{@code SEND}: refused; messages are sent over REST.
 * </ul>
 */
@Component
class LiveChatGate implements ChannelInterceptor {

    private static final Pattern CHAT_TOPIC = Pattern.compile("^/topic/chats/([0-9a-fA-F-]{36})$");

    private final JwtDecoder tokens;
    private final Chats chats;
    private final LiveSubscriptions subscriptions;

    LiveChatGate(JwtDecoder tokens, Chats chats, LiveSubscriptions subscriptions) {
        this.tokens = tokens;
        this.chats = chats;
        this.subscriptions = subscriptions;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor frame = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (frame == null || frame.getCommand() == null) {
            return message;
        }
        switch (frame.getCommand()) {
            case CONNECT, STOMP -> frame.setUser(signIn(frame));
            case SUBSCRIBE -> {
                UUID userId = userId(frame.getUser());
                UUID chatId = chatId(frame.getDestination());
                if (chatId == null || !chats.isMember(userId, chatId)) {
                    throw new LiveChatDenied("chat-not-found");
                }
                subscriptions.add(frame.getSessionId(), frame.getSubscriptionId(), chatId, userId);
            }
            case UNSUBSCRIBE -> subscriptions.remove(frame.getSessionId(), frame.getSubscriptionId());
            case SEND -> throw new LiveChatDenied("send-over-rest");
            default -> {}
        }
        return message;
    }

    private JwtAuthenticationToken signIn(StompHeaderAccessor frame) {
        String token = null;
        String authorization = frame.getFirstNativeHeader("Authorization");
        if (authorization != null && authorization.regionMatches(true, 0, "Bearer ", 0, 7)) {
            token = authorization.substring(7).trim();
        } else {
            Map<String, Object> attributes = frame.getSessionAttributes();
            Object cookie = attributes == null ? null : attributes.get(LiveChatConfig.ACCESS_COOKIE);
            Object xsrfCookie = attributes == null ? null : attributes.get(LiveChatConfig.XSRF_COOKIE);
            String xsrfHeader = frame.getFirstNativeHeader("X-XSRF-TOKEN");
            if (cookie instanceof String c && xsrfCookie instanceof String x && same(x, xsrfHeader)) {
                token = c;
            }
        }
        if (token == null || token.isEmpty()) {
            throw new LiveChatDenied("unauthorized");
        }
        try {
            Jwt jwt = tokens.decode(token);
            return new JwtAuthenticationToken(jwt, List.of(), jwt.getSubject());
        } catch (JwtException ex) {
            throw new LiveChatDenied("unauthorized");
        }
    }

    private static boolean same(String expected, String given) {
        return given != null
                && !expected.isEmpty()
                && MessageDigest.isEqual(
                        expected.getBytes(StandardCharsets.UTF_8), given.getBytes(StandardCharsets.UTF_8));
    }

    private static UUID userId(Principal user) {
        if (user instanceof JwtAuthenticationToken jwt) {
            return UUID.fromString(jwt.getToken().getSubject());
        }
        throw new LiveChatDenied("unauthorized");
    }

    private static UUID chatId(String destination) {
        Matcher m = destination == null ? null : CHAT_TOPIC.matcher(destination);
        if (m == null || !m.matches()) {
            return null;
        }
        try {
            return UUID.fromString(m.group(1));
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }
}
