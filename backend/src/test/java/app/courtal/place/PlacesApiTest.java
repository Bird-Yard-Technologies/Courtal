package app.courtal.place;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import app.courtal.game.GameTestSupport;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * The place search, the place of a location, one place, and my place (COURTAL-136, decision D5): the location my place
 * came from is mine alone, and a player in a commune of a metropolitan area plays in its city (D7).
 */
class PlacesApiTest extends GameTestSupport {

    /** In Florești, a commune in Cluj-Napoca's metropolitan area. */
    private static final Map<String, Double> FLORESTI = Map.of("lat", 46.738791, "lng", 23.500972);

    /** Paris: not in Romania. */
    private static final Map<String, Double> PARIS = Map.of("lat", 48.8566, "lng", 2.3522);

    private static List<String> ids(JsonNode list) {
        List<String> ids = new ArrayList<>();
        list.get("items").forEach(i -> ids.add(i.get("id").asString()));
        return ids;
    }

    private static List<String> kinds(JsonNode list) {
        List<String> kinds = new ArrayList<>();
        list.get("items").forEach(i -> kinds.add(i.get("kind").asString()));
        return kinds;
    }

    private JsonNode search(Person who, String query) throws Exception {
        return ok(call(who.token(), "GET", "/api/v1/places?" + query, null));
    }

    @Test
    void theSearchIgnoresCaseAndAccents() throws Exception {
        Person andrei = person("andrei", "en");

        JsonNode brasov = search(andrei, "q=brasov");
        assertThat(ids(brasov)).first().isEqualTo("bv");
        JsonNode bv = brasov.get("items").get(0);
        assertThat(bv.get("name").asString()).isEqualTo("Brașov");
        assertThat(bv.get("kind").asString()).isEqualTo("municipality");
        assertThat(bv.get("county").asString()).isEqualTo("Brașov");
        assertThat(bv.get("cityId").asString()).isEqualTo("bv");
        assertThat(bv.get("cityName").asString()).isEqualTo("Brașov");
        assertThat(bv.get("centre").get("lat").asDouble()).isCloseTo(45.65, within(0.05));
        assertThat(bv.get("centre").get("lng").asDouble()).isCloseTo(25.6, within(0.05));

        assertThat(ids(search(andrei, "q=BRA%C8%98OV")))
                .first()
                .as("upper case, comma below")
                .isEqualTo("bv");
        assertThat(ids(search(andrei, "q=bra%C5%9Fov")))
                .first()
                .as("s with cedilla")
                .isEqualTo("bv");
        assertThat(ids(search(andrei, "q=cluj%20napoca"))).containsExactly("cluj");
        assertThat(search(andrei, "q=qqzz").get("items")).isEmpty();
    }

    @Test
    void theSearchPutsNamesThatStartWithItFirstThenTownsBeforeCommunes() throws Exception {
        Person andrei = person("andrei", "en");

        // Baia Mare (municipality), the towns Baia de Aramă, Baia de Arieș and Baia Sprie, then the communes.
        JsonNode baia = search(andrei, "q=baia");
        List<String> ids = ids(baia);
        assertThat(ids).first().isEqualTo("bm");
        assertThat(ids).containsSubsequence("bm", "baia-sprie-mm", "baia-sv");
        List<String> kinds = kinds(baia);
        int firstCommune = kinds.indexOf("commune");
        assertThat(firstCommune).isPositive();
        assertThat(kinds.subList(firstCommune, kinds.size())).containsOnly("commune");

        // Florești in three counties, each with its county and city.
        JsonNode flor = search(andrei, "q=flor");
        assertThat(ids(flor)).startsWith("floresti-cj", "floresti-mh", "floresti-ph");
        JsonNode floresti = flor.get("items").get(0);
        assertThat(floresti.get("name").asString()).isEqualTo("Florești");
        assertThat(floresti.get("county").asString()).isEqualTo("Cluj");
        assertThat(floresti.get("cityId").asString()).isEqualTo("cluj");
        assertThat(floresti.get("cityName").asString()).isEqualTo("Cluj-Napoca");

        // A name that only contains the search comes after those that start with it.
        assertThat(ids(flor)).endsWith("malu-cu-flori-db");
    }

    @Test
    void theSearchHasALimit() throws Exception {
        Person andrei = person("andrei", "en");
        assertThat(search(andrei, "q=baia&limit=2").get("items")).hasSize(2);
    }

    @Test
    void cityNamesAreInMyLanguage() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/places/voluntari-if", null))
                        .get("cityName")
                        .asString())
                .isEqualTo("Bucharest");
        assertThat(ok(call(mara.token(), "GET", "/api/v1/places/voluntari-if", null))
                        .get("cityName")
                        .asString())
                .isEqualTo("București");
    }

    @Test
    void aShortOrTooLongSearchIsAValidationProblem() throws Exception {
        Person andrei = person("andrei", "en");
        assertProblem(call(andrei.token(), "GET", "/api/v1/places?q=b", null), 400, "validation");
        assertProblem(call(andrei.token(), "GET", "/api/v1/places?q=%20%20", null), 400, "validation");
        assertProblem(call(andrei.token(), "GET", "/api/v1/places?q=baia&limit=21", null), 400, "validation");
        assertProblem(call(andrei.token(), "GET", "/api/v1/places?q=baia&limit=0", null), 400, "validation");
        assertThat(call(andrei.token(), "GET", "/api/v1/places", null).statusCode())
                .isEqualTo(400);
    }

    @Test
    void findsThePlaceOfALocation() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode place = ok(call(andrei.token(), "POST", "/api/v1/places/locate", FLORESTI));
        assertThat(place.get("id").asString()).isEqualTo("floresti-cj");
        assertThat(place.get("name").asString()).isEqualTo("Florești");
        assertThat(place.get("kind").asString()).isEqualTo("commune");
        assertThat(place.get("cityId").asString()).isEqualTo("cluj");
        assertThat(place.get("cityName").asString()).isEqualTo("Cluj-Napoca");

        // Nothing is kept.
        JsonNode me = ok(call(andrei.token(), "GET", "/api/v1/me", null));
        assertThat(me.get("place").isNull()).isTrue();
        assertThat(me.get("location").isNull()).isTrue();

        assertProblem(call(andrei.token(), "POST", "/api/v1/places/locate", PARIS), 404, "place-not-found");
        assertProblem(call(andrei.token(), "POST", "/api/v1/places/locate", Map.of("lat", 46.7)), 400, "validation");
        assertProblem(
                call(andrei.token(), "POST", "/api/v1/places/locate", Map.of("lat", 91.0, "lng", 23.5)),
                400,
                "validation");
    }

    @Test
    void getsOnePlace() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode floresti = ok(call(andrei.token(), "GET", "/api/v1/places/floresti-cj", null));
        assertThat(floresti.get("id").asString()).isEqualTo("floresti-cj");
        assertThat(floresti.get("cityId").asString()).isEqualTo("cluj");
        assertThat(floresti.get("cityName").asString()).isEqualTo("Cluj-Napoca");

        // Every city id is a place id.
        JsonNode cluj = ok(call(andrei.token(), "GET", "/api/v1/places/cluj", null));
        assertThat(cluj.get("name").asString()).isEqualTo("Cluj-Napoca");
        assertThat(cluj.get("kind").asString()).isEqualTo("municipality");

        assertProblem(call(andrei.token(), "GET", "/api/v1/places/atlantis", null), 404, "place-not-found");
    }

    @Test
    void myPlaceStartsEmpty() throws Exception {
        Person andrei = person("andrei", "en");
        JsonNode me = ok(call(andrei.token(), "GET", "/api/v1/me", null));
        assertThat(me.get("cityId").asString()).isEqualTo("cluj");
        assertThat(me.get("place").isNull()).isTrue();
        assertThat(me.get("location").isNull()).isTrue();
    }

    @Test
    void setsMyPlaceFromMyLocationThenFromTheSearch() throws Exception {
        Person andrei = person("andrei", "en");

        JsonNode located = ok(call(andrei.token(), "PUT", "/api/v1/me/place", Map.of("location", FLORESTI)));
        assertThat(located.get("cityId").asString()).isEqualTo("cluj");
        assertThat(located.get("place").get("id").asString()).isEqualTo("floresti-cj");
        assertThat(located.get("place").get("name").asString()).isEqualTo("Florești");
        assertThat(located.get("place").get("county").asString()).isEqualTo("Cluj");
        assertThat(located.get("place").get("cityName").asString()).isEqualTo("Cluj-Napoca");
        assertThat(located.get("location").get("lat").asDouble()).isEqualTo(46.738791);
        assertThat(located.get("location").get("lng").asDouble()).isEqualTo(23.500972);
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/me", null)).get("location"))
                .isEqualTo(located.get("location"));

        JsonNode picked = ok(call(andrei.token(), "PUT", "/api/v1/me/place", Map.of("placeId", "bv")));
        assertThat(picked.get("cityId").asString()).isEqualTo("bv");
        assertThat(picked.get("place").get("id").asString()).isEqualTo("bv");
        assertThat(picked.get("location").isNull())
                .as("the saved location is deleted")
                .isTrue();
        JsonNode me = ok(call(andrei.token(), "GET", "/api/v1/me", null));
        assertThat(me.get("place").get("id").asString()).isEqualTo("bv");
        assertThat(me.get("location").isNull()).isTrue();
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM users WHERE id = ? AND (location_lat IS NOT NULL OR location_lng IS NOT NULL)",
                        Integer.class,
                        andrei.id()))
                .isZero();

        // A commune of Ilfov belongs to Bucharest.
        JsonNode voluntari = ok(call(andrei.token(), "PUT", "/api/v1/me/place", Map.of("placeId", "voluntari-if")));
        assertThat(voluntari.get("cityId").asString()).isEqualTo("buc");
        assertThat(voluntari.get("place").get("cityName").asString()).isEqualTo("Bucharest");
    }

    @Test
    void settingMyPlaceNeedsExactlyOneOfLocationAndPlace() throws Exception {
        Person andrei = person("andrei", "en");
        assertProblem(call(andrei.token(), "PUT", "/api/v1/me/place", Map.of()), 400, "validation");
        assertProblem(
                call(andrei.token(), "PUT", "/api/v1/me/place", Map.of("location", FLORESTI, "placeId", "bv")),
                400,
                "validation");
        assertProblem(
                call(andrei.token(), "PUT", "/api/v1/me/place", Map.of("location", Map.of("lat", 46.7))),
                400,
                "validation");
        assertProblem(
                call(andrei.token(), "PUT", "/api/v1/me/place", Map.of("placeId", "atlantis")), 404, "place-not-found");
        assertProblem(
                call(andrei.token(), "PUT", "/api/v1/me/place", Map.of("location", PARIS)), 404, "place-not-found");

        JsonNode me = ok(call(andrei.token(), "GET", "/api/v1/me", null));
        assertThat(me.get("cityId").asString()).as("nothing changed").isEqualTo("cluj");
        assertThat(me.get("place").isNull()).isTrue();
    }

    @Test
    void theOldCityFieldSetsThePlaceToTheCityAndDeletesTheLocation() throws Exception {
        Person andrei = person("andrei", "en");
        ok(call(andrei.token(), "PUT", "/api/v1/me/place", Map.of("location", FLORESTI)));

        JsonNode me = ok(call(andrei.token(), "PATCH", "/api/v1/me", Map.of("cityId", "tm")));
        assertThat(me.get("cityId").asString()).isEqualTo("tm");
        assertThat(me.get("place").get("id").asString()).isEqualTo("tm");
        assertThat(me.get("location").isNull()).isTrue();
    }

    @Test
    void myLocationIsDeletedWithMyAccount() throws Exception {
        Person andrei = person("andrei", "en");
        ok(call(andrei.token(), "PUT", "/api/v1/me/place", Map.of("location", FLORESTI)));
        assertThat(call(andrei.token(), "DELETE", "/api/v1/me?confirm=true", null)
                        .statusCode())
                .isEqualTo(204);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE id = ?", Integer.class, andrei.id()))
                .isZero();
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM users WHERE location_lat = 46.738791 AND location_lng = 23.500972",
                        Integer.class))
                .isZero();
    }

    @Test
    void aPlayerInFlorestiSeesTheOpenGamesOfClujNapoca() throws Exception {
        Person andrei = person("andrei", "en");
        Person ioana = person("ioana", "en");
        Person radu = person("radu", "en");
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));

        ok(call(ioana.token(), "PUT", "/api/v1/me/place", Map.of("location", FLORESTI)));
        JsonNode open = ok(call(ioana.token(), "GET", "/api/v1/open-games", null));
        assertThat(open.findValuesAsString("id")).contains(game.get("id").asString());

        // Someone in Brașov plays in Brașov.
        ok(call(radu.token(), "PUT", "/api/v1/me/place", Map.of("placeId", "bv")));
        assertThat(ok(call(radu.token(), "GET", "/api/v1/open-games", null)).get("items"))
                .isEmpty();
    }

    @Test
    void noOtherPlayerEverSeesMyLocation() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        ok(call(mara.token(), "PUT", "/api/v1/me/place", Map.of("location", FLORESTI)));

        JsonNode friends = create(andrei, football(tomorrow, "20:00", false));
        ok(joinByLink(mara, friends, "mid"));
        JsonNode hers = create(mara, football(tomorrow, "21:00", true, "def"));
        String chatId = ok(call(
                        andrei.token(),
                        "GET",
                        "/api/v1/games/" + friends.get("id").asString() + "/chat",
                        null))
                .get("id")
                .asString();
        ok(call(
                mara.token(),
                "POST",
                "/api/v1/chats/" + chatId + "/messages",
                json.createObjectNode().put("text", "Ajung la 19:50.")));

        JsonNode profile = ok(call(andrei.token(), "GET", "/api/v1/players/" + mara.id() + "?sportId=football", null));
        assertThat(profile.has("location")).isFalse();
        assertThat(profile.has("place")).isFalse();
        JsonNode openGames = ok(call(andrei.token(), "GET", "/api/v1/open-games", null));
        assertThat(openGames.findValuesAsString("id")).contains(hers.get("id").asString());

        List<String> seenByAndrei = List.of(
                profile.toString(),
                ok(detail(andrei, friends)).toString(),
                ok(detail(andrei, hers)).toString(),
                ok(call(
                                andrei.token(),
                                "GET",
                                "/api/v1/games/" + friends.get("id").asString(),
                                null))
                        .toString(),
                openGames.toString(),
                ok(call(andrei.token(), "GET", "/api/v1/chats/" + chatId + "/messages", null))
                        .toString(),
                ok(call(andrei.token(), "GET", "/api/v1/chats", null)).toString(),
                ok(call(andrei.token(), "GET", "/api/v1/feed", null)).toString(),
                ok(call(andrei.token(), "GET", "/api/v1/me/played-with", null)).toString(),
                ok(get("/api/v1/public/invites/" + friends.get("code").asString()))
                        .toString());
        for (String body : seenByAndrei) {
            assertThat(body).doesNotContain("46.738791").doesNotContain("23.500972");
        }
    }
}
