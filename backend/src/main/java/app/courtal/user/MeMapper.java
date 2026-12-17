package app.courtal.user;

import app.courtal.api.model.LanguageDto;
import app.courtal.api.model.LevelIdDto;
import app.courtal.api.model.MeDto;
import app.courtal.api.model.MySportDto;
import app.courtal.api.model.PlaceDto;
import app.courtal.api.model.PointDto;
import app.courtal.api.model.SignInMethodDto;
import java.math.BigDecimal;
import java.net.URI;
import java.time.ZoneOffset;
import java.util.Map;

/** The signed-in user as the API shows them to themselves. */
public final class MeMapper {

    public static final String ALL_SPORTS = "all";

    private MeMapper() {}

    /**
     * With my levels from the survey by sport id (COURTAL-127) and my place (decision D5), {@code null} until I set
     * one. The location my place came from is only ever shown here, to me.
     */
    public static MeDto toDto(User user, Map<String, BigDecimal> levels, PlaceDto place) {
        MeDto dto = new MeDto(
                user.getId(),
                user.getEmail(),
                user.getEmailConfirmedAt() == null
                        ? null
                        : user.getEmailConfirmedAt().atOffset(ZoneOffset.UTC),
                user.getFirstName(),
                user.getLastName(),
                user.getCityId(),
                place,
                user.getLocationLat() == null || user.getLocationLng() == null
                        ? null
                        : new PointDto(user.getLocationLat(), user.getLocationLng()),
                user.getMainSportId() == null ? ALL_SPORTS : user.getMainSportId(),
                LanguageDto.fromValue(user.getLanguage().name()),
                false, // languageSetByHand: stored from COURTAL-200
                user.getAvatarUrl() == null || user.getAvatarUrl().isBlank() ? null : URI.create(user.getAvatarUrl()),
                user.getSports().stream()
                        .map(s -> toDto(s, levels.get(s.getSportId())))
                        .toList(),
                user.getIdentities().stream()
                        .map(i -> SignInMethodDto.fromValue(i.getProvider().name()))
                        .sorted()
                        .toList(),
                user.getCreatedAt().atOffset(ZoneOffset.UTC));
        return dto;
    }

    private static MySportDto toDto(SportProfile sport, BigDecimal level) {
        return new MySportDto(
                        sport.getSportId(),
                        sport.getLevelId() == null ? null : LevelIdDto.fromValue(sport.getLevelId()),
                        sport.getPreferredPositionId())
                .level(level);
    }
}
