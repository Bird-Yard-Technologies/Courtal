package app.courtal.game;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Published after a game or its roster changes, for notifications (E9) and the group chat (E5) to listen to. Each
 * event names who caused it ({@code by}), so nobody is told about their own action.
 */
public final class GameEvents {

    private GameEvents() {}

    /** A new game, with its organiser and any friends added by name already in it. */
    public record GameCreated(UUID gameId, UUID organiserId) {}

    /** The series created its next game; these players kept their spots and are asked to confirm (D8). */
    public record NextGameCreated(UUID gameId, UUID seriesId, List<UUID> toConfirm) {}

    /** {@code added}: the people put into the game by the same edit, who hear that instead. */
    public record GameEdited(UUID gameId, UUID changedBy, Map<String, Map<String, Object>> changes, List<UUID> added) {}

    /** The organiser put someone they played with into a new or edited game (COURTAL-366). */
    public record PlayerAdded(UUID gameId, UUID userId, UUID by) {}

    public record GameCancelled(UUID gameId, UUID cancelledBy) {}

    /** The game's end time passed and it was not cancelled; marked by {@link GameFinisher}. */
    public record GameFinished(UUID gameId) {}

    /** A person earned a badge (COURTAL-89), for the Home feed and a notification. */
    /** {@code gameId} is the finished game that earned it; {@code null} when the badges were checked outside a game. */
    public record BadgeEarned(UUID userId, String badgeId, UUID gameId, java.time.Instant earnedAt) {}

    /**
     * The organiser sent payment requests, or a reminder (decision D9): one event per player asked to pay, with the
     * amount asked.
     */
    public record PaymentRequested(UUID gameId, UUID userId, int amountRon, boolean reminder) {}

    /** Payment requests or a reminder went out for a game; the chat says so. */
    public record PaymentRequestsSent(UUID gameId, boolean reminder) {}

    /** Someone asked for a spot and waits for the organiser: from the public list, or a link that needs approval. */
    public record JoinRequested(UUID gameId, UUID membershipId, UUID userId, MembershipSource source) {}

    /** Someone took a spot straight away with an invite link set to join instantly (decision D2). */
    public record PlayerJoined(UUID gameId, UUID membershipId, UUID userId, MembershipSource source) {}

    public record RequestAccepted(UUID gameId, UUID membershipId, UUID userId, UUID by) {}

    public record RequestDeclined(UUID gameId, UUID membershipId, UUID userId, UUID by) {}

    /** The player withdrew their request before the organiser answered. */
    public record RequestCancelled(UUID gameId, UUID membershipId, UUID userId) {}

    /** An accepted player left; their spot is open again. */
    public record PlayerLeft(UUID gameId, UUID membershipId, UUID userId) {}

    /** The organiser removed a player. {@code userId} is {@code null} for a friend added by name. */
    public record PlayerRemoved(UUID gameId, UUID membershipId, UUID userId, UUID by) {}

    /** Sign-up opened for a game of a group (COURTAL-156): {@code members} are told, the ones who have not answered. */
    public record SignUpOpened(UUID gameId, List<UUID> members) {}

    /** Where one member stands once the list is decided: in, or a reserve at {@code reservePlace}. */
    public record SignUpResult(UUID userId, boolean in, Integer reservePlace) {}

    /** The list of a group's game was decided at its {@code closesAt}: everyone who signed up hears where they stand. */
    public record SignUpDecided(UUID gameId, List<SignUpResult> results) {}

    /** organiser_picks: the list was decided with {@code free} spots left for the organiser to give (COURTAL-157). */
    public record OrganiserToPick(UUID gameId, UUID organiserId, int free, int waiting) {}

    /** A group's game closed with fewer players holding a spot than the group's minimum (COURTAL-190). */
    public record NotEnoughPlayers(UUID gameId, UUID organiserId, int players, int minimum) {}

    /** 3 hours before sign-up closes: the members who have not answered yet (COURTAL-190). */
    public record SignUpReminder(UUID gameId, List<UUID> members) {}

    /** The organiser moved a player from their spot to the reserves: they leave the game's chat. */
    public record MovedToReserves(UUID gameId, UUID membershipId, UUID userId) {}

    /** A free spot was offered to these people, in a wave of a replacement (COURTAL-158). */
    public record PlayersSaved(UUID gameId) {}

    public record SpotOffered(UUID gameId, UUID replacementId, String positionId, List<UUID> userIds) {}

    /**
     * Someone took an offered spot ({@code takerId}), or it was filled another way ({@code takerId} null): {@code others}
     * were offered it too, and the organiser hears who took it.
     */
    public record SpotFilled(UUID gameId, UUID replacementId, UUID takerId, List<UUID> others, UUID organiserId) {}

    /** Every wave of a replacement passed and nobody took the spot: the organiser is told. */
    public record SpotNotFilled(UUID gameId, UUID replacementId, UUID organiserId) {}

    /** The game's group was deleted, and with it the wait of its reserves (COURTAL-402). */
    public record LeftOutWithGroup(UUID gameId, String group, List<UUID> userIds) {}

    /** A member got a spot through sign-up: they join the game's chat. */
    public record SpotGiven(UUID gameId, UUID membershipId, UUID userId) {}
}
