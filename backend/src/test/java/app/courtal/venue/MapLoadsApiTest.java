package app.courtal.venue;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** COURTAL-131: 70 Google Maps loads per account per day (D25), counted in the database. */
class MapLoadsApiTest extends GameTestSupport {

    static final ZoneId CLUJ = ZoneId.of("Europe/Bucharest");

    Person andrei;
    Person mara;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "en");
    }

    HttpResponse<String> load(Person who) throws Exception {
        return call(who.token(), "POST", "/api/v1/me/map-loads", null);
    }

    @Test
    void seventyLoadsADayThenTheSeventyFirstIsRefused() throws Exception {
        for (int i = 1; i <= 70; i++) {
            JsonNode allowed = ok(load(andrei));
            assertThat(allowed.get("limit").asInt()).isEqualTo(70);
            assertThat(allowed.get("remaining").asInt()).isEqualTo(70 - i);
        }
        Instant midnight = LocalDate.now(CLUJ).plusDays(1).atStartOfDay(CLUJ).toInstant();

        HttpResponse<String> refused = load(andrei);
        assertProblem(refused, 429, "map-limit-reached");
        long retryAfter =
                Long.parseLong(refused.headers().firstValue("Retry-After").orElseThrow());
        long untilMidnight = midnight.getEpochSecond() - Instant.now().getEpochSecond();
        assertThat(retryAfter).isBetween(untilMidnight - 5, untilMidnight + 5);

        // Refusals are not counted: the count stays at the limit.
        assertProblem(load(andrei), 429, "map-limit-reached");
        assertThat(jdbc.queryForObject("SELECT count FROM map_loads WHERE user_id = ?", Integer.class, andrei.id()))
                .isEqualTo(70);
    }

    @Test
    void theAllowanceSaysWhenItResets() throws Exception {
        JsonNode allowed = ok(load(andrei));
        Instant midnight = LocalDate.now(CLUJ).plusDays(1).atStartOfDay(CLUJ).toInstant();
        assertThat(Instant.parse(allowed.get("resetsAt").asString())).isEqualTo(midnight);
    }

    @Test
    void theCountStartsAgainTheNextDay() throws Exception {
        for (int i = 0; i < 70; i++) {
            ok(load(andrei));
        }
        assertProblem(load(andrei), 429, "map-limit-reached");

        // A day passes: today's count becomes yesterday's.
        jdbc.update("UPDATE map_loads SET day = day - 1 WHERE user_id = ?", andrei.id());

        assertThat(ok(load(andrei)).get("remaining").asInt()).isEqualTo(69);
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM map_loads WHERE user_id = ? AND day < ?",
                        Integer.class,
                        andrei.id(),
                        java.sql.Date.valueOf(LocalDate.now(CLUJ))))
                .as("earlier days are deleted")
                .isZero();
    }

    @Test
    void oneAccountsCountDoesNotTouchAnothers() throws Exception {
        for (int i = 0; i < 70; i++) {
            ok(load(andrei));
        }
        assertProblem(load(andrei), 429, "map-limit-reached");
        assertThat(ok(load(mara)).get("remaining").asInt()).isEqualTo(69);
    }

    @Test
    void withoutASessionItAnswers401() throws Exception {
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/me/map-loads"))
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.noBody())
                .build());
        assertThat(r.statusCode()).isEqualTo(401);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM map_loads", Integer.class))
                .isZero();
    }

    @Test
    void onlyThePersonTheDayAndTheCountAreKept() {
        assertThat(jdbc.queryForList(
                        "SELECT column_name FROM information_schema.columns WHERE table_name = 'map_loads'"
                                + " ORDER BY column_name",
                        String.class))
                .containsExactly("count", "day", "user_id");
    }
}
