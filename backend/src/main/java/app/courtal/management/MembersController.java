package app.courtal.management;

import app.courtal.api.ManagementMembersApi;
import app.courtal.api.model.CourtMemberDto;
import app.courtal.api.model.CourtMemberInputDto;
import app.courtal.api.model.CourtMembersDto;
import app.courtal.auth.CurrentUser;
import app.courtal.management.CourtMembers.Member;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/management/members}: the venue's members, for its admins only (COURTAL-298). */
@RestController
class MembersController implements ManagementMembersApi {

    private final VenueAdmins admins;
    private final CourtMembers members;

    MembersController(VenueAdmins admins, CourtMembers members) {
        this.admins = admins;
        this.members = members;
    }

    @Override
    public ResponseEntity<CourtMembersDto> getCourtMembers() {
        UUID venue = admins.venueOf(CurrentUser.id());
        return ResponseEntity.ok(new CourtMembersDto(
                members.all(venue).stream().map(MembersController::member).toList()));
    }

    @Override
    public ResponseEntity<CourtMemberDto> addCourtMember(CourtMemberInputDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(member(members.add(venue, in.getName(), in.getPhone(), in.getFirstDay(), in.getLastDay())));
    }

    @Override
    public ResponseEntity<CourtMemberDto> updateCourtMember(UUID memberId, CourtMemberInputDto in) {
        UUID venue = admins.venueOf(CurrentUser.id());
        return ResponseEntity.ok(member(members.change(
                venue, memberId, in.getVersion(), in.getName(), in.getPhone(), in.getFirstDay(), in.getLastDay())));
    }

    @Override
    public ResponseEntity<Void> deleteCourtMember(UUID memberId) {
        members.delete(admins.venueOf(CurrentUser.id()), memberId);
        return ResponseEntity.noContent().build();
    }

    private static CourtMemberDto member(Member m) {
        return new CourtMemberDto(m.id(), m.name(), m.phone(), m.firstDay(), m.lastDay()).version(m.version());
    }
}
