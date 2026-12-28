package app.courtal.game;

import app.courtal.api.model.MemberActionDto;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.group.GroupSignUp;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import app.courtal.safety.Blocks;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Who holds a spot. Strangers ask from the public list and the organiser decides; players cancel their request or
 * leave; the organiser accepts, declines or removes. Every change locks the game's row first, so two people can never
 * take the last spot together, and publishes an event for notifications and the chat.
 *
 * <p>Statuses: {@code requested} becomes {@code accepted} or {@code declined} (organiser) or {@code left} (the player
 * cancelled); {@code accepted} becomes {@code left} (the player left) or {@code removed} (organiser).
 */
@Service
public class RosterService {

    private final GameRepository games;
    private final ReferenceData reference;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final Blocks blocks;
    private final Attendances attendances;
    private final SignUps signUps;
    private final GroupSignUp groups;
    private final Replacements replacements;

    RosterService(
            GameRepository games,
            ReferenceData reference,
            ApplicationEventPublisher events,
            Clock clock,
            Blocks blocks,
            Attendances attendances,
            SignUps signUps,
            GroupSignUp groups,
            Replacements replacements) {
        this.games = games;
        this.reference = reference;
        this.events = events;
        this.clock = clock;
        this.blocks = blocks;
        this.attendances = attendances;
        this.signUps = signUps;
        this.groups = groups;
        this.replacements = replacements;
    }

    /**
     * The game as the viewer may see it: its players and requesters, its organiser, or anyone if it is open, except a
     * player the organiser blocked who is not in it yet (decision D29, Q2).
     */
    @Transactional(readOnly = true)
    public Game visible(UUID viewer, UUID gameId) {
        Game game = games.findWithMembershipsById(gameId).orElseThrow(RosterService::gameNotFound);
        if (!canSee(game, viewer) || blockedOut(game, viewer)) {
            throw gameNotFound();
        }
        return game;
    }

    /**
     * Whether the organiser blocked this person and they are not in the game yet: then the game does not exist for
     * them. A spot or a request they already have stays as it was.
     */
    boolean blockedOut(Game game, UUID viewer) {
        return active(game, viewer).isEmpty() && blocks.has(game.getOrganiserId(), viewer);
    }

    /**
     * From the public list: always a request, only for a public position with a free spot, once per game. A player the
     * organiser blocked gets 404, as if the game did not exist.
     */
    @Transactional
    public Membership ask(UUID userId, UUID gameId, String positionId) {
        Game game = games.lockById(gameId).orElseThrow(RosterService::gameNotFound);
        if (!canSee(game, userId) || blockedOut(game, userId)) {
            throw gameNotFound();
        }
        if (userId.equals(game.getOrganiserId()) || active(game, userId).isPresent()) {
            throw conflict("already-joined", "Already in", "You are already in this game, or waiting to be.");
        }
        if (groups.isMember(game.getGroupId(), userId)) {
            throw alreadyMember();
        }
        if (!game.isOpenToEveryone()) {
            throw gameNotFound();
        }
        checkOn(game);
        if (game.getCourt() == Court.find_later) {
            throw conflict("time-not-set", "Time not set yet", "Ask the organiser for the invite link.");
        }
        if (game.turnedDown(userId)) {
            throw conflict("request-declined", "Already answered", "The organiser already answered your request.");
        }

        String position = positionId == null || positionId.isBlank() ? null : positionId.trim();
        List<FormatPosition> rows = reference.formatPositions(game.getSportId(), game.getFormatId());
        if (game.isPositionsEnabled()) {
            if (position == null) {
                throw ProblemHandler.fieldProblem("positionId", "Pick a position.");
            }
            if (!game.getPublicPositionIds().contains(position)) {
                throw ProblemHandler.fieldProblem("positionId", "Pick a position open to everyone.");
            }
        } else if (position != null) {
            throw ProblemHandler.fieldProblem("positionId", "This game has no positions.");
        }
        checkRoom(game, rows, position);

        Membership m = fromTheLine(game, userId, MembershipSource.public_list, MembershipStatus.requested);
        m.setUserId(userId);
        m.setPositionId(position);
        games.saveAndFlush(game);
        events.publishEvent(new GameEvents.JoinRequested(game.getId(), m.getId(), userId, m.getSource()));
        return m;
    }

    /**
     * Whoever blocks an organiser no longer wants to play with them: a request still waiting is taken back, so it
     * cannot be accepted any more (COURTAL-384). A spot they already have stays, theirs to leave.
     */
    @EventListener
    @Transactional
    public void on(Blocks.PlayerBlocked e) {
        for (UUID gameId : games.requestedGames(e.blocker(), e.blocked())) {
            Game game = games.lockById(gameId).orElseThrow();
            active(game, e.blocker())
                    .filter(m -> m.getStatus() == MembershipStatus.requested)
                    .ifPresent(m -> {
                        m.setStatus(MembershipStatus.left);
                        games.saveAndFlush(game);
                        events.publishEvent(new GameEvents.RequestCancelled(game.getId(), m.getId(), e.blocker()));
                    });
        }
    }

    /**
     * A pending request is cancelled; an accepted player leaves and the spot opens again. A player who leaves a game of
     * a group after the group's {@code lateAfter} gets {@code late_cancel} as attendance (COURTAL-155).
     */
    @Transactional
    public void leave(UUID userId, UUID gameId) {
        Game game = games.lockById(gameId).orElseThrow(RosterService::gameNotFound);
        if (!canSee(game, userId)) {
            throw gameNotFound();
        }
        if (userId.equals(game.getOrganiserId())) {
            throw conflict("organiser-cannot-leave", "Organiser cannot leave", "Cancel the game instead.");
        }
        if (game.getGroupId() != null) {
            // In a group's game this works as "Not this week" (COURTAL-156).
            checkOn(game);
            signUps.leave(game, userId);
            return;
        }
        Membership m = SignUps.current(game, userId)
                .orElseThrow(
                        () -> conflict("nothing-to-cancel", "Not in this game", "You have no spot or request here."));
        checkOn(game);
        leave(game, m);
    }

    /**
     * For an account that is being deleted (COURTAL-415): like {@link #leave(UUID, UUID)}, but nothing is refused, as a
     * game they can no longer see must not keep the account.
     */
    @Transactional
    void leaveForGood(UUID userId, UUID gameId) {
        Game game = games.lockById(gameId).orElse(null);
        if (game == null) {
            return;
        }
        if (game.getGroupId() != null) {
            signUps.leaveForGood(game, userId);
        } else {
            SignUps.current(game, userId).ifPresent(m -> leave(game, m));
        }
    }

    private void leave(Game game, Membership m) {
        UUID userId = m.getUserId();
        if (m.getStatus() == MembershipStatus.reserve) {
            // They only waited for a spot (COURTAL-424): nobody has to hear.
            m.setStatus(MembershipStatus.left);
            m.setReserveRank(null);
            games.saveAndFlush(game);
            return;
        }
        boolean wasRequest = m.getStatus() == MembershipStatus.requested;
        m.setStatus(MembershipStatus.left);
        games.saveAndFlush(game);
        if (!wasRequest) {
            attendances.recordLeave(game, m);
        }
        events.publishEvent(
                wasRequest
                        ? new GameEvents.RequestCancelled(game.getId(), m.getId(), userId)
                        : new GameEvents.PlayerLeft(game.getId(), m.getId(), userId));
    }

    /** D8: a player carried over to the next game of a series confirms for this week. Twice changes nothing. */
    @Transactional
    public Game confirm(UUID userId, UUID gameId) {
        Game game = games.lockById(gameId).orElseThrow(RosterService::gameNotFound);
        if (!canSee(game, userId)) {
            throw gameNotFound();
        }
        Membership m = active(game, userId)
                .filter(x -> x.getStatus() == MembershipStatus.accepted)
                .orElseThrow(() -> conflict("nothing-to-cancel", "Not in this game", "You have no spot here."));
        checkOn(game);
        if (!m.isConfirmed()) {
            m.setConfirmed(true);
            games.saveAndFlush(game);
        }
        return game;
    }

    /** Organiser only: accept or decline a request, or remove a player. Accepting fails if the spot is gone. */
    @Transactional
    public Game act(UUID organiserId, UUID gameId, UUID membershipId, MemberActionDto action) {
        Game game = games.lockById(gameId)
                .filter(g -> organiserId.equals(g.getOrganiserId()))
                .orElseThrow(RosterService::gameNotFound);
        Membership m = game.getMemberships().stream()
                .filter(x -> x.getId().equals(membershipId))
                .findFirst()
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "member-not-found",
                        "Player not found",
                        "This person is not in the game or has no request waiting."));
        checkOn(game);

        switch (action) {
            case ACCEPT -> {
                requireRequest(m);
                checkRoom(game, reference.formatPositions(game.getSportId(), game.getFormatId()), m.getPositionId());
                m.setStatus(MembershipStatus.accepted);
                games.saveAndFlush(game);
                events.publishEvent(
                        new GameEvents.RequestAccepted(game.getId(), m.getId(), m.getUserId(), organiserId));
            }
            case DECLINE -> {
                requireRequest(m);
                m.setStatus(MembershipStatus.declined);
                games.saveAndFlush(game);
                events.publishEvent(
                        new GameEvents.RequestDeclined(game.getId(), m.getId(), m.getUserId(), organiserId));
            }
            case REMOVE -> {
                if (m.getRole() == MembershipRole.organiser) {
                    throw conflict("organiser-cannot-leave", "Organiser cannot leave", "Cancel the game instead.");
                }
                if (m.getStatus() != MembershipStatus.accepted) {
                    throw conflict("not-a-player", "Not a player", "Only players in the game can be removed.");
                }
                m.setStatus(MembershipStatus.removed);
                games.saveAndFlush(game);
                events.publishEvent(new GameEvents.PlayerRemoved(game.getId(), m.getId(), m.getUserId(), organiserId));
            }
        }
        game.getMemberships().size();
        return game;
    }

    // ---------------------------------------------------------------- rules

    /**
     * The organiser, anyone in the game or waiting to be, anyone if it is open, and in a game of a group its members
     * and everyone who answered its sign-up or has a free spot offered.
     */
    boolean canSee(Game game, UUID viewer) {
        return viewer.equals(game.getOrganiserId())
                || game.isOpenToEveryone()
                || game.getMemberships().stream()
                        .anyMatch(m -> viewer.equals(m.getUserId())
                                && (m.isActive()
                                        || m.getStatus().isSignUp()
                                        || (game.getGroupId() != null && m.getStatus() == MembershipStatus.left)))
                || groups.isMember(game.getGroupId(), viewer)
                || (game.getGroupId() != null && replacements.offeredTo(game.getId(), viewer));
    }

    /** A new membership, or the one of somebody who was waiting for a spot and now takes one (COURTAL-424). */
    static Membership fromTheLine(Game game, UUID userId, MembershipSource source, MembershipStatus status) {
        Optional<Membership> waiting =
                SignUps.current(game, userId).filter(m -> m.getStatus() == MembershipStatus.reserve);
        waiting.ifPresent(m -> {
            m.setStatus(status);
            m.setReserveRank(null);
        });
        return waiting.orElseGet(() -> game.addMembership(MembershipRole.player, source, status));
    }

    private static Optional<Membership> active(Game game, UUID userId) {
        return game.getMemberships().stream()
                .filter(m -> m.isActive() && userId.equals(m.getUserId()))
                .findFirst();
    }

    /** Cancelled and past games keep their roster as it was. */
    void checkOn(Game game) {
        if (game.getStatus() == GameStatus.cancelled) {
            throw conflict("game-cancelled", "Game cancelled", "This game was cancelled.");
        }
        Instant now = clock.instant();
        boolean past = game.getCourt() == Court.have
                ? !game.getStartsAt().isAfter(now)
                : game.getCandidateDays().stream()
                        .allMatch(d -> d.isBefore(LocalDate.now(clock.withZone(GameService.CLUJ))));
        if (game.getStatus() == GameStatus.finished || past) {
            throw conflict("game-past", "Game over", "This game has already happened.");
        }
    }

    private static void checkRoom(Game game, List<FormatPosition> rows, String position) {
        if (GameSheet.isFull(game, rows, position)) {
            throw full(position);
        }
    }

    static ApiException full(String position) {
        return position == null
                ? conflict("game-full", "Game full", "Every spot is taken.")
                : conflict("position-full", "Position full", "This position is full. Pick another one.");
    }

    /** A member of the game's group signs up instead of joining from the link or the open list. */
    static ApiException alreadyMember() {
        return conflict("already-member", "Already a member", "You are in this game's group. Sign up for it instead.");
    }

    private static void requireRequest(Membership m) {
        if (m.getStatus() != MembershipStatus.requested) {
            throw conflict("not-a-request", "Already answered", "This request was already answered or withdrawn.");
        }
    }

    static ApiException gameNotFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND, "game-not-found", "Game not found", "This game does not exist or is not yours.");
    }

    static ApiException conflict(String type, String title, String detail) {
        return new ApiException(HttpStatus.CONFLICT, type, title, detail);
    }
}
