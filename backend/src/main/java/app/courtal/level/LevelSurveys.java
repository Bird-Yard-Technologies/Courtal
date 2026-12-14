package app.courtal.level;

import app.courtal.api.model.LevelBandDto;
import app.courtal.api.model.LevelSurveyAnswerDto;
import app.courtal.api.model.LevelSurveyDto;
import app.courtal.api.model.LevelSurveyQuestionDto;
import app.courtal.common.error.ProblemHandler;
import app.courtal.user.Language;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The level survey per sport (COURTAL-127, D24), from docs/level-survey.json, packaged into the jar by the build. It
 * serves each sport's questions and scores the answers the way docs/level-survey.md describes.
 */
@Component
public class LevelSurveys {

    static final BigDecimal MIN = BigDecimal.ZERO;
    static final BigDecimal MAX = BigDecimal.valueOf(7);
    static final BigDecimal MAX_ADJUSTMENT = new BigDecimal("0.5");

    record Answer(String id, String en, String ro, double value, Double cap) {}

    record Question(String id, double weight, String en, String ro, List<Answer> answers) {}

    record Band(BigDecimal from, String en, String ro, String descriptionEn, String descriptionRo) {}

    private final Map<String, List<Question>> sports = new LinkedHashMap<>();
    private final List<Band> bands = new ArrayList<>();

    LevelSurveys(JsonMapper json, @Value("${courtal.level-survey:classpath:survey/level-survey.json}") Resource file)
            throws IOException {
        JsonNode root;
        try (InputStream in = file.getInputStream()) {
            root = json.readTree(in);
        }
        for (JsonNode b : root.get("bands")) {
            bands.add(new Band(
                    b.get("from").decimalValue().setScale(1, RoundingMode.HALF_UP),
                    b.get("en").asString(),
                    b.get("ro").asString(),
                    b.get("descriptionEn").asString(),
                    b.get("descriptionRo").asString()));
        }
        for (Map.Entry<String, JsonNode> sport : root.get("sports").properties()) {
            List<Question> questions = new ArrayList<>();
            for (JsonNode q : sport.getValue()) {
                List<Answer> answers = new ArrayList<>();
                for (JsonNode a : q.get("answers")) {
                    answers.add(new Answer(
                            a.get("id").asString(),
                            a.get("en").asString(),
                            a.get("ro").asString(),
                            a.get("value").asDouble(),
                            a.has("cap") ? a.get("cap").asDouble() : null));
                }
                questions.add(new Question(
                        q.get("id").asString(),
                        q.get("weight").asDouble(),
                        q.get("en").asString(),
                        q.get("ro").asString(),
                        List.copyOf(answers)));
            }
            sports.put(sport.getKey(), List.copyOf(questions));
        }
    }

    public boolean has(String sportId) {
        return sports.containsKey(sportId);
    }

    /** The questions and answers in the user's language, without how they are scored. */
    LevelSurveyDto survey(String sportId, Language language) {
        boolean ro = language == Language.ro;
        return new LevelSurveyDto(
                sportId,
                sports.get(sportId).stream()
                        .map(q -> new LevelSurveyQuestionDto(
                                q.id(),
                                ro ? q.ro() : q.en(),
                                q.answers().stream()
                                        .map(a -> new LevelSurveyAnswerDto(a.id(), ro ? a.ro() : a.en()))
                                        .toList()))
                        .toList());
    }

    /**
     * The level for these answers ({@code questionId -> answerId}, every question once): the weighted average of the
     * answers' values, at most the lowest cap they set, kept within 0 to 7 and rounded to 0.1.
     */
    BigDecimal score(String sportId, Map<String, String> choice) {
        List<Question> questions = sports.get(sportId);
        for (String asked : choice.keySet()) {
            if (questions.stream().noneMatch(q -> q.id().equals(asked))) {
                throw ProblemHandler.fieldProblem("answers", "This survey has no question \"" + asked + "\".");
            }
        }
        double total = 0;
        double weight = 0;
        double cap = MAX.doubleValue();
        for (Question q : questions) {
            String chosen = choice.get(q.id());
            if (chosen == null) {
                throw ProblemHandler.fieldProblem("answers", "Answer every question.");
            }
            Answer a = q.answers().stream()
                    .filter(x -> x.id().equals(chosen))
                    .findFirst()
                    .orElseThrow(() -> ProblemHandler.fieldProblem(
                            "answers", "\"" + chosen + "\" is not an answer to \"" + q.id() + "\"."));
            total += q.weight() * a.value();
            weight += q.weight();
            if (a.cap() != null) {
                cap = Math.min(cap, a.cap());
            }
        }
        return clamp(BigDecimal.valueOf(Math.min(total / weight, cap)).setScale(1, RoundingMode.HALF_UP));
    }

    LevelBandDto band(BigDecimal level, Language language) {
        Band band = bands.getFirst();
        for (Band b : bands) {
            if (level.compareTo(b.from()) >= 0) {
                band = b;
            }
        }
        boolean ro = language == Language.ro;
        return new LevelBandDto(
                band.from(), ro ? band.ro() : band.en(), ro ? band.descriptionRo() : band.descriptionEn());
    }

    static BigDecimal clamp(BigDecimal level) {
        return level.max(MIN).min(MAX).setScale(1, RoundingMode.HALF_UP);
    }
}
