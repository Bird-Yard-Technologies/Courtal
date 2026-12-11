package app.courtal.notification;

import app.courtal.common.error.ProblemHandler;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Web push for the whole app. Push is off until both VAPID keys are set ({@code PUSH_VAPID_PUBLIC_KEY} and
 * {@code PUSH_VAPID_PRIVATE_KEY}). Subscriptions may only point at the known push services, so the server never posts
 * to an address someone typed in.
 */
@Component
class PushSender {

    private final WebPush push;
    private final List<String> allowedHosts;
    private final boolean allowHttp;

    PushSender(
            @Value("${courtal.push.vapid-public-key:}") String publicKey,
            @Value("${courtal.push.vapid-private-key:}") String privateKey,
            @Value("${courtal.push.subject:mailto:support@courtal.ro}") String subject,
            @Value("${courtal.push.allowed-hosts}") List<String> allowedHosts,
            @Value("${courtal.push.allow-http:false}") boolean allowHttp,
            Clock clock) {
        HttpClient http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
        this.push = publicKey.isBlank() || privateKey.isBlank()
                ? null
                : new WebPush(publicKey.trim(), privateKey.trim(), subject, http, clock);
        this.allowedHosts = allowedHosts.stream()
                .map(h -> h.trim().toLowerCase(Locale.ROOT))
                .filter(h -> !h.isEmpty())
                .toList();
        this.allowHttp = allowHttp;
    }

    boolean enabled() {
        return push != null;
    }

    /** The VAPID public key for the browsers, or {@code null} when push is off. */
    String publicKey() {
        return push == null ? null : push.publicKey();
    }

    WebPush.Result send(WebPush.Subscription to, byte[] payload) {
        return push == null ? WebPush.Result.FAILED : push.send(to, payload);
    }

    /** Refuses endpoints that are not HTTPS addresses of a known push service. */
    void checkEndpoint(String endpoint) {
        URI uri;
        try {
            uri = URI.create(endpoint);
        } catch (IllegalArgumentException e) {
            throw ProblemHandler.fieldProblem("endpoint", "This is not a push service address.");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        boolean schemeOk = scheme.equals("https") || (allowHttp && scheme.equals("http"));
        boolean hostOk = allowedHosts.stream().anyMatch(h -> host.equals(h) || host.endsWith("." + h));
        if (!schemeOk || !hostOk || uri.getUserInfo() != null) {
            throw ProblemHandler.fieldProblem("endpoint", "This is not a push service address.");
        }
    }
}
