package app.courtal.game;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface GameRepository extends JpaRepository<Game, UUID> {

    @EntityGraph(attributePaths = "memberships")
    @Query("SELECT g FROM Game g WHERE g.id = :id")
    Optional<Game> findWithMembershipsById(UUID id);

    @EntityGraph(attributePaths = "memberships")
    Optional<Game> findByInviteCode(String inviteCode);

    boolean existsByInviteCode(String inviteCode);

    /** Locks the game's row, so two people taking the last spot at the same moment cannot both succeed. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT g FROM Game g WHERE g.inviteCode = :inviteCode")
    Optional<Game> lockByInviteCode(String inviteCode);

    /** Locks the game's row for a roster change: asking, answering, leaving and removing never overbook. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT g FROM Game g WHERE g.id = :id")
    Optional<Game> lockById(UUID id);

    /** The games of an organiser where a player's request waits for an answer. */
    @Query("SELECT m.game.id FROM Membership m WHERE m.userId = :player AND m.game.organiserId = :organiser"
            + " AND m.status = app.courtal.game.MembershipStatus.requested ORDER BY m.game.id")
    List<UUID> requestedGames(UUID player, UUID organiser);
}
