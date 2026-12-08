package app.courtal.user;

import app.courtal.api.model.LanguageDto;
import app.courtal.api.model.LevelIdDto;
import app.courtal.api.model.MeDto;
import app.courtal.api.model.MySportDto;
import app.courtal.api.model.SignInMethodDto;
import java.net.URI;
import java.time.ZoneOffset;

/** The signed-in user as the API shows them to themselves. */
public final class MeMapper {

    public static final String ALL_SPORTS = "all";

    private MeMapper() {}

    public static MeDto toDto(User user) {
        MeDto dto = new MeDto(
                user.getId(),
                user.getEmail(),
                user.getFirstName(),
                user.getLastName(),
                user.getCityId(),
                user.getMainSportId() == null ? ALL_SPORTS : user.getMainSportId(),
                LanguageDto.fromValue(user.getLanguage().name()),
                user.getAvatarUrl() == null || user.getAvatarUrl().isBlank() ? null : URI.create(user.getAvatarUrl()),
                user.getSports().stream().map(MeMapper::toDto).toList(),
                user.getIdentities().stream()
                        .map(i -> SignInMethodDto.fromValue(i.getProvider().name()))
                        .sorted()
                        .toList(),
                user.getCreatedAt().atOffset(ZoneOffset.UTC));
        return dto;
    }

    private static MySportDto toDto(SportProfile sport) {
        return new MySportDto(
                sport.getSportId(),
                sport.getLevelId() == null ? null : LevelIdDto.fromValue(sport.getLevelId()),
                sport.getPreferredPositionId());
    }
}
