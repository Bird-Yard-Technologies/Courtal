package app.courtal.game;

import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.reference.ReferenceData;
import app.courtal.safety.Blocks;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The waiting list of a full game outside a group (D29 Q18, COURTAL-424): the same reserves as in groups, whom
 * {@link Replacements} offers a spot that opens. In a group's game members sign up instead ({@link SignUps}).
 */
@Service
public class WaitingList {

    private final GameRepository games;
    private final RosterService roster;
    private final ReferenceData reference;
    private final NamedParameterJdbcTemplate jdbc;

    WaitingList(GameRepository games, RosterService roster, ReferenceData reference, NamedParameterJdbcTemplate jdbc) {
        this.games = games;
        this.roster = roster;
        this.reference = reference;
        this.jdbc = jdbc;
    }

    /** Where I stand in the line for this position, from 1. */
    public record Place(UUID gameId, String positionId, int place) {}

    @Transactional
    public Place fromInvite(UUID me, String code, String positionId) {
        Game game = games.lockByInviteCode(InviteService.normalize(code)).orElseThrow(InviteService::notFound);
        if (roster.blockedOut(game, me)) {
            throw InviteService.notFound();
        }
        return wait(me, game, positionId, MembershipSource.invite_link);
    }

    @Transactional
    public Place fromOpenGame(UUID me, UUID gameId, String positionId) {
        Game game = games.lockById(gameId).orElseThrow(RosterService::gameNotFound);
        if (!game.isOpenToEveryone() || roster.blockedOut(game, me)) {
            throw RosterService.gameNotFound();
        }
        if (game.isPositionsEnabled()
                && positionId != null
                && !game.getPublicPositionIds().contains(positionId.trim())) {
            throw ProblemHandler.fieldProblem("positionId", "Pick a position open to everyone.");
        }
        return wait(me, game, positionId, MembershipSource.public_list);
    }

    private Place wait(UUID me, Game game, String positionId, MembershipSource source) {
        if (game.getGroupId() != null) {
            throw RosterService.conflict(
                    "not-for-groups", "A group's game", "In a group's game its members sign up instead.");
        }
        roster.checkOn(game);
        if (game.getCourt() == Court.find_later) {
            throw RosterService.conflict("time-not-set", "Time not set yet", "This game has no time yet.");
        }
        Optional<Membership> mine = SignUps.current(game, me);
        if (me.equals(game.getOrganiserId())
                || mine.filter(Membership::isActive).isPresent()) {
            throw RosterService.conflict(
                    "already-joined", "Already in", "You are already in this game, or waiting to be.");
        }
        if (game.turnedDown(me)) {
            throw RosterService.conflict(
                    "request-declined", "Already answered", "The organiser already answered your request.");
        }
        String position = positionId == null || positionId.isBlank() ? null : positionId.trim();
        var rows = reference.formatPositions(game.getSportId(), game.getFormatId());
        if (game.isPositionsEnabled()) {
            if (position == null || rows.stream().noneMatch(r -> r.positionId().equals(position))) {
                throw ProblemHandler.fieldProblem("positionId", "Pick a position this game has.");
            }
        } else if (position != null) {
            throw ProblemHandler.fieldProblem("positionId", "This game has no positions.");
        }
        if (!GameSheet.isFull(game, rows, position)) {
            throw spotFree();
        }
        Membership m = mine.orElse(null);
        if (m == null || !Objects.equals(m.getPositionId(), position)) {
            int rank = SignUps.nextRank(game);
            if (m == null) {
                m = game.addMembership(MembershipRole.player, source, MembershipStatus.reserve);
                m.setUserId(me);
            }
            m.setPositionId(position);
            m.setReserveRank(rank);
            games.saveAndFlush(game);
        }
        return new Place(game.getId(), position, SignUps.myReservePlace(game, me));
    }

    /** Neither waits for a game of the other any more, whoever blocked whom. */
    @EventListener
    @Transactional
    public void on(Blocks.PlayerBlocked e) {
        jdbc.update("""
                UPDATE memberships m SET status = 'left', reserve_rank = NULL, updated_at = now() FROM games g
                WHERE g.id = m.game_id AND m.status = 'reserve' AND g.group_id IS NULL AND g.status = 'scheduled'
                  AND ((g.organiser_id = :blocker AND m.user_id = :blocked)
                    OR (g.organiser_id = :blocked AND m.user_id = :blocker))
                """, Map.of("blocker", e.blocker(), "blocked", e.blocked()));
    }

    private static ApiException spotFree() {
        return RosterService.conflict("spot-free", "A spot is free", "There is a free spot. Take it instead.");
    }
}
