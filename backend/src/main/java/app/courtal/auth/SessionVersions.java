package app.courtal.auth;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** The number of an account's current sessions: ending them all raises it, which refuses the older access tokens. */
@Component
public class SessionVersions {

    private final JdbcTemplate jdbc;

    SessionVersions(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** 0 for an account that never ended its sessions, or one that is not saved yet. */
    public int of(UUID userId) {
        return jdbc.queryForList("SELECT session_version FROM users WHERE id = ?", Integer.class, userId).stream()
                .findFirst()
                .orElse(0);
    }

    void endAll(UUID userId) {
        jdbc.update("UPDATE users SET session_version = session_version + 1 WHERE id = ?", userId);
    }
}
