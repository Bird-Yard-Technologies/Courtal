package app.courtal.level;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.net.http.HttpResponse;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-127, decision D24: the level survey per sport, its scoring, and the level it gives. Pinned to a copy of the
 * first survey (version 1, as COURTAL-125 wrote it), so rewriting a sport's questions (COURTAL-182 to 186) does not
 * change these results; COURTAL-180 checks with it that results from the first survey are unchanged.
 */
@TestPropertySource(properties = "courtal.level-survey=classpath:survey/level-survey-v1.json")
class LevelSurveyApiTest extends GameTestSupport {

    static final List<String> SPORTS = List.of("tennis", "padel", "football", "volleyball", "basketball");

    /** The worked examples of docs/level-survey.md: answer positions in question order, and the level they give. */
    record Example(String player, int[] positions, String level, String band) {}

    static final List<Example> EXAMPLES = List.of(
            new Example("never played", new int[] {0, 0, 0, 0, 0, 0, 0, 0}, "0.8", "New to the sport"),
            new Example("friends, monthly", new int[] {1, 1, 1, 1, 2, 0, 1, 0}, "1.9", "Beginner"),
            new Example("weekly, friendly tournaments", new int[] {2, 2, 2, 2, 3, 1, 2, 1}, "3.4", "Intermediate"),
            new Example("club player, amateur league", new int[] {3, 3, 3, 3, 4, 2, 3, 2}, "4.5", "Advanced"),
            new Example("says advanced, friends only", new int[] {3, 3, 3, 3, 4, 0, 2, 0}, "4.0", "Advanced"),
            new Example("federation player", new int[] {4, 4, 4, 4, 4, 3, 3, 3}, "5.7", "Expert"));

    Person andrei;
    Person mara;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
    }

    JsonNode survey(Person who, String sport) throws Exception {
        return ok(call(who.token(), "GET", "/api/v1/level-surveys/" + sport, null));
    }

    /** The answers at these positions, as the website would send them. */
    ObjectNode answers(JsonNode survey, int[] positions) {
        ObjectNode body = json.createObjectNode();
        ArrayNode list = body.putArray("answers");
        JsonNode questions = survey.get("questions");
        for (int i = 0; i < questions.size(); i++) {
            JsonNode q = questions.get(i);
            list.addObject()
                    .put("questionId", q.get("id").asString())
                    .put(
                            "answerId",
                            q.get("answers").get(positions[i]).get("id").asString());
        }
        return body;
    }

    HttpResponse<String> submit(Person who, String sport, ObjectNode body) throws Exception {
        return call(who.token(), "POST", "/api/v1/me/levels/" + sport + "/survey", body);
    }

    HttpResponse<String> adjust(Person who, String sport, String adjustment) throws Exception {
        ObjectNode body = json.createObjectNode();
        body.put("adjustment", new java.math.BigDecimal(adjustment));
        return call(who.token(), "PATCH", "/api/v1/me/levels/" + sport, body);
    }

    @Test
    void eachSportHasItsSurveyInMyLanguageWithoutTheScoring() throws Exception {
        for (String sport : SPORTS) {
            JsonNode s = survey(andrei, sport);
            assertThat(s.get("sportId").asString()).isEqualTo(sport);
            assertThat(s.get("version").asInt()).isEqualTo(1);
            assertThat(s.get("questions")).hasSize(8);
            assertThat(s.get("questions").get(0).get("id").asString()).isEqualTo("placement");
            for (JsonNode q : s.get("questions")) {
                assertThat(q.get("scored").asBoolean()).isTrue();
                assertThat(q.get("showIf").isNull()).isTrue();
            }
        }
        JsonNode en = survey(andrei, "padel");
        JsonNode ro = survey(mara, "padel");
        assertThat(en.get("questions").get(0).get("text").asString())
                .isEqualTo("Where would you place yourself in padel?");
        assertThat(ro.get("questions").get(0).get("text").asString()).isEqualTo("Unde te-ai situa la padel?");
        assertThat(en.toString())
                .doesNotContain("value")
                .doesNotContain("weight")
                .doesNotContain("cap");
        assertProblem(call(andrei.token(), "GET", "/api/v1/level-surveys/chess", null), 404, "sport-not-found");
    }

    @Test
    void theScoresMatchTheWorkedExamplesInEverySport() throws Exception {
        for (String sport : SPORTS) {
            JsonNode s = survey(andrei, sport);
            for (Example e : EXAMPLES) {
                JsonNode result = ok(submit(andrei, sport, answers(s, e.positions())));
                assertThat(result.get("level").decimalValue().toPlainString())
                        .as(sport + ", " + e.player())
                        .isEqualTo(e.level());
                assertThat(result.get("surveyLevel").decimalValue().toPlainString())
                        .isEqualTo(e.level());
                assertThat(result.get("band").get("name").asString())
                        .as(sport + ", " + e.player())
                        .isEqualTo(e.band());
                assertThat(result.get("surveyVersion").asInt()).isEqualTo(1);
                assertThat(result.get("currentSurveyVersion").asInt()).isEqualTo(1);
            }
        }
    }

    @Test
    void aLevelStoredBeforeTheNewShapeKeepsItsLevelAsVersionOne() throws Exception {
        // A row as COURTAL-127 wrote it, without a survey version: the migration makes it version 1.
        jdbc.update(
                "INSERT INTO player_levels (user_id, sport_id, survey_level, adjustment, level, answers, surveyed_at,"
                        + " updated_at) VALUES (?, 'tennis', 3.4, 0.2, 3.6, '{}'::jsonb, now(), now())",
                andrei.id());
        JsonNode tennis =
                ok(call(andrei.token(), "GET", "/api/v1/me/levels", null)).get(0);
        assertThat(tennis.get("level").decimalValue().toPlainString()).isEqualTo("3.6");
        assertThat(tennis.get("surveyLevel").decimalValue().toPlainString()).isEqualTo("3.4");
        assertThat(tennis.get("surveyVersion").asInt()).isEqualTo(1);
        assertThat(tennis.get("currentSurveyVersion").asInt()).isEqualTo(1);
    }

    @Test
    void theResultIsMyLevelAndOthersSeeIt() throws Exception {
        JsonNode result = ok(submit(
                mara, "padel", answers(survey(mara, "padel"), EXAMPLES.get(2).positions())));
        assertThat(result.get("band").get("name").asString()).isEqualTo("Intermediar");
        assertThat(result.get("adjustment").decimalValue().signum()).isZero();

        // Padel was not among Mara's sports: taking its survey adds it, with the level.
        JsonNode me = ok(call(mara.token(), "GET", "/api/v1/me", null));
        JsonNode padel = me.get("sports")
                .valueStream()
                .filter(x -> x.get("sportId").asString().equals("padel"))
                .findFirst()
                .orElseThrow();
        assertThat(padel.get("level").decimalValue().toPlainString()).isEqualTo("3.4");

        JsonNode mine = ok(call(mara.token(), "GET", "/api/v1/me/levels", null));
        assertThat(mine).hasSize(1);
        assertThat(mine.get(0).get("sportId").asString()).isEqualTo("padel");

        JsonNode profile = ok(call(andrei.token(), "GET", "/api/v1/players/" + mara.id() + "?sportId=padel", null));
        assertThat(profile.get("level").decimalValue().toPlainString()).isEqualTo("3.4");
        JsonNode tennis = ok(call(andrei.token(), "GET", "/api/v1/players/" + mara.id() + "?sportId=tennis", null));
        assertThat(tennis.get("level").isNull()).isTrue();
    }

    @Test
    void theGameSheetShowsALevelOnlyForPlayersWhoHaveOne() throws Exception {
        // D7: a player with no level for the sport is unleveled, which the sheet shows from the missing level.
        JsonNode result = ok(submit(
                mara, "tennis", answers(survey(mara, "tennis"), EXAMPLES.get(2).positions())));
        JsonNode game = create(mara, singles(tomorrow, "18:00"));
        assertThat(ask(andrei, game, null).statusCode()).isLessThan(300);

        JsonNode sheet = ok(detail(mara, game));
        assertThat(sheet.get("organiser").get("level").decimalValue())
                .isEqualByComparingTo(result.get("level").decimalValue());
        assertThat(sheet.get("players").get(0).get("level").decimalValue())
                .isEqualByComparingTo(result.get("level").decimalValue());
        JsonNode asking = sheet.get("requests").get(0).get("player");
        assertThat(asking.get("firstName").asString()).isEqualTo("Andrei");
        assertThat(asking.has("level")).isTrue();
        assertThat(asking.get("level").isNull())
                .as("Andrei has not taken the tennis survey")
                .isTrue();
    }

    @Test
    void theSliderMovesTheLevelByUpToHalfAPoint() throws Exception {
        assertProblem(adjust(andrei, "tennis", "0.3"), 409, "survey-not-taken");
        JsonNode s = survey(andrei, "tennis");
        ok(submit(andrei, "tennis", answers(s, EXAMPLES.get(2).positions())));

        JsonNode up = ok(adjust(andrei, "tennis", "0.3"));
        assertThat(up.get("level").decimalValue().toPlainString()).isEqualTo("3.7");
        assertThat(up.get("surveyLevel").decimalValue().toPlainString()).isEqualTo("3.4");
        assertThat(up.get("adjustment").decimalValue().toPlainString()).isEqualTo("0.3");
        assertThat(ok(adjust(andrei, "tennis", "-0.5"))
                        .get("level")
                        .decimalValue()
                        .toPlainString())
                .isEqualTo("2.9");

        assertProblem(adjust(andrei, "tennis", "0.6"), 400, "validation");
        assertProblem(adjust(andrei, "tennis", "0.25"), 400, "validation");

        // Never below 0: the newcomer's 0.8 goes down to 0.3.
        ok(submit(andrei, "tennis", answers(s, EXAMPLES.get(0).positions())));
        assertThat(ok(adjust(andrei, "tennis", "-0.5"))
                        .get("level")
                        .decimalValue()
                        .toPlainString())
                .isEqualTo("0.3");

        // Taking the survey again starts from its new result.
        JsonNode again = ok(submit(andrei, "tennis", answers(s, EXAMPLES.get(5).positions())));
        assertThat(again.get("level").decimalValue().toPlainString()).isEqualTo("5.7");
        assertThat(again.get("adjustment").decimalValue().signum()).isZero();
    }

    @Test
    void everyQuestionMustBeAnsweredOnceWithOneOfItsAnswers() throws Exception {
        JsonNode s = survey(andrei, "football");
        ObjectNode body = answers(s, EXAMPLES.get(1).positions());

        ObjectNode missing = body.deepCopy();
        ((ArrayNode) missing.get("answers")).remove(7);
        assertProblem(submit(andrei, "football", missing), 400, "validation");

        ObjectNode twice = body.deepCopy();
        ((ArrayNode) twice.get("answers")).add(body.get("answers").get(0).deepCopy());
        assertProblem(submit(andrei, "football", twice), 400, "validation");

        ObjectNode wrong = body.deepCopy();
        ((ObjectNode) wrong.get("answers").get(1)).put("answerId", "9");
        assertProblem(submit(andrei, "football", wrong), 400, "validation");

        ObjectNode unknown = body.deepCopy();
        ((ObjectNode) unknown.get("answers").get(1)).put("questionId", "age");
        assertProblem(submit(andrei, "football", unknown), 400, "validation");

        assertThat(ok(call(andrei.token(), "GET", "/api/v1/me/levels", null))).isEmpty();
        assertProblem(submit(andrei, "chess", body), 404, "sport-not-found");
    }
}
