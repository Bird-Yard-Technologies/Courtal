package app.courtal.level;

import app.courtal.api.model.LevelSurveyAnswersDto;
import app.courtal.api.model.LevelSurveyChoiceDto;
import app.courtal.api.model.PlayerLevelDto;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.reference.ReferenceData;
import app.courtal.user.Language;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Players' levels per sport from the level survey (COURTAL-127, D24). No trust yet (COURTAL-126). */
@Service
public class Levels {

    private final NamedParameterJdbcTemplate jdbc;
    private final LevelSurveys surveys;
    private final ReferenceData reference;
    private final JsonMapper json;
    private final Clock clock;
    private final ApplicationEventPublisher events;

    Levels(
            NamedParameterJdbcTemplate jdbc,
            LevelSurveys surveys,
            ReferenceData reference,
            JsonMapper json,
            Clock clock,
            ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.surveys = surveys;
        this.reference = reference;
        this.json = json;
        this.clock = clock;
        this.events = events;
    }

    /** A player's level for a sport changed, so the games that match their requests may have too (decision D7). */
    public record LevelChanged(UUID userId, String sportId) {}

    private record Row(
            String sportId,
            BigDecimal level,
            BigDecimal surveyLevel,
            BigDecimal adjustment,
            Timestamp at,
            int surveyVersion) {}

    /** My levels by sport id, for Me and player profiles. */
    public Map<String, BigDecimal> of(UUID userId) {
        Map<String, BigDecimal> out = new HashMap<>();
        jdbc.query("SELECT sport_id, level FROM player_levels WHERE user_id = :user", Map.of("user", userId), rs -> {
            out.put(rs.getString("sport_id"), rs.getBigDecimal("level"));
        });
        return out;
    }

    @Transactional(readOnly = true)
    public List<PlayerLevelDto> list(UUID userId, Language language) {
        Map<String, Row> rows = new HashMap<>();
        for (Row r : rows(userId, null)) {
            rows.put(r.sportId(), r);
        }
        return reference.sportIds().stream()
                .filter(rows::containsKey)
                .map(id -> dto(rows.get(id), language))
                .toList();
    }

    void checkSport(String sportId) {
        if (!reference.sportExists(sportId) || !surveys.has(sportId)) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND, "sport-not-found", "Sport not found", "There is no such sport.");
        }
    }

    /**
     * Scores the answers, keeps the result as my level for the sport with the survey's version, and adds the sport to
     * my sports. An answer with a position sets my preferred position for the sport, unless I chose one by hand
     * (COURTAL-180).
     */
    @Transactional
    public PlayerLevelDto submit(UUID userId, String sportId, LevelSurveyAnswersDto in, Language language) {
        checkSport(sportId);
        if (in.getVersion() != null && in.getVersion() != surveys.version(sportId)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "survey-changed",
                    "Survey changed",
                    "This survey's questions have changed. Load it again.");
        }
        Map<String, String> choice = new LinkedHashMap<>();
        List<LevelSurveyChoiceDto> answers = in.getAnswers();
        for (int i = 0; i < answers.size(); i++) {
            if (choice.put(answers.get(i).getQuestionId(), answers.get(i).getAnswerId()) != null) {
                throw ProblemHandler.fieldProblem("answers[" + i + "].questionId", "Answer each question once.");
            }
        }
        LevelSurveys.Result result = surveys.score(sportId, choice);
        BigDecimal level = result.level();
        Timestamp now = Timestamp.from(clock.instant());
        jdbc.update(
                """
                INSERT INTO player_levels (user_id, sport_id, survey_level, adjustment, level, answers, surveyed_at,
                                           updated_at, survey_version)
                VALUES (:user, :sport, :level, 0, :level, CAST(:answers AS jsonb), :now, :now, :version)
                ON CONFLICT (user_id, sport_id) DO UPDATE
                    SET survey_level = :level, adjustment = 0, level = :level, answers = CAST(:answers AS jsonb),
                        surveyed_at = :now, updated_at = :now, survey_version = :version
                """,
                new MapSqlParameterSource()
                        .addValue("user", userId)
                        .addValue("sport", sportId)
                        .addValue("level", level)
                        .addValue("answers", json.writeValueAsString(choice))
                        .addValue("now", now)
                        .addValue("version", surveys.version(sportId)));
        jdbc.update(
                """
                INSERT INTO sport_profiles (id, user_id, sport_id) VALUES (:id, :user, :sport)
                ON CONFLICT (user_id, sport_id) DO NOTHING
                """,
                new MapSqlParameterSource()
                        .addValue("id", UUID.randomUUID())
                        .addValue("user", userId)
                        .addValue("sport", sportId));
        if (result.positionId() != null && reference.positionBelongsToSport(result.positionId(), sportId)) {
            jdbc.update(
                    """
                    UPDATE sport_profiles SET preferred_position_id = :position, position_from_survey = true,
                                              updated_at = :now
                    WHERE user_id = :user AND sport_id = :sport
                      AND (preferred_position_id IS NULL OR position_from_survey)
                    """,
                    new MapSqlParameterSource()
                            .addValue("position", result.positionId())
                            .addValue("now", now)
                            .addValue("user", userId)
                            .addValue("sport", sportId));
        }
        events.publishEvent(new LevelChanged(userId, sportId));
        return dto(rows(userId, sportId).getFirst(), language);
    }

    /** The result screen's slider: -0.5 to 0.5 in steps of 0.1 on top of the survey's level. */
    @Transactional
    public PlayerLevelDto adjust(UUID userId, String sportId, BigDecimal adjustment, Language language) {
        checkSport(sportId);
        if (adjustment.abs().compareTo(LevelSurveys.MAX_ADJUSTMENT) > 0
                || adjustment.stripTrailingZeros().scale() > 1) {
            throw ProblemHandler.fieldProblem("adjustment", "Move your level by up to 0.5, in steps of 0.1.");
        }
        List<Row> rows = rows(userId, sportId);
        if (rows.isEmpty()) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "survey-not-taken",
                    "Survey not taken",
                    "Take this sport's level survey first.");
        }
        BigDecimal step = adjustment.setScale(1, RoundingMode.HALF_UP);
        BigDecimal level = LevelSurveys.clamp(rows.getFirst().surveyLevel().add(step));
        jdbc.update(
                "UPDATE player_levels SET adjustment = :adjustment, level = :level, updated_at = :now"
                        + " WHERE user_id = :user AND sport_id = :sport",
                new MapSqlParameterSource()
                        .addValue("adjustment", step)
                        .addValue("level", level)
                        .addValue("now", Timestamp.from(clock.instant()))
                        .addValue("user", userId)
                        .addValue("sport", sportId));
        events.publishEvent(new LevelChanged(userId, sportId));
        return dto(rows(userId, sportId).getFirst(), language);
    }

    private List<Row> rows(UUID userId, String sportId) {
        MapSqlParameterSource p = new MapSqlParameterSource().addValue("user", userId);
        String sql = "SELECT sport_id, level, survey_level, adjustment, surveyed_at, survey_version FROM player_levels"
                + " WHERE user_id = :user";
        if (sportId != null) {
            sql += " AND sport_id = :sport";
            p.addValue("sport", sportId);
        }
        return jdbc.query(
                sql,
                p,
                (rs, i) -> new Row(
                        rs.getString("sport_id"),
                        rs.getBigDecimal("level"),
                        rs.getBigDecimal("survey_level"),
                        rs.getBigDecimal("adjustment"),
                        rs.getTimestamp("surveyed_at"),
                        rs.getInt("survey_version")));
    }

    private PlayerLevelDto dto(Row r, Language language) {
        return new PlayerLevelDto(
                r.sportId(),
                r.level(),
                r.surveyLevel(),
                r.adjustment(),
                surveys.band(r.level(), language),
                r.at().toInstant().atOffset(ZoneOffset.UTC),
                r.surveyVersion(),
                surveys.version(r.sportId()));
    }
}
