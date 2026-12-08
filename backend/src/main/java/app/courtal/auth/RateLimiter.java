package app.courtal.auth;

import app.courtal.common.error.ApiException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * A fixed-window counter per key (for example "sign-in:ip:1.2.3.4"), kept in memory. Enough for one backend
 * instance; several instances would each count separately, which only makes the limit looser.
 */
@Component
public class RateLimiter {

    private record Window(Instant start, int count) {}

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final Clock clock;

    RateLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Counts one attempt for the key; throws 429 when the limit within the window is passed. */
    public void hit(String key, int limit, Duration window) {
        Instant now = clock.instant();
        Window w = windows.compute(
                key,
                (k, old) -> old == null || !old.start().plus(window).isAfter(now)
                        ? new Window(now, 1)
                        : new Window(old.start(), old.count() + 1));
        if (w.count() > limit) {
            long retryAfter =
                    Math.max(1, Duration.between(now, w.start().plus(window)).toSeconds());
            throw new ApiException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "too-many-requests",
                    "Too many attempts",
                    "Wait a little and try again.",
                    retryAfter);
        }
        if (windows.size() > 50_000) {
            windows.entrySet().removeIf(e -> !e.getValue().start().plus(window).isAfter(now));
        }
    }

    /** Forgets every counter; for tests. */
    void reset() {
        windows.clear();
    }
}
