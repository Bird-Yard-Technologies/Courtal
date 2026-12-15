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
import app.courtal.common.error.ApiException;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/**
 * Groups and fair sign-up (D12, COURTAL-153). The contract is written first; every endpoint answers 501 until
 * COURTAL-154 to 158 build it. Until then the website works against the Prism mock.
 */
@RestController
class GroupController implements GroupsApi {

    private static final String WHAT = "Groups";

    @Override
    public ResponseEntity<GroupDto> createGroup(GroupInputDto body) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<List<GroupSummaryDto>> listMyGroups() {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GroupDto> getGroup(UUID groupId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GroupDto> updateGroup(UUID groupId, GroupUpdateDto body) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<Void> deleteGroup(UUID groupId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GroupMembersDto> listGroupMembers(UUID groupId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<Void> removeGroupMember(UUID groupId, UUID memberId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GroupMembersDto> acceptGroupJoinRequest(UUID groupId, UUID memberId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GroupMembersDto> declineGroupJoinRequest(UUID groupId, UUID memberId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GroupMembersDto> setGroupSubgroups(UUID groupId, SetSubgroupsRequestDto body) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<Void> leaveGroup(UUID groupId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<Void> inviteToGroup(UUID groupId, GroupInvitationRequestDto body) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GroupDto> acceptGroupInvitation(UUID groupId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<Void> declineGroupInvitation(UUID groupId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<PublicGroupInviteDto> getGroupInvite(String code) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GroupJoinResultDto> joinGroupFromInvite(String code) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GroupUnpaidDto> getGroupUnpaid(UUID groupId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GameDetailDto> signUpForGame(UUID gameId, GameSignUpRequestDto body) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GameDetailDto> declineThisWeek(UUID gameId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<SignUpListDto> getSignUpList(UUID gameId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<SignUpListDto> moveSignUp(UUID gameId, UUID membershipId, MoveSignUpRequestDto body) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<SignUpListDto> startReplacement(UUID gameId, StartReplacementRequestDto body) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<List<SpotOfferDto>> listMySpotOffers() {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<GameDetailDto> takeSpotOffer(UUID gameId, UUID offerId) {
        throw ApiException.notImplemented(WHAT);
    }

    @Override
    public ResponseEntity<CostSplitDto> setAttendance(UUID gameId, UUID membershipId, SetAttendanceRequestDto body) {
        throw ApiException.notImplemented(WHAT);
    }
}
