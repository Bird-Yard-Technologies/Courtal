package app.courtal.venue;

import app.courtal.api.VenuesApi;
import app.courtal.api.model.MapLoadAllowanceDto;
import app.courtal.api.model.VenueDetailDto;
import app.courtal.api.model.VenuesListDto;
import app.courtal.auth.CurrentUser;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/venues}: the venues of a city, searching them and one venue. */
@RestController
class VenueController implements VenuesApi {

    private final Venues venues;
    private final MapLoads mapLoads;

    VenueController(Venues venues, MapLoads mapLoads) {
        this.venues = venues;
        this.mapLoads = mapLoads;
    }

    @Override
    public ResponseEntity<VenuesListDto> listVenues(String cityId, String sportId, String q) {
        return ResponseEntity.ok(venues.list(CurrentUser.id(), cityId, sportId, q));
    }

    @Override
    public ResponseEntity<VenueDetailDto> getVenue(String venueId) {
        return ResponseEntity.ok(venues.get(CurrentUser.id(), venueId));
    }

    @Override
    public ResponseEntity<MapLoadAllowanceDto> countMapLoad() {
        return ResponseEntity.ok(mapLoads.count(CurrentUser.id()));
    }
}
