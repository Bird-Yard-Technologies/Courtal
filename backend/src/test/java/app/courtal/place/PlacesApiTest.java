package app.courtal.place;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** The places contract (COURTAL-135) is answered with 501 until COURTAL-136, and the profile already has its fields. */
class PlacesApiTest extends GameTestSupport {

    @Test
    void thePlaceEndpointsAreNotBuiltYet() throws Exception {
        Person andrei = person("andrei", "en");
        assertProblem(call(andrei.token(), "GET", "/api/v1/places?q=brasov", null), 501, "not-implemented");
        assertProblem(call(andrei.token(), "GET", "/api/v1/places/cluj", null), 501, "not-implemented");
        assertProblem(
                call(andrei.token(), "POST", "/api/v1/places/locate", Map.of("lat", 46.77, "lng", 23.6)),
                501,
                "not-implemented");
        assertProblem(call(andrei.token(), "PUT", "/api/v1/me/place", Map.of("placeId", "bv")), 501, "not-implemented");
    }

    @Test
    void myProfileHasNoPlaceOrLocationYet() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode me = ok(call(andrei.token(), "GET", "/api/v1/me", null));
        assertThat(me.get("cityId").asString()).isEqualTo("cluj");
        assertThat(me.get("place").isNull()).isTrue();
        assertThat(me.get("location").isNull()).isTrue();
    }
}
