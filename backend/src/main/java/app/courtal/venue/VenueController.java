package app.courtal.venue;

import app.courtal.api.VenuesApi;
import app.courtal.api.model.MapLoadAllowanceDto;
import app.courtal.api.model.VenueDetailDto;
import app.courtal.api.model.VenuePinsDto;
import app.courtal.api.model.VenueSortDto;
import app.courtal.api.model.VenuesListDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ApiException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/venues}: the venues of a city, searching them, one venue, and the map's pins and load count. */
@RestController
class VenueController implements VenuesApi {

    private final Venues venues;
    private final MapLoads mapLoads;

    VenueController(Venues venues, MapLoads mapLoads) {
        this.venues = venues;
        this.mapLoads = mapLoads;
    }

    @Override
    public ResponseEntity<VenuesListDto> listVenues(
            String cityId, String sportId, String q, VenueSortDto sort, String cursor, Integer limit) {
        // Paging comes with the venues across the country (COURTAL-138).
        return ResponseEntity.ok(venues.list(CurrentUser.id(), cityId, sportId, q, sort == VenueSortDto.DISTANCE));
    }

    @Override
    public ResponseEntity<VenuePinsDto> listVenuePins(
            Double south, Double west, Double north, Double east, String sportId) {
        throw ApiException.notImplemented("The venue map's pins (COURTAL-138)");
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
