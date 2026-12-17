package app.courtal.level;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-180: a survey in the new shape (docs/level-survey.md, "The new shape"), from a test fixture whose football
 * survey is version 2: a context question that sets the position, a keeper follow-up in place of the ball question,
 * and a recency limit.
 */
@TestPropertySource(properties = "courtal.level-survey=classpath:survey/level-survey-new-shape.json")
class LevelSurveyNewShapeApiTest extends GameTestSupport {

    Person andrei;
    Person mara;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
    }

    ObjectNode answers(String... pairs) {
        ObjectNode body = json.createObjectNode();
        ArrayNode list = body.putArray("answers");
        for (int i = 0; i < pairs.length; i += 2) {
            list.addObject().put("questionId", pairs[i]).put("answerId", pairs[i + 1]);
        }
        return body;
    }

    ObjectNode defender(String recency) {
        return answers("position", "def", "ball", "2", "now", "league", "recency", recency, "highest", "senior");
    }

    ObjectNode keeper() {
        return answers("position", "gk", "keeper", "1", "now", "league", "recency", "now", "highest", "friends");
    }

    HttpResponse<String> submit(Person who, ObjectNode body) throws Exception {
        return call(who.token(), "POST", "/api/v1/me/levels/football/survey", body);
    }

    String position(Person who) throws Exception {
        JsonNode me = ok(call(who.token(), "GET", "/api/v1/me", null));
        JsonNode football = me.get("sports")
                .valueStream()
                .filter(x -> x.get("sportId").asString().equals("football"))
                .findFirst()
                .orElseThrow();
        return football.get("preferredPositionId").isNull()
                ? null
                : football.get("preferredPositionId").asString();
    }

    @Test
    void theSurveyCarriesContextQuestionsFollowUpsAndItsVersion() throws Exception {
        JsonNode s = ok(call(mara.token(), "GET", "/api/v1/level-surveys/football", null));
        assertThat(s.get("version").asInt()).isEqualTo(2);
        JsonNode position = s.get("questions").get(0);
        assertThat(position.get("scored").asBoolean()).isFalse();
        assertThat(position.get("showIf").isNull()).isTrue();
        assertThat(position.get("text").asString()).isEqualTo("Unde joci de obicei?");
        assertThat(position.get("answers").get(0).get("positionId").asString()).isEqualTo("gk");
        assertThat(position.get("answers").get(2).get("positionId").isNull()).isTrue();
        JsonNode ball = s.get("questions").get(2);
        assertThat(ball.get("showIf").get("questionId").asString()).isEqualTo("position");
        assertThat(ball.get("note").asString()).isEqualTo("Gândește-te la un meci obișnuit.");
        assertThat(s.toString())
                .doesNotContain("value")
                .doesNotContain("weight")
                .doesNotContain("limit");
    }

    @Test
    void theLevelComesFromTheShownQuestionsAndRecordsTheVersion() throws Exception {
        JsonNode result = ok(submit(andrei, defender("now")));
        assertThat(result.get("level").decimalValue().toPlainString()).isEqualTo("4.3");
        assertThat(result.get("surveyVersion").asInt()).isEqualTo(2);
        assertThat(result.get("currentSurveyVersion").asInt()).isEqualTo(2);

        // More than 3 years since playing every week: the senior years count for less.
        assertThat(ok(submit(andrei, defender("older")))
                        .get("level")
                        .decimalValue()
                        .toPlainString())
                .isEqualTo("3.9");
        assertThat(ok(submit(andrei, keeper())).get("level").decimalValue().toPlainString())
                .isEqualTo("2.2");

        // The answers are kept, context question included, to rescore later.
        String stored = jdbc.queryForObject(
                "SELECT answers::text FROM player_levels WHERE user_id = ? AND sport_id = 'football'",
                String.class,
                andrei.id());
        assertThat(stored).contains("\"position\"").contains("\"keeper\"").doesNotContain("\"ball\"");
    }

    @Test
    void hiddenQuestionsMustNotBeAnsweredAndShownOnesMust() throws Exception {
        ObjectNode hidden = defender("now");
        ((ArrayNode) hidden.get("answers"))
                .addObject()
                .put("questionId", "keeper")
                .put("answerId", "1");
        assertProblem(submit(andrei, hidden), 400, "validation");

        ObjectNode missing = answers("position", "def", "now", "league", "recency", "now", "highest", "senior");
        assertProblem(submit(andrei, missing), 400, "validation");

        assertThat(ok(call(andrei.token(), "GET", "/api/v1/me/levels", null))).isEmpty();
    }

    @Test
    void answersForAnOlderVersionAreRefusedAsChanged() throws Exception {
        ObjectNode old = defender("now");
        old.put("version", 1);
        assertProblem(submit(andrei, old), 409, "survey-changed");

        ObjectNode current = defender("now");
        current.put("version", 2);
        assertThat(ok(submit(andrei, current)).get("surveyVersion").asInt()).isEqualTo(2);
    }

    @Test
    void theSurveySetsThePositionUnlessIChoseOneByHand() throws Exception {
        // No position yet: the survey's answer sets it, and a later survey may change it.
        ok(submit(andrei, defender("now")));
        assertThat(position(andrei)).isEqualTo("def");
        ok(submit(andrei, keeper()));
        assertThat(position(andrei)).isEqualTo("gk");

        // Mara chooses midfield by hand: no survey answer replaces it.
        ObjectNode sports = json.createObjectNode();
        sports.putArray("sports")
                .addObject()
                .put("sportId", "football")
                .putNull("levelId")
                .put("preferredPositionId", "mid");
        ok(call(mara.token(), "PUT", "/api/v1/me/sports", sports));
        ok(submit(mara, keeper()));
        assertThat(position(mara)).isEqualTo("mid");

        // Saving the same list again keeps the survey's position as the survey's.
        ok(submit(andrei, defender("now")));
        ObjectNode same = json.createObjectNode();
        same.putArray("sports")
                .addObject()
                .put("sportId", "football")
                .putNull("levelId")
                .put("preferredPositionId", "def");
        ok(call(andrei.token(), "PUT", "/api/v1/me/sports", same));
        ok(submit(andrei, keeper()));
        assertThat(position(andrei)).isEqualTo("gk");
    }
}
