package app.courtal.system;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class VersionControllerTest extends IntegrationTest {

    @Autowired
    JsonMapper json;

    @Test
    void returnsTheRunningBuildAsInTheContract() throws Exception {
        HttpResponse<String> response = get("/api/v1/version");

        assertThat(response.statusCode()).isEqualTo(418);
        assertThat(response.headers().firstValue("Content-Type"))
                .hasValueSatisfying(ct -> assertThat(ct).startsWith("application/json"));
        JsonNode body = json.readTree(response.body());
        assertThat(body.get("name").asString()).isEqualTo("courtal-backend");
        assertThat(body.get("version").asString()).isNotBlank();
        // Timestamps are UTC ISO 8601 with Z (CONVENTIONS.md).
        assertThat(body.get("builtAt").asString()).matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?Z");
    }
}
