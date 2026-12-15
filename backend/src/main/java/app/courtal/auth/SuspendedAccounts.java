package app.courtal.auth;

import app.courtal.common.error.ApiException;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Whether the team suspended an account (decision D29, Q2). A suspended account cannot sign in or refresh a session,
 * and its access tokens stop working ({@link TokenService}). The team suspends and reinstates in the safety package.
 */
@Component
public class SuspendedAccounts {

    private final NamedParameterJdbcTemplate jdbc;

    SuspendedAccounts(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean isSuspended(UUID userId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM suspensions WHERE user_id = :id)", Map.of("id", userId), Boolean.class));
    }

    /** 403 {@code account-suspended} if the account is suspended. */
    public void check(UUID userId) {
        if (isSuspended(userId)) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "account-suspended",
                    "Account suspended",
                    "This account is suspended, so you cannot sign in.");
        }
    }
}
