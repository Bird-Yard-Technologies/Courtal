package app.courtal.management;

import app.courtal.activity.ActivityNumbers;
import app.courtal.api.ManagementTeamApi;
import app.courtal.api.model.AnonymiseCustomerRequestDto;
import app.courtal.api.model.CustomersAnonymisedDto;
import app.courtal.api.model.TeamActivityDto;
import app.courtal.api.model.TeamVenueDto;
import app.courtal.api.model.TeamVenueInputDto;
import app.courtal.api.model.TeamVenuesPageDto;
import app.courtal.api.model.VenueAdminDto;
import app.courtal.api.model.VenueAdminInputDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.safety.Team;
import app.courtal.user.Language;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code /api/v1/management/venues} and the customer data calls: for the Courtal team only ({@code TEAM_EMAILS}), as
 * suspending an account is (COURTAL-234). Adding a venue adds its first admin, who gets an invitation by email. The
 * team never sees customers or bookings here.
 */
@RestController
class TeamController implements ManagementTeamApi {

    private static final String ONLY_TEAM = "Only the Courtal team can manage the venues that use the calendar.";

    private final Team team;
    private final CalendarStore store;
    private final VenueAdmins admins;
    private final CourtMembers members;
    private final JdbcTemplate jdbc;
    private final ActivityNumbers activity;

    TeamController(
            Team team,
            CalendarStore store,
            VenueAdmins admins,
            CourtMembers members,
            JdbcTemplate jdbc,
            ActivityNumbers activity) {
        this.members = members;
        this.activity = activity;
        this.team = team;
        this.store = store;
        this.admins = admins;
        this.jdbc = jdbc;
    }

    /** How many signed-in people use Courtal, now and each day (COURTAL-257). */
    @Override
    public ResponseEntity<TeamActivityDto> getActivity() {
        team.require(CurrentUser.id(), "Only the Courtal team can see how many people use Courtal.");
        return ResponseEntity.ok(activity.now());
    }

    @Override
    public ResponseEntity<TeamVenuesPageDto> listManagedVenues(String cursor, Integer limit) {
        team.require(CurrentUser.id(), ONLY_TEAM);
        int max = limit == null ? 20 : limit;
        int offset = 0;
        if (cursor != null) {
            try {
                offset = Integer.parseInt(cursor);
            } catch (NumberFormatException e) {
                throw ProblemHandler.fieldProblem("cursor", "This cursor is not valid.");
            }
        }
        List<UUID> ids = jdbc.queryForList(
                "SELECT id FROM managed_venues ORDER BY name, id LIMIT ? OFFSET ?", UUID.class, max + 1, offset);
        List<TeamVenueDto> items = ids.stream().limit(max).map(this::teamVenue).toList();
        return ResponseEntity.ok(new TeamVenuesPageDto(items, ids.size() > max ? String.valueOf(offset + max) : null));
    }

    @Override
    @Transactional
    public ResponseEntity<TeamVenueDto> createManagedVenue(TeamVenueInputDto in) {
        team.require(CurrentUser.id(), ONLY_TEAM);
        if (in.getCourtalVenueId() != null && !venueExists(in.getCourtalVenueId())) {
            throw ProblemHandler.fieldProblem("courtalVenueId", "This venue is not in Courtal's list.");
        }
        UUID id;
        try {
            id = store.createVenue(in.getSlug(), in.getName().strip(), in.getCourtalVenueId());
        } catch (DuplicateKeyException e) {
            throw new ApiException(
                    HttpStatus.CONFLICT, "slug-taken", "Link name taken", "Another venue already uses this link name.");
        }
        VenueAdminInputDto admin = in.getAdmin();
        admins.add(id, in.getName().strip(), admin.getFirstName(), admin.getEmail(), language(admin));
        return ResponseEntity.status(HttpStatus.CREATED).body(teamVenue(id));
    }

    @Override
    public ResponseEntity<VenueAdminDto> addVenueAdmin(UUID venueId, VenueAdminInputDto in) {
        team.require(CurrentUser.id(), ONLY_TEAM);
        CalendarStore.Venue venue = venue(venueId);
        VenueAdmins.Admin a = admins.add(venue.id(), venue.name(), in.getFirstName(), in.getEmail(), language(in));
        return ResponseEntity.status(HttpStatus.CREATED).body(admin(a));
    }

    @Override
    public ResponseEntity<Void> removeVenueAdmin(UUID venueId, UUID adminId) {
        team.require(CurrentUser.id(), ONLY_TEAM);
        admins.remove(venue(venueId).id(), adminId);
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<VenueAdminDto> inviteVenueAdminAgain(UUID venueId, UUID adminId) {
        team.require(CurrentUser.id(), ONLY_TEAM);
        CalendarStore.Venue venue = venue(venueId);
        return ResponseEntity.ok(admin(admins.inviteAgain(venue.id(), venue.name(), adminId)));
    }

    @Override
    @Transactional
    public ResponseEntity<CustomersAnonymisedDto> anonymiseVenueCustomers(UUID venueId) {
        team.require(CurrentUser.id(), ONLY_TEAM);
        int count = jdbc.update("""
                UPDATE court_bookings SET customer_name = NULL, customer_phone = NULL, user_id = NULL, note = NULL,
                       updated_at = now()
                WHERE venue_id = ? AND kind = 'booking' AND (customer_name IS NOT NULL OR customer_phone IS NOT NULL
                                                       OR user_id IS NOT NULL)
                """, venue(venueId).id());
        members.forgetAll(venueId);
        return ResponseEntity.ok(new CustomersAnonymisedDto(count));
    }

    @Override
    @Transactional
    public ResponseEntity<CustomersAnonymisedDto> anonymiseCustomer(AnonymiseCustomerRequestDto in) {
        team.require(CurrentUser.id(), ONLY_TEAM);
        String phone = Phones.normalize(in.getCustomerPhone())
                .orElseThrow(() -> ProblemHandler.fieldProblem("customerPhone", "This is not a phone number."));
        int count = jdbc.update("""
                UPDATE court_bookings SET customer_name = NULL, customer_phone = NULL, user_id = NULL, note = NULL,
                       updated_at = now()
                WHERE kind = 'booking' AND customer_phone = ?
                """, phone);
        members.forget(phone);
        return ResponseEntity.ok(new CustomersAnonymisedDto(count));
    }

    private CalendarStore.Venue venue(UUID id) {
        return store.venue(id)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND, "venue-not-found", "Venue not found", "This venue does not exist."));
    }

    private boolean venueExists(String id) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM venues WHERE id = ?", Integer.class, id);
        return n != null && n > 0;
    }

    private TeamVenueDto teamVenue(UUID id) {
        CalendarStore.Venue v = venue(id);
        java.sql.Timestamp created =
                jdbc.queryForObject("SELECT created_at FROM managed_venues WHERE id = ?", java.sql.Timestamp.class, id);
        return new TeamVenueDto(
                v.id(),
                v.slug(),
                v.name(),
                v.courtalVenueId(),
                admins.admins(id).stream().map(TeamController::admin).toList(),
                created.toInstant().atOffset(ZoneOffset.UTC));
    }

    static VenueAdminDto admin(VenueAdmins.Admin a) {
        return new VenueAdminDto(
                a.id(),
                a.firstName(),
                a.email(),
                a.active() ? VenueAdminDto.StatusEnum.ACTIVE : VenueAdminDto.StatusEnum.INVITED,
                a.invitationExpiresAt() == null ? null : a.invitationExpiresAt().atOffset(ZoneOffset.UTC));
    }

    private static Language language(VenueAdminInputDto in) {
        return in.getLanguage() == null
                ? Language.ro
                : Language.valueOf(in.getLanguage().getValue());
    }
}
