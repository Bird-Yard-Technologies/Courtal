package app.courtal.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.JwtValidationException;

/** COURTAL-170: an access token stops working as soon as its account is suspended, and works again once reinstated. */
class SuspendedTokenTest {

    final Set<UUID> suspended = new HashSet<>();
    int version = 0;

    final TokenService tokens = new TokenService(
            new AuthProperties(
                    "dGVzdC1vbmx5LWNvdXJ0YWwtand0LWtleS1hdC1sZWFzdC0zMi1ieXRlcw==",
                    Duration.ofMinutes(15),
                    Duration.ofDays(30),
                    false,
                    "",
                    10,
                    10,
                    Duration.ofMinutes(15),
                    10,
                    List.of(),
                    "https://example.com/jwks"),
            Clock.systemUTC(),
            new SuspendedAccounts(null) {
                @Override
                public boolean isSuspended(UUID userId) {
                    return suspended.contains(userId);
                }
            },
            new SessionVersions(null) {
                @Override
                public int of(UUID userId) {
                    return version;
                }
            });

    @Test
    void aSuspendedAccountsTokenIsRefused() {
        UUID id = UUID.randomUUID();
        String token = tokens.issue(id).value();
        assertThat(tokens.decoder().decode(token).getSubject()).isEqualTo(id.toString());

        suspended.add(id);
        assertThatThrownBy(() -> tokens.decoder().decode(token)).isInstanceOf(JwtValidationException.class);

        suspended.remove(id);
        assertThat(tokens.decoder().decode(token).getSubject()).isEqualTo(id.toString());
    }

    /** COURTAL-313: a new password ends the sessions from before it at once. */
    @Test
    void aTokenFromBeforeAllSessionsEndedIsRefused() {
        UUID id = UUID.randomUUID();
        String before = tokens.issue(id).value();

        version++;
        assertThatThrownBy(() -> tokens.decoder().decode(before)).isInstanceOf(JwtValidationException.class);
        assertThat(tokens.decoder().decode(tokens.issue(id).value()).getSubject())
                .isEqualTo(id.toString());
    }

    @Test
    void anotherAccountIsNotAffected() {
        suspended.add(UUID.randomUUID());
        UUID id = UUID.randomUUID();
        assertThat(tokens.decoder().decode(tokens.issue(id).value()).getSubject())
                .isEqualTo(id.toString());
    }
}
