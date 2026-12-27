package app.courtal.level;

import app.courtal.api.LevelsApi;
import app.courtal.api.model.LevelAdjustmentDto;
import app.courtal.api.model.LevelSurveyAnswersDto;
import app.courtal.api.model.LevelSurveyDto;
import app.courtal.api.model.PlayerLevelDto;
import app.courtal.auth.CurrentUser;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import app.courtal.user.UserRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/level-surveys} and {@code /api/v1/me/levels}: the level survey and my levels (COURTAL-127). */
@RestController
class LevelController implements LevelsApi {

    private final LevelSurveys surveys;
    private final Levels levels;
    private final UserRepository users;

    LevelController(LevelSurveys surveys, Levels levels, UserRepository users) {
        this.surveys = surveys;
        this.levels = levels;
        this.users = users;
    }

    @Override
    public ResponseEntity<LevelSurveyDto> getLevelSurvey(String sportId) {
        levels.checkSport(sportId);
        return ResponseEntity.ok(surveys.survey(sportId, language(CurrentUser.id())));
    }

    @Override
    public ResponseEntity<List<PlayerLevelDto>> listMyLevels() {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(levels.list(me, language(me)));
    }

    @Override
    public ResponseEntity<PlayerLevelDto> submitLevelSurvey(String sportId, LevelSurveyAnswersDto body) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(levels.submit(me, sportId, body, language(me)));
    }

    @Override
    public ResponseEntity<PlayerLevelDto> adjustMyLevel(String sportId, LevelAdjustmentDto body) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(levels.adjust(me, sportId, body.getAdjustment(), language(me)));
    }

    /** The screen's language, or else the account's. */
    private Language language(UUID userId) {
        return RequestLanguage.or(
                () -> users.findById(userId).map(u -> u.getLanguage()).orElse(Language.en));
    }
}
