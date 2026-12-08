package app.courtal.game;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface GameRepository extends JpaRepository<Game, UUID> {

    @EntityGraph(attributePaths = "memberships")
    @Query("SELECT g FROM Game g WHERE g.id = :id")
    Optional<Game> findWithMembershipsById(UUID id);

    @EntityGraph(attributePaths = "memberships")
    Optional<Game> findByInviteCode(String inviteCode);

    boolean existsByInviteCode(String inviteCode);
}
