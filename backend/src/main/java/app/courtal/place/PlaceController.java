package app.courtal.place;

import app.courtal.api.PlacesApi;
import app.courtal.api.model.MeDto;
import app.courtal.api.model.PlaceDto;
import app.courtal.api.model.PlacesListDto;
import app.courtal.api.model.PointDto;
import app.courtal.api.model.SetMyPlaceRequestDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ProblemHandler;
import app.courtal.user.MeViews;
import app.courtal.user.ProfileService;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code /api/v1/places} and {@code /api/v1/me/place} (decision D5): the place search, the place a location is in, one
 * place, and setting my place. Locations come in the body and are never logged.
 */
@RestController
class PlaceController implements PlacesApi {

    private static final int DEFAULT_LIMIT = 10;

    private final Places places;
    private final ProfileService profiles;
    private final MeViews views;

    PlaceController(Places places, ProfileService profiles, MeViews views) {
        this.places = places;
        this.profiles = profiles;
        this.views = views;
    }

    @Override
    public ResponseEntity<PlacesListDto> searchPlaces(String q, Integer limit) {
        if (Places.fold(q).length() < 2) {
            throw ProblemHandler.fieldProblem("q", "Enter at least 2 letters.");
        }
        UUID me = CurrentUser.id();
        int max = limit == null ? DEFAULT_LIMIT : limit;
        return ResponseEntity.ok(new PlacesListDto(places.search(q, max, places.languageOf(me))));
    }

    @Override
    public ResponseEntity<PlaceDto> locatePlace(PointDto point) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(places.at(point.getLat(), point.getLng()).toDto(places.languageOf(me)));
    }

    @Override
    public ResponseEntity<PlaceDto> getPlace(String placeId) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(places.get(placeId).toDto(places.languageOf(me)));
    }

    @Override
    public ResponseEntity<MeDto> setMyPlace(SetMyPlaceRequestDto body) {
        UUID me = CurrentUser.id();
        PointDto location = body.getLocation();
        String placeId = body.getPlaceId();
        if (location == null && placeId == null) {
            throw ProblemHandler.fieldProblem("placeId", "Share your location or choose a place.");
        }
        if (location != null && placeId != null) {
            throw ProblemHandler.fieldProblem("placeId", "Send your location or a place, not both.");
        }
        if (location != null) {
            Places.Entry place = places.at(location.getLat(), location.getLng());
            return ResponseEntity.ok(views.of(profiles.setPlace(me, place, location.getLat(), location.getLng())));
        }
        return ResponseEntity.ok(views.of(profiles.setPlace(me, places.get(placeId), null, null)));
    }
}
