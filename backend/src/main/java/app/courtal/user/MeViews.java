package app.courtal.user;

import app.courtal.api.model.MeDto;
import app.courtal.api.model.PlaceDto;
import app.courtal.level.Levels;
import app.courtal.place.Places;
import org.springframework.stereotype.Service;

/** The signed-in user as {@code Me}, with their levels and their place, for every endpoint that answers with it. */
@Service
public class MeViews {

    private final Levels levels;
    private final Places places;

    MeViews(Levels levels, Places places) {
        this.levels = levels;
        this.places = places;
    }

    public MeDto of(User user) {
        PlaceDto place = places.find(user.getPlaceId(), user.getLanguage()).orElse(null);
        return MeMapper.toDto(user, levels.of(user.getId()), place);
    }
}
