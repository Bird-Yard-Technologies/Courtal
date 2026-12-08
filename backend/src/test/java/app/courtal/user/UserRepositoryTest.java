package app.courtal.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.IntegrationTest;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

class UserRepositoryTest extends IntegrationTest {

    @Autowired
    UserRepository users;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    TransactionTemplate tx;

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM users");
    }

    private User andrei() {
        User user = new User(" Andrei.Pop@Example.com ", "andrei.pop", Language.ro);
        user.addIdentity(SignInProvider.email, user.getEmail()).setPasswordHash("hash");
        return user;
    }

    @Test
    void savesAndReadsAUserWithTwoSportProfiles() {
        UUID id = tx.execute(status -> {
            User user = andrei();
            SportProfile football = user.addSport("football");
            football.setLevelId("int");
            football.setPreferredPositionId("def");
            user.addSport("padel"); // no level yet (decision D3)
            return users.save(user).getId();
        });

        User read = tx.execute(status -> {
            User u = users.findWithDetailsById(id).orElseThrow();
            u.getSports().size(); // load inside the transaction
            return u;
        });
        assertThat(read.getEmail()).isEqualTo("andrei.pop@example.com");
        assertThat(read.getFirstName()).isEqualTo("andrei.pop");
        assertThat(read.getLanguage()).isEqualTo(Language.ro);
        assertThat(read.getCityId()).isEqualTo("cluj");
        assertThat(read.getMainSportId()).isNull();
        assertThat(read.getCreatedAt()).isNotNull();
        assertThat(read.getIdentities()).singleElement().satisfies(i -> {
            assertThat(i.getProvider()).isEqualTo(SignInProvider.email);
            assertThat(i.getSubject()).isEqualTo("andrei.pop@example.com");
        });
        assertThat(read.getSports())
                .extracting(SportProfile::getSportId, SportProfile::getLevelId, SportProfile::getPreferredPositionId)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("football", "int", "def"),
                        org.assertj.core.groups.Tuple.tuple("padel", null, null));
    }

    @Test
    void findsByEmailIgnoringCaseAndByIdentity() {
        tx.executeWithoutResult(status -> users.save(andrei()));

        assertThat(users.findByEmail("ANDREI.POP@example.COM")).isPresent();
        assertThat(users.findByIdentity(SignInProvider.email, "andrei.pop@example.com"))
                .hasValueSatisfying(u -> assertThat(u.getFirstName()).isEqualTo("andrei.pop"));
        assertThat(users.findByIdentity(SignInProvider.google, "andrei.pop@example.com"))
                .isEmpty();
    }

    @Test
    void anEmailCanBelongToOneAccountWhateverItsCase() {
        tx.executeWithoutResult(status -> users.save(andrei()));

        assertThatThrownBy(() -> tx.executeWithoutResult(
                        status -> users.saveAndFlush(new User("ANDREI.POP@EXAMPLE.COM", "Andrei", Language.en))))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void aSportAppearsOncePerUserAndUsesTheReferenceData() {
        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
                    User user = andrei();
                    user.addSport("football");
                    user.addSport("football");
                    users.saveAndFlush(user);
                }))
                .isInstanceOf(DataIntegrityViolationException.class);

        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
                    User user = andrei();
                    user.addSport("football").setLevelId("expert");
                    users.saveAndFlush(user);
                }))
                .isInstanceOf(DataIntegrityViolationException.class);

        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
                    User user = andrei();
                    user.addSport("chess");
                    users.saveAndFlush(user);
                }))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void aGoogleOrAppleAccountBelongsToOneUser() {
        tx.executeWithoutResult(status -> {
            User user = andrei();
            user.addIdentity(SignInProvider.google, "google-sub-123").setProviderEmail("andrei.pop@example.com");
            users.save(user);
        });

        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
                    User other = new User("ioana@example.com", "Ioana", Language.en);
                    other.addIdentity(SignInProvider.google, "google-sub-123");
                    users.saveAndFlush(other);
                }))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void onlyEmailIdentitiesHaveAPassword() {
        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
                    User user = new User("ioana@example.com", "Ioana", Language.en);
                    user.addIdentity(SignInProvider.apple, "apple-sub").setPasswordHash("hash");
                    users.saveAndFlush(user);
                }))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void deletingAUserDeletesTheirSignInMethodsAndSports() {
        UUID id = tx.execute(status -> {
            User user = andrei();
            user.addSport("tennis").setLevelId("beg");
            return users.save(user).getId();
        });

        tx.executeWithoutResult(status -> users.deleteById(id));

        assertThat(users.findById(id)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_identities WHERE user_id = ?", Integer.class, id))
                .isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sport_profiles WHERE user_id = ?", Integer.class, id))
                .isZero();
    }

    @Test
    void notificationSettingsAreJson() {
        UUID id = tx.execute(status -> {
            User user = andrei();
            user.setNotificationSettings("{\"join_request\":{\"push\":true,\"email\":true}}");
            return users.save(user).getId();
        });

        assertThat(jdbc.queryForObject(
                        "SELECT notification_settings -> 'join_request' ->> 'push' FROM users WHERE id = ?",
                        String.class,
                        id))
                .isEqualTo("true");
    }
}
