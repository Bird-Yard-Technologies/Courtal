package app.courtal.level;

import app.courtal.api.model.LevelBandDto;
import app.courtal.api.model.LevelSurveyAnswerDto;
import app.courtal.api.model.LevelSurveyDto;
import app.courtal.api.model.LevelSurveyQuestionDto;
import app.courtal.api.model.LevelSurveyShowIfDto;
import app.courtal.common.error.ProblemHandler;
import app.courtal.user.Language;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The level survey per sport (COURTAL-127, D24), from docs/level-survey.json, packaged into the jar by the build. It
 * serves each sport's questions and scores the answers the way docs/level-survey.md describes.
 *
 * <p>It reads both shapes (COURTAL-180): version 1, where every question is scored and asked once, and the new shape
 * from COURTAL-178, with context questions ({@code scored: false}), follow-ups ({@code showIf}), limits on older
 * history, floors from past competition, notes, answer descriptions and answers that set the preferred position. A file without the new keys reads
 * as version 1 throughout and scores as before.
 */
@Component
public class LevelSurveys {

    static final BigDecimal MIN = BigDecimal.ZERO;
    static final BigDecimal MAX = BigDecimal.valueOf(7);
    static final BigDecimal MAX_ADJUSTMENT = new BigDecimal("0.5");

    record Limit(List<String> questions, double max) {}

    record Answer(
            String id,
            String en,
            String ro,
            String descriptionEn,
            String descriptionRo,
            double value,
            Double cap,
            Double floor,
            Limit limit,
            String positionId) {}

    record ShowIf(String question, Set<String> answers) {}

    record Question(
            String id,
            boolean scored,
            double weight,
            String en,
            String ro,
            String noteEn,
            String noteRo,
            ShowIf showIf,
            List<Answer> answers) {

        Answer answer(String answerId) {
            return answers.stream()
                    .filter(a -> a.id().equals(answerId))
                    .findFirst()
                    .orElse(null);
        }
    }

    record Band(BigDecimal from, String en, String ro, String descriptionEn, String descriptionRo) {}

    /** What a set of answers gives: the level, and the preferred position an answer set, or null. */
    record Result(BigDecimal level, String positionId) {}

    private final Map<String, List<Question>> sports = new LinkedHashMap<>();
    private final Map<String, Integer> versions = new HashMap<>();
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
                    Limit limit = null;
                    if (a.has("limit")) {
                        List<String> limited = new ArrayList<>();
                        a.get("limit").get("questions").forEach(x -> limited.add(x.asString()));
                        limit = new Limit(
                                List.copyOf(limited), a.get("limit").get("max").asDouble());
                    }
                    answers.add(new Answer(
                            a.get("id").asString(),
                            a.get("en").asString(),
                            a.get("ro").asString(),
                            text(a, "descriptionEn"),
                            text(a, "descriptionRo"),
                            a.has("value") ? a.get("value").asDouble() : 0,
                            a.has("cap") ? a.get("cap").asDouble() : null,
                            a.has("floor") ? a.get("floor").asDouble() : null,
                            limit,
                            text(a, "positionId")));
                }
                ShowIf showIf = null;
                if (q.has("showIf")) {
                    Set<String> shownAfter = new HashSet<>();
                    q.get("showIf").get("answers").forEach(x -> shownAfter.add(x.asString()));
                    showIf = new ShowIf(q.get("showIf").get("question").asString(), Set.copyOf(shownAfter));
                }
                boolean scored = !q.has("scored") || q.get("scored").asBoolean();
                questions.add(new Question(
                        q.get("id").asString(),
                        scored,
                        scored && q.has("weight") ? q.get("weight").asDouble() : 0,
                        q.get("en").asString(),
                        q.get("ro").asString(),
                        text(q, "noteEn"),
                        text(q, "noteRo"),
                        showIf,
                        List.copyOf(answers)));
            }
            sports.put(sport.getKey(), List.copyOf(questions));
            versions.put(
                    sport.getKey(),
                    root.has("versions") && root.get("versions").has(sport.getKey())
                            ? root.get("versions").get(sport.getKey()).asInt()
                            : 1);
        }
    }

    private static String text(JsonNode node, String key) {
        return node.has(key) && !node.get(key).isNull() ? node.get(key).asString() : null;
    }

    public boolean has(String sportId) {
        return sports.containsKey(sportId);
    }

    /** The sport's survey version now: 1 for the first survey, 2 once it is rewritten in the new shape. */
    int version(String sportId) {
        return versions.getOrDefault(sportId, 1);
    }

    /** The questions and answers in the user's language, without how they are scored. */
    LevelSurveyDto survey(String sportId, Language language) {
        boolean ro = language == Language.ro;
        return new LevelSurveyDto(
                sportId,
                version(sportId),
                sports.get(sportId).stream()
                        .map(q -> new LevelSurveyQuestionDto(
                                q.id(),
                                ro ? q.ro() : q.en(),
                                q.scored(),
                                ro ? q.noteRo() : q.noteEn(),
                                q.showIf() == null
                                        ? null
                                        : new LevelSurveyShowIfDto(q.showIf().question(), ordered(sportId, q.showIf())),
                                q.answers().stream()
                                        .map(a -> new LevelSurveyAnswerDto(
                                                a.id(),
                                                ro ? a.ro() : a.en(),
                                                ro ? a.descriptionRo() : a.descriptionEn(),
                                                a.positionId()))
                                        .toList()))
                        .toList());
    }

    /** A follow-up's answers in the order its question lists them, so the response is stable. */
    private List<String> ordered(String sportId, ShowIf showIf) {
        return question(sportId, showIf.question()).answers().stream()
                .map(Answer::id)
                .filter(showIf.answers()::contains)
                .toList();
    }

    private Question question(String sportId, String questionId) {
        return sports.get(sportId).stream()
                .filter(q -> q.id().equals(questionId))
                .findFirst()
                .orElseThrow();
    }

    /** Whether a question is shown for these answers: always, or after its follow-up answer to a shown question. */
    private boolean shown(String sportId, Question q, Map<String, String> choice) {
        if (q.showIf() == null) {
            return true;
        }
        Question parent = question(sportId, q.showIf().question());
        return shown(sportId, parent, choice) && q.showIf().answers().contains(choice.get(parent.id()));
    }

    /**
     * The level for these answers ({@code questionId -> answerId}): every shown question answered once and no hidden
     * one. Only the shown scored questions count; a chosen answer's limit lowers the named questions' values and
     * floors; then the weighted average, at least the highest floor, at most the lowest cap, kept within 0 to 7 and
     * rounded to 0.1. Also the preferred position the last shown answer with one sets.
     */
    Result score(String sportId, Map<String, String> choice) {
        List<Question> questions = sports.get(sportId);
        for (String asked : choice.keySet()) {
            if (questions.stream().noneMatch(q -> q.id().equals(asked))) {
                throw ProblemHandler.fieldProblem("answers", "This survey has no question \"" + asked + "\".");
            }
        }
        Map<Question, Answer> chosen = new LinkedHashMap<>();
        for (Question q : questions) {
            String answerId = choice.get(q.id());
            if (!shown(sportId, q, choice)) {
                if (answerId != null) {
                    throw ProblemHandler.fieldProblem(
                            "answers", "\"" + q.id() + "\" is not asked after your earlier answers.");
                }
                continue;
            }
            if (answerId == null) {
                throw ProblemHandler.fieldProblem("answers", "Answer every question.");
            }
            Answer a = q.answer(answerId);
            if (a == null) {
                throw ProblemHandler.fieldProblem(
                        "answers", "\"" + answerId + "\" is not an answer to \"" + q.id() + "\".");
            }
            chosen.put(q, a);
        }
        Map<String, Double> limits = new HashMap<>();
        String positionId = null;
        for (Map.Entry<Question, Answer> e : chosen.entrySet()) {
            Answer a = e.getValue();
            if (a.positionId() != null) {
                positionId = a.positionId();
            }
            if (e.getKey().scored() && a.limit() != null) {
                for (String limited : a.limit().questions()) {
                    limits.merge(limited, a.limit().max(), Math::min);
                }
            }
        }
        double total = 0;
        double weight = 0;
        double floor = MIN.doubleValue();
        double cap = MAX.doubleValue();
        for (Map.Entry<Question, Answer> e : chosen.entrySet()) {
            Question q = e.getKey();
            Answer a = e.getValue();
            if (!q.scored()) {
                continue;
            }
            if (q.weight() > 0) {
                total += q.weight() * Math.min(a.value(), limits.getOrDefault(q.id(), MAX.doubleValue()));
                weight += q.weight();
            }
            if (a.cap() != null) {
                cap = Math.min(cap, a.cap());
            }
            if (a.floor() != null) {
                floor = Math.max(floor, Math.min(a.floor(), limits.getOrDefault(q.id(), MAX.doubleValue())));
            }
        }
        double average = weight == 0 ? MIN.doubleValue() : total / weight;
        BigDecimal level =
                BigDecimal.valueOf(Math.min(Math.max(average, floor), cap)).setScale(1, RoundingMode.HALF_UP);
        return new Result(clamp(level), positionId);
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
