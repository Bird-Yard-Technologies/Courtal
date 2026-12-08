package app.courtal.user;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface UserRepository extends JpaRepository<User, UUID> {

    /** Pass the email as typed; it is compared lower case, as stored. */
    default Optional<User> findByEmail(String email) {
        return findByNormalizedEmail(User.normalizeEmail(email));
    }

    @Query("SELECT u FROM User u WHERE u.email = :email")
    Optional<User> findByNormalizedEmail(String email);

    @EntityGraph(attributePaths = {"identities", "sports"})
    @Query("SELECT u FROM User u WHERE u.id = :id")
    Optional<User> findWithDetailsById(UUID id);

    @Query("SELECT i.user FROM UserIdentity i WHERE i.provider = :provider AND i.subject = :subject")
    Optional<User> findByIdentity(SignInProvider provider, String subject);
}
