package app.courtal.game;

import app.courtal.api.model.AvailableTimeDto;
import app.courtal.api.model.JoinInviteRequestDto;
import app.courtal.api.model.TimeWindowIdDto;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.group.GroupSignUp;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import app.courtal.safety.Blocks;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The invite link: what anyone may see, and joining with an account (decision D2). */
@Service
public class InviteService {

    private final GameRepository games;
    private final ReferenceData reference;
    private final JdbcTemplate jdbc;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final Blocks blocks;
    private final GroupSignUp groups;

    InviteService(
            GameRepository games,
            ReferenceData reference,
            JdbcTemplate jdbc,
            ApplicationEventPublisher events,
            Clock clock,
            Blocks blocks,
            GroupSignUp groups) {
        this.games = games;
        this.reference = reference;
        this.jdbc = jdbc;
        this.events = events;
        this.clock = clock;
        this.blocks = blocks;
        this.groups = groups;
    }

    /**
     * Whether the organiser blocked this signed-in person and they are not in the game yet: then the invite does not
     * exist for them (decision D29, Q2). A spot or a request they already have stays as it was.
     */
    public boolean blockedOut(Game game, UUID viewer) {
        return viewer != null && statusOf(game, viewer).isEmpty() && blocks.has(game.getOrganiserId(), viewer);
    }

    @Transactional(readOnly = true)
    public Game read(String code) {
        Game game = games.findByInviteCode(normalize(code)).orElseThrow(InviteService::notFound);
        game.getMemberships().size();
        return game;
    }

    /** How many times the game was edited or cancelled: the calendar file's version. */
    @Transactional(readOnly = true)
    public int changeCount(UUID gameId) {
        return jdbc.queryForObject("SELECT count(*) FROM game_changes WHERE game_id = ?", Integer.class, gameId);
    }

    /** The result of joining: in, or asked. */
    public record Joined(Game game, Membership membership) {}

    @Transactional
    public Joined join(String code, UUID userId, JoinInviteRequestDto request) {
        Game game = games.lockByInviteCode(normalize(code)).orElseThrow(InviteService::notFound);
        if (blockedOut(game, userId)) {
            throw notFound();
        }
        if (game.getStatus() == GameStatus.cancelled) {
            throw conflict("game-cancelled", "Game cancelled", "This game was cancelled.");
        }
        if (game.getStatus() == GameStatus.finished || isPast(game)) {
            throw conflict("game-past", "Game over", "This game has already happened.");
        }
        boolean alreadyIn = game.getMemberships().stream().anyMatch(m -> m.isActive() && userId.equals(m.getUserId()));
        if (alreadyIn) {
            throw conflict("already-joined", "Already in", "You are already in this game, or waiting to be.");
        }
        if (groups.isMember(game.getGroupId(), userId)) {
            throw RosterService.alreadyMember();
        }

        // The spot.
        String position =
                request.getPositionId() == null || request.getPositionId().isBlank() ? null : request.getPositionId();
        List<FormatPosition> rows = reference.formatPositions(game.getSportId(), game.getFormatId());
        int capacity;
        if (game.isPositionsEnabled()) {
            if (position == null) {
                throw ProblemHandler.fieldProblem("positionId", "Pick a position.");
            }
            capacity = rows.stream()
                    .filter(r -> r.positionId().equals(position))
                    .mapToInt(FormatPosition::spots)
                    .findFirst()
                    .orElseThrow(() -> ProblemHandler.fieldProblem("positionId", "Pick a position this game has."));
        } else {
            if (position != null) {
                throw ProblemHandler.fieldProblem("positionId", "This game has no positions.");
            }
            capacity = rows.stream().mapToInt(FormatPosition::spots).sum();
        }
        long taken = game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted && Objects.equals(m.getPositionId(), position))
                .count();
        if (taken >= capacity) {
            throw position == null
                    ? conflict("game-full", "Game full", "Every spot is taken.")
                    : conflict("position-full", "Position full", "This position is full. Pick another one.");
        }

        // "Find one later": when the person can play, within the organiser's days and windows.
        Set<Membership.Availability> availability = new HashSet<>();
        if (game.getCourt() == Court.find_later && !request.getAvailableTimes().isEmpty()) {
            // Exactly the pairs they chose: "Wednesday morning" and "Sunday evening" are not Sunday morning
            // (COURTAL-394).
            for (AvailableTimeDto time : request.getAvailableTimes()) {
                String window = time.getTimeWindowId().getValue();
                if (!game.getCandidateDays().contains(time.getDay())
                        || !game.getTimeWindowIds().contains(window)) {
                    throw ProblemHandler.fieldProblem("availableTimes", "Pick at least one of the game's times.");
                }
                availability.add(new Membership.Availability(time.getDay(), window));
            }
        } else if (game.getCourt() == Court.find_later) {
            List<LocalDate> days = request.getAvailableDays();
            List<String> windows = request.getAvailableTimeWindowIds().stream()
                    .map(TimeWindowIdDto::getValue)
                    .toList();
            if (days.isEmpty() || !game.getCandidateDays().containsAll(days)) {
                throw ProblemHandler.fieldProblem("availableDays", "Pick at least one of the game's days.");
            }
            if (windows.isEmpty() || !game.getTimeWindowIds().containsAll(windows)) {
                throw ProblemHandler.fieldProblem(
                        "availableTimeWindowIds", "Pick at least one of the game's times of day.");
            }
            for (LocalDate d : days) {
                for (String w : windows) {
                    availability.add(new Membership.Availability(d, w));
                }
            }
        }

        // Someone the organiser said no to does not walk back in through the link: the organiser is asked.
        MembershipStatus status = linkJoin(game) == LinkJoin.instant && !game.turnedDown(userId)
                ? MembershipStatus.accepted
                : MembershipStatus.requested;
        Membership m = game.addMembership(MembershipRole.player, MembershipSource.invite_link, status);
        m.setUserId(userId);
        m.setPositionId(position);
        m.getAvailability().addAll(availability);
        games.saveAndFlush(game);
        events.publishEvent(
                status == MembershipStatus.accepted
                        ? new GameEvents.PlayerJoined(game.getId(), m.getId(), userId, m.getSource())
                        : new GameEvents.JoinRequested(game.getId(), m.getId(), userId, m.getSource()));
        return new Joined(game, m);
    }

    /**
     * How the link lets people in now. Until the list of a group's game is decided its spots belong to the members
     * who sign up, so anyone else asks the organiser, whatever the game's own setting (COURTAL-383).
     */
    static LinkJoin linkJoin(Game game) {
        boolean listOpen =
                game.getGroupId() != null && game.getSignUpOpensAt() != null && game.getSignUpDecidedAt() == null;
        return listOpen ? LinkJoin.approval : game.getLinkJoin();
    }

    /** Whether the viewer is in the game's group: they sign up in the game itself, not through its link. */
    boolean isGroupMember(Game game, UUID viewer) {
        return viewer != null && game.getGroupId() != null && groups.isMember(game.getGroupId(), viewer);
    }

    /** What the signed-in viewer is in this game, if anything. */
    public static Optional<String> statusOf(Game game, UUID viewer) {
        if (viewer == null) {
            return Optional.empty();
        }
        if (viewer.equals(game.getOrganiserId())) {
            return Optional.of("organiser");
        }
        return game.getMemberships().stream()
                .filter(m -> m.isActive() && viewer.equals(m.getUserId()))
                .map(m -> m.getStatus() == MembershipStatus.accepted && !m.isConfirmed()
                        ? "to_confirm"
                        : m.getStatus().name())
                .findFirst();
    }

    /**
     * My status on the game sheet: {@link #statusOf} and, in a game of a group, my sign-up. Leaving a group's game
     * after signing up reads as {@code declined_week} (COURTAL-156).
     */
    public static Optional<String> sheetStatusOf(Game game, UUID viewer) {
        Optional<String> status = statusOf(game, viewer);
        if (status.isPresent() || viewer == null || game.getGroupId() == null) {
            return status;
        }
        Optional<String> signUp = game.getMemberships().stream()
                .filter(m -> viewer.equals(m.getUserId()) && m.getStatus().isSignUp())
                .map(m -> m.getStatus().name())
                .findFirst();
        if (signUp.isPresent()) {
            return signUp;
        }
        boolean left = game.getMemberships().stream()
                .anyMatch(m -> viewer.equals(m.getUserId()) && m.getStatus() == MembershipStatus.left);
        return left ? Optional.of(MembershipStatus.declined_week.name()) : Optional.empty();
    }

    private boolean isPast(Game game) {
        Instant now = clock.instant();
        if (game.getCourt() == Court.have) {
            return game.getStartsAt() != null && !game.getStartsAt().isAfter(now);
        }
        LocalDate today = LocalDate.now(clock.withZone(GameService.CLUJ));
        return game.getCandidateDays().stream().allMatch(d -> d.isBefore(today));
    }

    static String normalize(String code) {
        return code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
    }

    static ApiException notFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND,
                "invite-not-found",
                "Invite not found",
                "This link does not lead to a game. Check it with the person who sent it.");
    }

    private static ApiException conflict(String type, String title, String detail) {
        return new ApiException(HttpStatus.CONFLICT, type, title, detail);
    }
}
