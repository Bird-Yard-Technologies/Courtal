package app.courtal.safety;

import app.courtal.common.error.ApiException;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/** The Courtal team, from the {@code TEAM_EMAILS} setting, as for bug reports: who gets reports and may suspend. */
@Component
public class Team {

    private final NamedParameterJdbcTemplate jdbc;
    private final Set<String> emails;

    Team(NamedParameterJdbcTemplate jdbc, @Value("${courtal.team.emails:}") String teamEmails) {
        this.jdbc = jdbc;
        this.emails = Arrays.stream(teamEmails.split(","))
                .map(e -> e.strip().toLowerCase(Locale.ROOT))
                .filter(e -> !e.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
    }

    public Set<String> emails() {
        return emails;
    }

    /** Whether this account's email is one of the team's. */
    public boolean has(UUID userId) {
        List<String> email =
                jdbc.queryForList("SELECT email FROM users WHERE id = :id", Map.of("id", userId), String.class);
        return !email.isEmpty() && emails.contains(email.getFirst());
    }

    /** 403 unless the signed-in user's email is one of the team's. */
    public void require(UUID me, String detail) {
        if (!has(me)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "forbidden", "Forbidden", detail);
        }
    }
}
