package app.courtal.activity;

import app.courtal.game.GameService;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Notes the days on which each signed-in user made a request (COURTAL-256), at most one write per user per day: the
 * days already written are remembered here. A failure is logged and never fails the request.
 */
@Component
public class ActivityRecorder {

    private static final Logger log = LoggerFactory.getLogger(ActivityRecorder.class);

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;
    private final Map<UUID, LocalDate> written = new ConcurrentHashMap<>();

    ActivityRecorder(NamedParameterJdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** The user made a request now. */
    public void seen(UUID user) {
        LocalDate today = LocalDate.now(clock.withZone(GameService.CLUJ));
        if (today.equals(written.get(user))) {
            return;
        }
        try {
            // Through users, so a token that outlived its account writes nothing.
            jdbc.update("""
                    INSERT INTO user_activity_days (day, user_id)
                    SELECT :day, id FROM users WHERE id = :user
                    ON CONFLICT DO NOTHING
                    """, Map.of("day", today, "user", user));
            written.put(user, today);
        } catch (RuntimeException ex) {
            log.warn("Could not record activity", ex);
        }
    }

    /** Forgets the days before {@code today}, so the memory holds one entry per user active today at most. */
    void forgetBefore(LocalDate today) {
        written.values().removeIf(day -> day.isBefore(today));
    }
}
