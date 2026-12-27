package app.courtal.group;

import app.courtal.api.GroupsApi;
import app.courtal.api.model.CostSplitDto;
import app.courtal.api.model.GameDetailDto;
import app.courtal.api.model.GameSignUpRequestDto;
import app.courtal.api.model.GroupDto;
import app.courtal.api.model.GroupInputDto;
import app.courtal.api.model.GroupInvitationRequestDto;
import app.courtal.api.model.GroupJoinResultDto;
import app.courtal.api.model.GroupMembersDto;
import app.courtal.api.model.GroupSummaryDto;
import app.courtal.api.model.GroupUnpaidDto;
import app.courtal.api.model.GroupUpdateDto;
import app.courtal.api.model.MoveSignUpRequestDto;
import app.courtal.api.model.PublicGroupInviteDto;
import app.courtal.api.model.SetAttendanceRequestDto;
import app.courtal.api.model.SetSubgroupsRequestDto;
import app.courtal.api.model.SignUpListDto;
import app.courtal.api.model.SpotOfferDto;
import app.courtal.api.model.StartReplacementRequestDto;
import app.courtal.auth.AuthProperties;
import app.courtal.auth.CurrentUser;
import app.courtal.auth.OptionalUser;
import app.courtal.auth.RateLimiter;
import app.courtal.common.error.ProblemHandler;
import app.courtal.game.CostSplits;
import app.courtal.game.Game;
import app.courtal.game.GameSheet;
import app.courtal.game.Replacements;
import app.courtal.game.SignUps;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import app.courtal.user.User;
import app.courtal.user.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/**
 * Groups and fair sign-up (D12, COURTAL-153). The groups themselves, their members, link and invitations are built
 * (COURTAL-154), and so are attendance and what members have not paid (COURTAL-155), sign-up and the organiser's list
 * (COURTAL-156), the rule for who plays with the organiser's moves (COURTAL-157), and replacements in waves with spot
 * offers (COURTAL-158).
 */
@RestController
class GroupController implements GroupsApi {

    private final Groups groups;
    private final GroupUnpaid unpaid;
    private final CostSplits splits;
    private final OptionalUser optionalUser;
    private final RateLimiter limiter;
    private final AuthProperties props;
    private final HttpServletRequest request;
    private final SignUps signUps;
    private final GameSheet sheet;
    private final UserRepository users;
    private final Replacements replacements;

    GroupController(
            Groups groups,
            GroupUnpaid unpaid,
            CostSplits splits,
            OptionalUser optionalUser,
            RateLimiter limiter,
            AuthProperties props,
            HttpServletRequest request,
            SignUps signUps,
            GameSheet sheet,
            UserRepository users,
            Replacements replacements) {
        this.groups = groups;
        this.unpaid = unpaid;
        this.splits = splits;
        this.optionalUser = optionalUser;
        this.limiter = limiter;
        this.props = props;
        this.request = request;
        this.signUps = signUps;
        this.sheet = sheet;
        this.users = users;
        this.replacements = replacements;
    }

    @Override
    public ResponseEntity<GroupDto> createGroup(GroupInputDto body) {
        GroupDto group = groups.create(CurrentUser.id(), body);
        return ResponseEntity.created(URI.create("/api/v1/groups/" + group.getId()))
                .body(group);
    }

    @Override
    public ResponseEntity<List<GroupSummaryDto>> listMyGroups() {
        return ResponseEntity.ok(groups.mine(CurrentUser.id()));
    }

    @Override
    public ResponseEntity<GroupDto> getGroup(UUID groupId) {
        return ResponseEntity.ok(groups.get(CurrentUser.id(), groupId));
    }

    @Override
    public ResponseEntity<GroupDto> updateGroup(UUID groupId, GroupUpdateDto body) {
        return ResponseEntity.ok(groups.update(CurrentUser.id(), groupId, body));
    }

    @Override
    public ResponseEntity<Void> deleteGroup(UUID groupId) {
        groups.delete(CurrentUser.id(), groupId);
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<GroupMembersDto> listGroupMembers(UUID groupId) {
        return ResponseEntity.ok(groups.members(CurrentUser.id(), groupId));
    }

    @Override
    public ResponseEntity<Void> removeGroupMember(UUID groupId, UUID memberId) {
        groups.remove(CurrentUser.id(), groupId, memberId);
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<GroupMembersDto> acceptGroupJoinRequest(UUID groupId, UUID memberId) {
        return ResponseEntity.ok(groups.accept(CurrentUser.id(), groupId, memberId));
    }

    @Override
    public ResponseEntity<GroupMembersDto> declineGroupJoinRequest(UUID groupId, UUID memberId) {
        return ResponseEntity.ok(groups.decline(CurrentUser.id(), groupId, memberId));
    }

    @Override
    public ResponseEntity<GroupMembersDto> setGroupSubgroups(UUID groupId, SetSubgroupsRequestDto body) {
        return ResponseEntity.ok(groups.setSubgroups(CurrentUser.id(), groupId, body));
    }

    @Override
    public ResponseEntity<Void> leaveGroup(UUID groupId) {
        groups.leave(CurrentUser.id(), groupId);
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<Void> inviteToGroup(UUID groupId, GroupInvitationRequestDto body) {
        groups.invite(CurrentUser.id(), groupId, body.getUserId());
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<GroupDto> acceptGroupInvitation(UUID groupId) {
        return ResponseEntity.ok(groups.acceptInvitation(CurrentUser.id(), groupId));
    }

    @Override
    public ResponseEntity<Void> declineGroupInvitation(UUID groupId) {
        groups.declineInvitation(CurrentUser.id(), groupId);
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<PublicGroupInviteDto> getGroupInvite(String code) {
        limiter.hit("group-invite:ip:" + request.getRemoteAddr(), props.inviteLimit(), props.limitWindow());
        return ResponseEntity.ok(
                groups.invitePage(code, optionalUser.id(request).orElse(null)));
    }

    @Override
    public ResponseEntity<GroupJoinResultDto> joinGroupFromInvite(String code) {
        UUID me = CurrentUser.id();
        limiter.hit("group-join:ip:" + request.getRemoteAddr(), props.inviteLimit(), props.limitWindow());
        limiter.hit(
                "group-join:code:" + code.trim().toUpperCase(Locale.ROOT), props.inviteLimit(), props.limitWindow());
        return ResponseEntity.ok(groups.join(code, me));
    }

    @Override
    public ResponseEntity<GroupUnpaidDto> getGroupUnpaid(UUID groupId) {
        return ResponseEntity.ok(unpaid.of(CurrentUser.id(), groupId));
    }

    @Override
    public ResponseEntity<GameDetailDto> signUpForGame(UUID gameId, GameSignUpRequestDto body) {
        UUID me = CurrentUser.id();
        Game game = signUps.signUp(me, gameId, body == null ? null : body.getPositionId());
        return ResponseEntity.ok(sheet.of(game, me, language(me)));
    }

    @Override
    public ResponseEntity<GameDetailDto> declineThisWeek(UUID gameId) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(sheet.of(signUps.declineThisWeek(me, gameId), me, language(me)));
    }

    @Override
    public ResponseEntity<GameDetailDto> playAnyway(UUID gameId) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(sheet.of(signUps.playAnyway(me, gameId), me, language(me)));
    }

    @Override
    public ResponseEntity<SignUpListDto> getSignUpList(UUID gameId) {
        return ResponseEntity.ok(signUps.list(CurrentUser.id(), gameId));
    }

    @Override
    public ResponseEntity<SignUpListDto> moveSignUp(UUID gameId, UUID membershipId, MoveSignUpRequestDto body) {
        if (body == null || body.getTo() == null) {
            throw ProblemHandler.fieldProblem("to", "Choose playing or the reserves.");
        }
        return ResponseEntity.ok(signUps.move(
                CurrentUser.id(), gameId, membershipId, body.getTo().getValue(), body.getPositionId()));
    }

    @Override
    public ResponseEntity<SignUpListDto> startReplacement(UUID gameId, StartReplacementRequestDto body) {
        UUID me = CurrentUser.id();
        replacements.start(me, gameId, body == null ? null : body.getPositionId());
        return ResponseEntity.ok(signUps.list(me, gameId));
    }

    @Override
    public ResponseEntity<List<SpotOfferDto>> listMySpotOffers() {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(replacements.mine(me, null, language(me)));
    }

    @Override
    public ResponseEntity<GameDetailDto> takeSpotOffer(UUID gameId, UUID offerId) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(sheet.of(replacements.take(me, gameId, offerId), me, language(me)));
    }

    @Override
    public ResponseEntity<CostSplitDto> setAttendance(UUID gameId, UUID membershipId, SetAttendanceRequestDto body) {
        if (body == null || body.getAttendance() == null) {
            throw ProblemHandler.fieldProblem("attendance", "Choose whether the player came.");
        }
        return ResponseEntity.ok(splits.setAttendance(CurrentUser.id(), gameId, membershipId, body.getAttendance()));
    }

    /** The screen's language, or else the account's. */
    private Language language(UUID userId) {
        return RequestLanguage.or(
                () -> users.findById(userId).map(User::getLanguage).orElse(Language.en));
    }
}
