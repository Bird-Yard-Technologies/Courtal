package app.courtal.management;

import app.courtal.api.ManagementApi;
import app.courtal.api.model.ManagedVenueDto;
import app.courtal.auth.CurrentUser;
import java.time.Clock;
import java.time.LocalDate;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/management/venue}: the signed-in admin's venue, which the calendar loads once (COURTAL-234). */
@RestController
class ManagementController implements ManagementApi {

    private final VenueAdmins admins;
    private final CalendarStore store;
    private final ManagementViews views;
    private final Clock clock;

    ManagementController(VenueAdmins admins, CalendarStore store, ManagementViews views, Clock clock) {
        this.admins = admins;
        this.store = store;
        this.views = views;
        this.clock = clock;
    }

    @Override
    public ResponseEntity<ManagedVenueDto> getMyManagedVenue() {
        CalendarStore.Venue venue =
                store.venue(admins.venueOf(CurrentUser.id())).orElseThrow();
        return ResponseEntity.ok(views.venue(venue, LocalDate.now(clock.withZone(Availability.ZONE))));
    }
}
