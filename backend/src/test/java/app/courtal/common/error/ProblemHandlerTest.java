package app.courtal.common.error;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class ProblemHandlerTest extends IntegrationTest {

    @Autowired
    JsonMapper json;

    @Test
    void unknownEndpointReturnsProblemJson() throws Exception {
        HttpResponse<String> response = get("/does-not-exist");

        assertThat(response.statusCode()).isEqualTo(404);
        assertThat(response.headers().firstValue("Content-Type"))
                .hasValueSatisfying(ct -> assertThat(ct).startsWith("application/problem+json"));
        JsonNode body = json.readTree(response.body());
        assertThat(body.get("type").asString()).isEqualTo("https://courtal.app/problems/not-found");
        assertThat(body.get("title").asString()).isNotBlank();
        assertThat(body.get("status").asInt()).isEqualTo(404);
        assertThat(body.get("detail").asString()).isEqualTo("Nothing exists at this address.");
    }

    @Test
    void wrongMethodReturnsProblemJson() throws Exception {
        HttpResponse<String> response = get("/test/probe");

        assertThat(response.statusCode()).isEqualTo(405);
        JsonNode body = json.readTree(response.body());
        assertThat(body.get("type").asString()).isEqualTo("https://courtal.app/problems/method-not-allowed");
    }

    @Test
    void invalidBodyListsEveryFieldError() throws Exception {
        HttpResponse<String> response = post("/test/probe", "{\"name\":\"\",\"players\":1}");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.headers().firstValue("Content-Type"))
                .hasValueSatisfying(ct -> assertThat(ct).startsWith("application/problem+json"));
        JsonNode body = json.readTree(response.body());
        assertThat(body.get("type").asString()).isEqualTo("https://courtal.app/problems/validation");
        assertThat(body.get("status").asInt()).isEqualTo(400);
        assertThat(body.get("errors")).hasSize(2);
        assertThat(body.get("errors").get(0).get("field").asString()).isEqualTo("name");
        assertThat(body.get("errors").get(0).get("message").asString()).isEqualTo("Enter a name.");
        assertThat(body.get("errors").get(1).get("field").asString()).isEqualTo("players");
    }

    @Test
    void validBodyPassesThrough() throws Exception {
        HttpResponse<String> response = post("/test/probe", "{\"name\":\"Ana\",\"players\":12}");

        assertThat(response.statusCode()).isEqualTo(200);
    }

    @Test
    void unreadableBodyReturnsProblemJson() throws Exception {
        HttpResponse<String> response = post("/test/probe", "{not json");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(json.readTree(response.body()).get("type").asString())
                .isEqualTo("https://courtal.app/problems/bad-request");
    }

    /** COURTAL-314. */
    @Test
    void aValueThatDoesNotFitNamesItsField() throws Exception {
        String[][] cases = {
            {"/test/typed", "{\"count\":\"many\"}", "count"},
            {"/test/typed", "{\"choice\":\"THREE\"}", "choice"},
            {"/test/typed", "{\"day\":\"2026-13-40\"}", "day"},
            {"/test/typed", "{\"id\":\"x\"}", "id"},
            {"/test/typed", "{\"count\":{\"a\":1}}", "count"},
            {"/test/typed", "{\"parts\":[{\"minutes\":60},{\"minutes\":\"long\"}]}", "parts[1].minutes"},
            {"/test/asks", "", "from"},
            {"/test/asks?from=yesterday", "", "from"},
        };
        for (String[] c : cases) {
            HttpResponse<String> response = post(c[0], c[1]);
            assertThat(response.statusCode()).as(c[1]).isEqualTo(400);
            JsonNode body = json.readTree(response.body());
            assertThat(body.get("type").asString()).as(c[1]).isEqualTo("https://courtal.app/problems/validation");
            assertThat(body.get("errors")).hasSize(1);
            assertThat(body.get("errors").get(0).get("field").asString()).isEqualTo(c[2]);
            assertThat(response.body()).doesNotContain("java").doesNotContain("jackson");
        }
        // Nothing to name in a body that is not an object, or stops in the middle.
        for (String unreadable : new String[] {"[]", "{\"parts\":[{\"minutes\":", ""}) {
            assertThat(json.readTree(post("/test/typed", unreadable).body())
                            .get("type")
                            .asString())
                    .as(unreadable)
                    .isEqualTo("https://courtal.app/problems/bad-request");
        }
    }

    @Test
    void unexpectedErrorHidesInternals() throws Exception {
        HttpResponse<String> response = post("/test/boom", "");

        assertThat(response.statusCode()).isEqualTo(500);
        assertThat(response.body()).doesNotContain("secret internal detail").doesNotContain("Exception");
        assertThat(json.readTree(response.body()).get("type").asString())
                .isEqualTo("https://courtal.app/problems/internal");
    }

    private HttpResponse<String> post(String path, String body) throws Exception {
        return send(HttpRequest.newBuilder(url(path))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build());
    }
}
