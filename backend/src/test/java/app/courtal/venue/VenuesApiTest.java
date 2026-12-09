package app.courtal.venue;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** The venues API: filtering by city and sport, accent-insensitive search, and venues with missing details. */
class VenuesApiTest extends GameTestSupport {

    @AfterEach
    void forgetDetails() {
        jdbc.update("UPDATE venues SET latitude = NULL, longitude = NULL, booking_url = NULL, phone = NULL,"
                + " photos = '{}' WHERE id = 'clujana'");
    }

    @Test
    void listsTheCitysVenuesByNameAndFiltersBySport() throws Exception {
        Person andrei = person("andrei", "en");

        List<String> all = ids(ok(call(andrei.token(), "GET", "/api/v1/venues", null)));
        Integer inSeed = jdbc.queryForObject("SELECT count(*) FROM venues WHERE city_id = 'cluj'", Integer.class);
        assertThat(all).hasSize(inSeed).contains("clujana", "faget");
        List<String> names = new ArrayList<>();
        ok(call(andrei.token(), "GET", "/api/v1/venues", null))
                .get("items")
                .forEach(v -> names.add(v.get("name").asString()));
        assertThat(names).isSorted();

        JsonNode football = ok(call(andrei.token(), "GET", "/api/v1/venues?cityId=cluj&sportId=football", null));
        assertThat(football.get("items"))
                .isNotEmpty()
                .allSatisfy(v -> assertThat(v.get("sportIds").toString()).contains("\"football\""));
        assertThat(ids(football)).contains("faget").doesNotContain("clujana");
        assertThat(ids(ok(call(andrei.token(), "GET", "/api/v1/venues?sportId=all", null))))
                .isEqualTo(all);

        assertThat(ok(call(andrei.token(), "GET", "/api/v1/venues?cityId=buc", null))
                        .get("items"))
                .as("no venues collected outside Cluj-Napoca yet")
                .isEmpty();
    }

    @Test
    void searchIgnoresCaseAndAccents() throws Exception {
        Person andrei = person("andrei", "en");
        for (String q : List.of("faget", "FĂGET", "  făget ", "sport  ARENA")) {
            String query = URLEncoder.encode(q, StandardCharsets.UTF_8);
            assertThat(ids(ok(call(andrei.token(), "GET", "/api/v1/venues?q=" + query, null))))
                    .as(q)
                    .contains("faget");
        }
        assertThat(ids(ok(call(andrei.token(), "GET", "/api/v1/venues?q=clujana", null))))
                .containsExactly("clujana");
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/venues?q=nowhere", null))
                        .get("items"))
                .isEmpty();
        assertThat(ids(ok(call(andrei.token(), "GET", "/api/v1/venues?q=%20%20", null))))
                .as("blank is no search")
                .hasSizeGreaterThan(1);
    }

    @Test
    void aVenueWithMissingDetailsHasNullsAndNoPhotos() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode v = ok(call(andrei.token(), "GET", "/api/v1/venues/clujana", null));
        assertThat(v.get("name").asString()).isEqualTo("Terenuri tenis Clujana");
        assertThat(v.get("shortName").asString()).isEqualTo("Clujana");
        assertThat(v.get("cityId").asString()).isEqualTo("cluj");
        assertThat(v.get("bookingMethod").asString()).isEqualTo("online");
        assertThat(v.get("bookingNote").asString()).isEqualTo("Online, card payment");
        for (String field : List.of("address", "location", "bookingUrl", "phone")) {
            assertThat(v.has(field)).as(field).isTrue();
            assertThat(v.get(field).isNull()).as(field).isTrue();
        }
        assertThat(v.get("photos")).isEmpty();

        assertProblem(call(andrei.token(), "GET", "/api/v1/venues/nowhere", null), 404, "venue-not-found");
    }

    @Test
    void knownDetailsAndTheRomanianBookingNoteAreReturned() throws Exception {
        Person mara = person("mara", "ro");
        jdbc.update(
                "UPDATE venues SET latitude = 46.7712, longitude = 23.6236, booking_url = 'https://example.com/book',"
                        + " phone = '0264 000 000', photos = ARRAY['https://example.com/1.jpg'] WHERE id = 'clujana'");

        JsonNode v = ok(call(mara.token(), "GET", "/api/v1/venues/clujana", null));
        assertThat(v.get("bookingNote").asString()).isEqualTo("Online, plata cu cardul");
        assertThat(v.get("location").get("lat").asDouble()).isEqualTo(46.7712);
        assertThat(v.get("location").get("lng").asDouble()).isEqualTo(23.6236);
        assertThat(v.get("bookingUrl").asString()).isEqualTo("https://example.com/book");
        assertThat(v.get("phone").asString()).isEqualTo("0264 000 000");
        assertThat(v.get("photos").get(0).asString()).isEqualTo("https://example.com/1.jpg");
    }

    @Test
    void foldingDropsAccentsCaseAndExtraSpaces() {
        assertThat(Venues.fold("  Baza   Sportivă Unirea ")).isEqualTo("baza sportiva unirea");
        assertThat(Venues.fold("Ștefan Țară Î Â")).isEqualTo("stefan tara i a");
        assertThat(Venues.fold(null)).isEmpty();
    }

    private static List<String> ids(JsonNode list) {
        List<String> ids = new ArrayList<>();
        list.get("items").forEach(v -> ids.add(v.get("id").asString()));
        return ids;
    }
}
