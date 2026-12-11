package app.courtal.notification;

import app.courtal.api.model.PushSubscriptionInputDto;
import app.courtal.common.error.ProblemHandler;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The browsers that receive someone's push notifications. */
@Service
class PushSubscriptions {

    private final NamedParameterJdbcTemplate jdbc;
    private final PushSender push;
    private final Clock clock;

    PushSubscriptions(NamedParameterJdbcTemplate jdbc, PushSender push, Clock clock) {
        this.jdbc = jdbc;
        this.push = push;
        this.clock = clock;
    }

    /** Adds or refreshes this browser for the person; a browser that belonged to someone else moves to them. */
    @Transactional
    public void add(UUID userId, PushSubscriptionInputDto in) {
        push.checkEndpoint(in.getEndpoint());
        if (decodedLength(in.getKeys().getP256dh()) != 65) {
            throw ProblemHandler.fieldProblem("keys.p256dh", "This is not a browser push key.");
        }
        if (decodedLength(in.getKeys().getAuth()) != 16) {
            throw ProblemHandler.fieldProblem("keys.auth", "This is not a browser push secret.");
        }
        jdbc.update(
                """
                INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at)
                VALUES (:id, :user, :endpoint, :p256dh, :auth, :now)
                ON CONFLICT (endpoint) DO UPDATE
                    SET user_id = :user, p256dh = :p256dh, auth = :auth, created_at = :now, last_sent_at = NULL
                """,
                new MapSqlParameterSource()
                        .addValue("id", UUID.randomUUID())
                        .addValue("user", userId)
                        .addValue("endpoint", in.getEndpoint())
                        .addValue("p256dh", in.getKeys().getP256dh())
                        .addValue("auth", in.getKeys().getAuth())
                        .addValue("now", Timestamp.from(clock.instant())));
    }

    @Transactional
    public void remove(UUID userId, String endpoint) {
        jdbc.update(
                "DELETE FROM push_subscriptions WHERE user_id = :user AND endpoint = :endpoint",
                Map.of("user", userId, "endpoint", endpoint));
    }

    List<WebPush.Subscription> of(UUID userId) {
        return jdbc.query(
                "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = :user ORDER BY created_at",
                Map.of("user", userId),
                (rs, i) -> new WebPush.Subscription(
                        rs.getString("endpoint"), rs.getString("p256dh"), rs.getString("auth")));
    }

    boolean any(UUID userId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM push_subscriptions WHERE user_id = :user)",
                Map.of("user", userId),
                Boolean.class));
    }

    void sent(String endpoint) {
        jdbc.update(
                "UPDATE push_subscriptions SET last_sent_at = :now WHERE endpoint = :endpoint",
                new MapSqlParameterSource()
                        .addValue("now", Timestamp.from(clock.instant()))
                        .addValue("endpoint", endpoint));
    }

    /** The push service said this browser is gone. */
    void forget(String endpoint) {
        jdbc.update("DELETE FROM push_subscriptions WHERE endpoint = :endpoint", Map.of("endpoint", endpoint));
    }

    private static int decodedLength(String base64Url) {
        try {
            return Base64.getUrlDecoder().decode(base64Url.replace("=", "")).length;
        } catch (IllegalArgumentException e) {
            return -1;
        }
    }
}
