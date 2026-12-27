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

    /** A venue only these tests know, so the seed's venues stay as the loader left them. */
    private static final String BARE = "test-bare-venue";

    private void aVenueWithNoDetails() {
        jdbc.update(
                "INSERT INTO venues (id, city_id, name, short_name, booking_method, booking_how, booking_how_ro)"
                        + " VALUES (?, 'cluj', 'Teren de probă', 'Probă', 'phone', 'By phone', 'La telefon')",
                BARE);
        jdbc.update("INSERT INTO venue_sports (venue_id, sport_id) VALUES (?, 'tennis')", BARE);
    }

    @AfterEach
    void removeTheBareVenue() {
        jdbc.update("DELETE FROM venues WHERE id = ?", BARE);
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
        assertThat(football.get("total").asInt())
                .as("total counts every match, for \"{n} venues in {city}\"")
                .isEqualTo(football.get("items").size());
        assertThat(ids(ok(call(andrei.token(), "GET", "/api/v1/venues?sportId=all", null))))
                .isEqualTo(all);

        assertThat(ok(call(andrei.token(), "GET", "/api/v1/venues?cityId=buc", null))
                        .get("items"))
                .as("no venues collected outside Cluj-Napoca yet")
                .isEmpty();
    }

    @Test
    void theNearestComeFirstOnlyWhenThePlayersLocationIsSaved() throws Exception {
        aVenueWithNoDetails();
        Person andrei = person("andrei", "en");
        String byDistance = "/api/v1/venues?sportId=tennis&sort=distance";
        JsonNode byName = ok(call(andrei.token(), "GET", "/api/v1/venues?sportId=tennis", null));
        JsonNode unknown = ok(call(andrei.token(), "GET", byDistance, null));
        assertThat(ids(unknown)).isEqualTo(ids(byName));
        assertThat(unknown.get("items"))
                .allSatisfy(v -> assertThat(v.get("distanceKm").isNull()).isTrue());

        jdbc.update(
                "UPDATE users SET place_id = 'cluj', location_lat = 46.789972, location_lng = 23.611365 WHERE id = ?",
                andrei.id());
        JsonNode near = ok(call(andrei.token(), "GET", byDistance, null)).get("items");
        List<Double> distances = new ArrayList<>();
        near.forEach(v -> {
            if (!v.get("distanceKm").isNull()) {
                distances.add(v.get("distanceKm").asDouble());
            }
        });
        assertThat(near.get(0).get("id").asString()).isEqualTo("clujana");
        assertThat(distances).isSorted().hasSizeGreaterThan(1).startsWith(0.0);
        assertThat(near.get(near.size() - 1).get("distanceKm").isNull())
                .as("a venue with no location comes last")
                .isTrue();
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/venues?sportId=tennis", null))
                        .get("items"))
                .allSatisfy(v -> assertThat(v.get("distanceKm").isNull()).isTrue());
    }

    @Test
    void theCityDefaultsToThePlayersOwnAndAllMeansTheWholeCountry() throws Exception {
        Person andrei = person("andrei", "en");
        List<String> cluj = ids(ok(call(andrei.token(), "GET", "/api/v1/venues", null)));
        jdbc.update(
                "INSERT INTO venues (id, city_id, name, short_name, booking_method, booking_how, booking_how_ro)"
                        + " VALUES (?, 'bv', 'Teren de probă Brașov', 'Probă', 'phone', 'By phone', 'La telefon')",
                BARE);

        jdbc.update("UPDATE users SET city_id = 'bv' WHERE id = ?", andrei.id());
        assertThat(ids(ok(call(andrei.token(), "GET", "/api/v1/venues", null))))
                .as("left out, the city is the player's own")
                .containsExactly(BARE);

        JsonNode country = ok(call(andrei.token(), "GET", "/api/v1/venues?cityId=all", null));
        assertThat(ids(country)).containsAll(cluj).contains(BARE);
        assertThat(country.get("nextCursor").isNull())
                .as("one page until COURTAL-138")
                .isTrue();
        assertThat(ids(ok(call(andrei.token(), "GET", "/api/v1/venues?cityId=all&q=brasov", null))))
                .containsExactly(BARE);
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
        assertThat(ids(ok(call(andrei.token(), "GET", "/api/v1/venues?q=ciprian%20porumb", null))))
                .containsExactly("porumb");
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
        aVenueWithNoDetails();
        JsonNode v = ok(call(andrei.token(), "GET", "/api/v1/venues/" + BARE, null));
        assertThat(v.get("name").asString()).isEqualTo("Teren de probă");
        assertThat(v.get("shortName").asString()).isEqualTo("Probă");
        assertThat(v.get("cityId").asString()).isEqualTo("cluj");
        assertThat(v.get("bookingMethod").asString()).isEqualTo("phone");
        assertThat(v.get("bookingNote").asString()).isEqualTo("By phone");
        for (String field :
                List.of("place", "address", "location", "locationSource", "distanceKm", "bookingUrl", "phone")) {
            assertThat(v.has(field)).as(field).isTrue();
            assertThat(v.get(field).isNull()).as(field).isTrue();
        }
        assertThat(v.get("photos")).isEmpty();

        assertProblem(call(andrei.token(), "GET", "/api/v1/venues/nowhere", null), 404, "venue-not-found");
    }

    @Test
    void knownDetailsAndTheRomanianBookingNoteAreReturned() throws Exception {
        Person mara = person("mara", "ro");
        aVenueWithNoDetails();
        jdbc.update(
                "UPDATE venues SET latitude = 46.7712, longitude = 23.6236, booking_url = 'https://example.com/book',"
                        + " phone = '0264 000 000', photos = ARRAY['https://example.com/1.jpg'] WHERE id = ?",
                BARE);

        JsonNode v = ok(call(mara.token(), "GET", "/api/v1/venues/" + BARE, null));
        assertThat(v.get("bookingNote").asString()).isEqualTo("La telefon");
        assertThat(v.get("location").get("lat").asDouble()).isEqualTo(46.7712);
        assertThat(v.get("location").get("lng").asDouble()).isEqualTo(23.6236);
        assertThat(v.get("locationSource").asString())
                .as("seed locations are from OpenStreetMap")
                .isEqualTo("openstreetmap");
        assertThat(v.get("bookingUrl").asString()).isEqualTo("https://example.com/book");
        assertThat(v.get("phone").asString()).isEqualTo("0264 000 000");
        assertThat(v.get("photos").get(0).asString()).isEqualTo("https://example.com/1.jpg");
    }

    @Test
    void thePinsOfTheVenueMapAreNotBuiltYet() throws Exception {
        Person andrei = person("andrei", "en");
        assertProblem(
                call(andrei.token(), "GET", "/api/v1/venue-pins?south=46.7&west=23.5&north=46.8&east=23.7", null),
                501,
                "not-implemented");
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
