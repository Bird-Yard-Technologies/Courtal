package app.courtal.level;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.api.model.LevelSurveyQuestionDto;
import app.courtal.common.error.ApiException;
import app.courtal.user.Language;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import tools.jackson.databind.json.JsonMapper;

/**
 * COURTAL-180: scoring the survey's new shape (docs/level-survey.md, "The new shape") from a test fixture, and the
 * real survey file still loading whatever shape each sport is in.
 */
class LevelSurveysTest {

    static LevelSurveys load(String path) throws Exception {
        return new LevelSurveys(JsonMapper.builder().build(), new ClassPathResource(path));
    }

    final LevelSurveys shape = load("survey/level-survey-new-shape.json");

    LevelSurveysTest() throws Exception {}

    static Map<String, String> choice(String... pairs) {
        Map<String, String> out = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            out.put(pairs[i], pairs[i + 1]);
        }
        return out;
    }

    String level(Map<String, String> choice) {
        return shape.score("football", choice).level().toPlainString();
    }

    @Test
    void contextQuestionsAreStoredButNeverScored() {
        // Weighted average of ball 4.0 (x2), now 4.0 (x1.5) and highest 5.5 (x1); the position counts for nothing.
        assertThat(level(
                        choice("position", "def", "ball", "2", "now", "league", "recency", "now", "highest", "senior")))
                .isEqualTo("4.3");
        assertThat(level(
                        choice("position", "any", "ball", "2", "now", "league", "recency", "now", "highest", "senior")))
                .isEqualTo("4.3");
    }

    @Test
    void aFollowUpCountsOnlyWhenItIsShown() {
        // The keeper is asked the keeper question instead of the ball question.
        assertThat(level(choice(
                        "position", "gk", "keeper", "1", "now", "league", "recency", "now", "highest", "friends")))
                .isEqualTo("2.2");
        assertThat(level(choice(
                        "position", "gk", "keeper", "2", "now", "league", "recency", "now", "highest", "friends")))
                .isEqualTo("3.6");
    }

    @Test
    void recencyLimitsOldHistoryAndCapsStillApply() {
        // Played every week more than 3 years ago: the senior years count for at most 3.5.
        assertThat(level(choice(
                        "position", "def", "ball", "2", "now", "league", "recency", "older", "highest", "senior")))
                .isEqualTo("3.9");
        // Not yet a full game: at most 1.5, whatever the rest.
        assertThat(level(choice("position", "any", "ball", "2", "now", "first", "recency", "now", "highest", "senior")))
                .isEqualTo("1.5");
    }

    @Test
    void aFloorFromPastCompetitionHoldsTheLevelUpUnlessRecencyOrACapLowersIt() {
        // Answers today average 3.1, but the professional past sets a floor of 5.0.
        assertThat(level(choice("position", "def", "ball", "1", "now", "league", "recency", "now", "highest", "pro")))
                .isEqualTo("5.0");
        // More than 3 years ago: the limit on "highest" (3.5) lowers its floor too.
        assertThat(level(choice("position", "def", "ball", "1", "now", "league", "recency", "older", "highest", "pro")))
                .isEqualTo("3.5");
        // A cap wins over a floor.
        assertThat(level(choice("position", "def", "ball", "1", "now", "first", "recency", "now", "highest", "pro")))
                .isEqualTo("1.5");
    }

    @Test
    void everyShownQuestionOnceAndNoHiddenOne() {
        Map<String, String> good =
                choice("position", "def", "ball", "2", "now", "league", "recency", "now", "highest", "senior");
        Map<String, String> hidden = new LinkedHashMap<>(good);
        hidden.put("keeper", "1");
        assertThatThrownBy(() -> shape.score("football", hidden)).isInstanceOf(ApiException.class);

        Map<String, String> missing = new LinkedHashMap<>(good);
        missing.remove("ball");
        assertThatThrownBy(() -> shape.score("football", missing)).isInstanceOf(ApiException.class);

        Map<String, String> noContext = new LinkedHashMap<>(good);
        noContext.remove("position");
        assertThatThrownBy(() -> shape.score("football", noContext)).isInstanceOf(ApiException.class);

        Map<String, String> wrong = new LinkedHashMap<>(good);
        wrong.put("now", "nine");
        assertThatThrownBy(() -> shape.score("football", wrong)).isInstanceOf(ApiException.class);
    }

    @Test
    void anAnswerCanSetThePreferredPosition() {
        assertThat(shape.score(
                                "football",
                                choice(
                                        "position",
                                        "gk",
                                        "keeper",
                                        "1",
                                        "now",
                                        "league",
                                        "recency",
                                        "now",
                                        "highest",
                                        "friends"))
                        .positionId())
                .isEqualTo("gk");
        assertThat(shape.score(
                                "football",
                                choice(
                                        "position",
                                        "any",
                                        "ball",
                                        "1",
                                        "now",
                                        "league",
                                        "recency",
                                        "now",
                                        "highest",
                                        "friends"))
                        .positionId())
                .isNull();
    }

    @Test
    void theSurveyServesTheNewKeysInTheUsersLanguage() {
        assertThat(shape.version("football")).isEqualTo(2);
        List<LevelSurveyQuestionDto> en = shape.survey("football", Language.en).getQuestions();
        List<LevelSurveyQuestionDto> ro = shape.survey("football", Language.ro).getQuestions();
        assertThat(en.get(0).getScored()).isFalse();
        assertThat(en.get(0).getShowIf()).isNull();
        assertThat(en.get(0).getAnswers().get(0).getPositionId()).isEqualTo("gk");
        assertThat(en.get(1).getShowIf().getQuestionId()).isEqualTo("position");
        assertThat(en.get(1).getShowIf().getAnswerIds()).containsExactly("gk");
        // In the order the position question lists them, not the file's.
        assertThat(en.get(2).getShowIf().getAnswerIds()).containsExactly("def", "any");
        assertThat(en.get(2).getNote()).isEqualTo("Think of a normal game.");
        assertThat(ro.get(2).getNote()).isEqualTo("Gândește-te la un meci obișnuit.");
        assertThat(en.get(3).getAnswers().get(0).getDescription()).isEqualTo("Not a full game yet.");
        assertThat(en.get(3).getAnswers().get(1).getDescription()).isNull();
        assertThat(en.get(4).getScored()).isTrue();
    }

    @Test
    void aFileWithoutTheNewKeysIsVersionOneAndScoresAsBefore() throws Exception {
        LevelSurveys v1 = load("survey/level-survey-v1.json");
        for (String sport : LevelSurveyApiTest.SPORTS) {
            assertThat(v1.version(sport)).isEqualTo(1);
            List<LevelSurveyQuestionDto> qs = v1.survey(sport, Language.en).getQuestions();
            assertThat(qs).allSatisfy(q -> {
                assertThat(q.getScored()).isTrue();
                assertThat(q.getShowIf()).isNull();
                assertThat(q.getNote()).isNull();
            });
            for (LevelSurveyApiTest.Example e : LevelSurveyApiTest.EXAMPLES) {
                Map<String, String> c = new LinkedHashMap<>();
                for (int i = 0; i < qs.size(); i++) {
                    c.put(
                            qs.get(i).getId(),
                            qs.get(i).getAnswers().get(e.positions()[i]).getId());
                }
                assertThat(v1.score(sport, c).level().toPlainString())
                        .as(sport + ", " + e.player())
                        .isEqualTo(e.level());
            }
        }
    }

    @Test
    void theRealSurveyFileLoadsAndScoresInEverySport() throws Exception {
        // Whatever shape each sport is in: answering the first answer of every shown question gives a level.
        LevelSurveys real = load("survey/level-survey.json");
        for (String sport : LevelSurveyApiTest.SPORTS) {
            assertThat(real.has(sport)).as(sport).isTrue();
            for (int pick : new int[] {0, -1}) {
                Map<String, String> c = new LinkedHashMap<>();
                List<LevelSurveyQuestionDto> qs =
                        real.survey(sport, Language.en).getQuestions();
                for (LevelSurveyQuestionDto q : qs) {
                    var cond = q.getShowIf();
                    if (cond != null && !cond.getAnswerIds().contains(c.get(cond.getQuestionId()))) {
                        continue;
                    }
                    var answers = new ArrayList<>(q.getAnswers());
                    c.put(
                            q.getId(),
                            answers.get(pick == 0 ? 0 : answers.size() - 1).getId());
                }
                assertThat(real.score(sport, c).level()).as(sport).isBetween(LevelSurveys.MIN, LevelSurveys.MAX);
            }
        }
    }
}
