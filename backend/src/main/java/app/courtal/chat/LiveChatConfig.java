package app.courtal.chat;

import app.courtal.auth.SessionCookies;
import jakarta.servlet.http.Cookie;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.springframework.web.socket.server.HandshakeInterceptor;

/**
 * The live connection of the group chat (see {@code api/CHAT.md}): STOMP 1.2 over a plain WebSocket at {@code /ws},
 * one topic per chat, heartbeats every 10 seconds. Clients only subscribe; messages are sent over REST.
 *
 * <p>The broker lives in this backend's memory, which is enough for one instance. Several instances would need an
 * external broker so that a message sent to one reaches people connected to another.
 */
@Configuration(proxyBeanMethods = false)
@EnableWebSocketMessageBroker
class LiveChatConfig implements WebSocketMessageBrokerConfigurer {

    static final String ACCESS_COOKIE = "live.access";
    static final String XSRF_COOKIE = "live.xsrf";

    private final LiveChatGate gate;
    private final String[] allowedOrigins;
    private TaskScheduler heartbeats;

    LiveChatConfig(
            LiveChatGate gate, @Value("${courtal.chat.allowed-origins:${courtal.web-url}}") String[] allowedOrigins) {
        this.gate = gate;
        this.allowedOrigins = allowedOrigins;
    }

    /** The broker's own scheduler, for the heartbeats. Lazy, because the broker is configured by this class. */
    @org.springframework.beans.factory.annotation.Autowired
    void setHeartbeats(@Lazy TaskScheduler messageBrokerTaskScheduler) {
        this.heartbeats = messageBrokerTaskScheduler;
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // The apps send no Origin header and are let through; browsers must come from the website.
        registry.addEndpoint("/ws").setAllowedOriginPatterns(allowedOrigins).addInterceptors(new CookieCapture());
        registry.setErrorHandler(new LiveChatErrors());
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic")
                .setHeartbeatValue(new long[] {10_000, 10_000})
                .setTaskScheduler(heartbeats);
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(gate);
    }

    /** Keeps the website's session and CSRF cookies from the handshake, for signing in on CONNECT. */
    static final class CookieCapture implements HandshakeInterceptor {

        @Override
        public boolean beforeHandshake(
                ServerHttpRequest request,
                ServerHttpResponse response,
                WebSocketHandler handler,
                Map<String, Object> attributes) {
            if (request instanceof ServletServerHttpRequest servlet
                    && servlet.getServletRequest().getCookies() != null) {
                for (Cookie c : servlet.getServletRequest().getCookies()) {
                    if (SessionCookies.ACCESS.equals(c.getName())) {
                        attributes.put(ACCESS_COOKIE, c.getValue());
                    } else if ("XSRF-TOKEN".equals(c.getName())) {
                        attributes.put(XSRF_COOKIE, c.getValue());
                    }
                }
            }
            return true;
        }

        @Override
        public void afterHandshake(
                ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler, Exception ex) {}
    }
}
