package app.courtal.place;

import app.courtal.api.PlacesApi;
import app.courtal.api.model.MeDto;
import app.courtal.api.model.PlaceDto;
import app.courtal.api.model.PlacesListDto;
import app.courtal.api.model.PointDto;
import app.courtal.api.model.SetMyPlaceRequestDto;
import app.courtal.common.error.ApiException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code /api/v1/places} and {@code /api/v1/me/place} (decision D5). The contract comes first (COURTAL-135); until
 * the places are loaded (COURTAL-134) and these are built (COURTAL-136), they answer 501 and the website uses the
 * mock server.
 */
@RestController
class PlaceController implements PlacesApi {

    @Override
    public ResponseEntity<PlacesListDto> searchPlaces(String q, Integer limit) {
        throw ApiException.notImplemented("The place search");
    }

    @Override
    public ResponseEntity<PlaceDto> locatePlace(PointDto pointDto) {
        throw ApiException.notImplemented("Finding the place of a location");
    }

    @Override
    public ResponseEntity<PlaceDto> getPlace(String placeId) {
        throw ApiException.notImplemented("Places");
    }

    @Override
    public ResponseEntity<MeDto> setMyPlace(SetMyPlaceRequestDto setMyPlaceRequestDto) {
        throw ApiException.notImplemented("Setting your place");
    }
}
