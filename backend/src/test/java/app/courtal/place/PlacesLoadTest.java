package app.courtal.place;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.IntegrationTest;
import java.time.OffsetDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/** The places (COURTAL-134, decision D5) are loaded at start, each with its city, and the seed's cities still work. */
class PlacesLoadTest extends IntegrationTest {

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    PlaceLoader loader;

    @Autowired
    PlaceLocator locator;

    private String cityOf(String placeId) {
        return jdbc.queryForObject("SELECT city_id FROM places WHERE id = ?", String.class, placeId);
    }

    @Test
    void everyTownAndCommuneIsLoadedWithABoundary() {
        int places = jdbc.queryForObject("SELECT count(*) FROM places", Integer.class);
        assertThat(places).isBetween(3150, 3200).isEqualTo(locator.size());
        assertThat(jdbc.queryForList("SELECT DISTINCT kind FROM places", String.class))
                .containsExactlyInAnyOrder("municipality", "town", "commune");
        assertThat(jdbc.queryForObject("SELECT count(DISTINCT county_code) FROM places", Integer.class))
                .as("41 counties and Bucharest")
                .isEqualTo(42);
    }

    @Test
    void metropolitanAreasAndIlfovJoinTheirCity() {
        assertThat(cityOf("cluj")).isEqualTo("cluj");
        assertThat(cityOf("floresti-cj")).isEqualTo("cluj");
        assertThat(cityOf("apahida-cj")).isEqualTo("cluj");
        assertThat(cityOf("buc")).isEqualTo("buc");
        assertThat(cityOf("voluntari-if")).isEqualTo("buc");
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM places WHERE county_code = 'IF' AND city_id <> 'buc'", Integer.class))
                .as("every place in Ilfov belongs to Bucharest")
                .isZero();
    }

    @Test
    void aPlaceOutsideAnyMetropolitanAreaIsItsOwnCity() {
        // Every place whose city is itself has its own row in cities.
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM places p LEFT JOIN cities c ON c.id = p.id"
                                + " WHERE p.city_id = p.id AND c.id IS NULL",
                        Integer.class))
                .isZero();
        String alone = jdbc.queryForObject(
                "SELECT id FROM places WHERE kind = 'commune' AND city_id = id ORDER BY id LIMIT 1", String.class);
        assertThat(jdbc.queryForObject("SELECT name_ro FROM cities WHERE id = ?", String.class, alone))
                .isEqualTo(jdbc.queryForObject("SELECT name FROM places WHERE id = ?", String.class, alone));
    }

    @Test
    void theSeedsCitiesKeepTheirIdsAndNames() {
        assertThat(jdbc.queryForObject("SELECT name_en FROM cities WHERE id = 'buc'", String.class))
                .isEqualTo("Bucharest");
        assertThat(jdbc.queryForObject("SELECT name FROM places WHERE id = 'buc'", String.class))
                .isEqualTo("București");
        assertThat(jdbc.queryForList(
                        "SELECT id FROM places WHERE id IN ('cluj', 'buc', 'bv', 'tm', 'iasi', 'bm')", String.class))
                .hasSize(6);
    }

    @Test
    void loadingTheSameFileAgainDoesNothing() {
        OffsetDateTime before =
                jdbc.queryForObject("SELECT loaded_at FROM place_data WHERE only_row", OffsetDateTime.class);
        int places = loader.load();
        assertThat(places).isEqualTo(locator.size());
        assertThat(jdbc.queryForObject("SELECT loaded_at FROM place_data WHERE only_row", OffsetDateTime.class))
                .isEqualTo(before);
    }

    @Test
    void aMalformedFileIsRefused() {
        String header = "id,name,kind,county,county_code,city_id,lat,lng,siruta,osm_relation\n";
        assertThat(PlaceLoader.parse(header + "x-cj,X,commune,Cluj,CJ,x-cj,46.7,23.5,,1\n"))
                .extracting(PlaceLoader.Row::id)
                .isEqualTo(List.of("x-cj"));
        assertThatThrownBy(() -> PlaceLoader.parse("id,name\n")).hasMessageContaining("header");
        assertThatThrownBy(() -> PlaceLoader.parse(header + "x-cj,X,commune,Cluj,CJ,nowhere,46.7,23.5,,1\n"))
                .hasMessageContaining("is not a place");
        assertThatThrownBy(() -> PlaceLoader.parse(header
                        + "x-cj,X,commune,Cluj,CJ,x-cj,46.7,23.5,,1\nx-cj,X,commune,Cluj,CJ,x-cj,46.7,23.5,,1\n"))
                .hasMessageContaining("twice");
    }
}
