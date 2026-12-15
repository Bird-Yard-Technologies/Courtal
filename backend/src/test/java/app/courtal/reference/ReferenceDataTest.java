package app.courtal.reference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.IntegrationTest;
import java.io.File;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** The reference data in the database matches kit/data/seed.json, and loading is idempotent. */
class ReferenceDataTest extends IntegrationTest {

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    JsonMapper json;

    @Autowired
    ReferenceDataLoader loader;

    /** The kit file itself, not the copy in the jar, so the test fails if the build stops copying it. */
    JsonNode seed() {
        return json.readTree(new File("../kit/data/seed.json"));
    }

    int count(String table) {
        return jdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class);
    }

    @Test
    void countsMatchTheSeed() {
        JsonNode seed = seed();
        int formats = 0;
        int formatPositions = 0;
        for (JsonNode sport : seed.get("SPORTS")) {
            formats += sport.get("fm").size();
            for (JsonNode format : sport.get("fm")) {
                formatPositions += format.get("p").size();
            }
        }
        int venueSports = 0;
        for (JsonNode venue : seed.get("VENUES")) {
            venueSports += venue.get("sports").size();
        }

        assertThat(count("sports")).isEqualTo(seed.get("SPORTS").size()).isEqualTo(5);
        assertThat(count("formats")).isEqualTo(formats).isEqualTo(10);
        assertThat(count("format_positions")).isEqualTo(formatPositions);
        assertThat(count("positions")).isEqualTo(seed.get("POSITIONS").size());
        assertThat(count("levels")).isEqualTo(seed.get("LEVELS").size()).isEqualTo(3);
        // The places (COURTAL-134) add every other city after the seed's, with sort_order 1000.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cities WHERE sort_order < 1000", Integer.class))
                .isEqualTo(seed.get("CITIES").size());
        assertThat(count("venues")).isEqualTo(seed.get("VENUES").size());
        assertThat(count("venue_sports")).isEqualTo(venueSports);
        assertThat(count("badges")).isEqualTo(seed.get("BADGES").size()).isEqualTo(6);
    }

    @Test
    void everyFormatsPositionsAddUpToItsTotal() {
        Integer football6v6 = jdbc.queryForObject(
                "SELECT sum(spots) FROM format_positions WHERE sport_id = 'football' AND format_id = '6v6'",
                Integer.class);
        assertThat(football6v6).isEqualTo(12);

        List<Map<String, Object>> formats = jdbc.queryForList("""
                SELECT f.sport_id, f.id, f.title_en, f.total_players, sum(fp.spots) AS spots
                FROM formats f JOIN format_positions fp ON fp.sport_id = f.sport_id AND fp.format_id = f.id
                GROUP BY f.sport_id, f.id, f.title_en, f.total_players
                """);
        assertThat(formats).hasSize(10);
        Pattern teams = Pattern.compile("(\\d+)v(\\d+)");
        for (Map<String, Object> f : formats) {
            int total = ((Number) f.get("total_players")).intValue();
            assertThat(((Number) f.get("spots")).intValue())
                    .as("positions of %s", f.get("title_en"))
                    .isEqualTo(total);
            Matcher m = teams.matcher((String) f.get("id"));
            int expected = m.matches()
                    ? Integer.parseInt(m.group(1)) + Integer.parseInt(m.group(2))
                    : switch ((String) f.get("id")) {
                        case "singles" -> 2;
                        case "doubles" -> 4;
                        default -> throw new AssertionError("Unknown format " + f.get("id"));
                    };
            assertThat(total).as("players in %s", f.get("title_en")).isEqualTo(expected);
        }
    }

    @Test
    void namesComeFromTheSeedInBothLanguages() {
        assertThat(jdbc.queryForMap("SELECT singular_ro, plural_ro, generic FROM positions WHERE id = 'def'"))
                .containsEntry("singular_ro", "fundaș")
                .containsEntry("plural_ro", "fundași")
                .containsEntry("generic", false);
        assertThat(jdbc.queryForObject("SELECT generic FROM positions WHERE id = 'player'", Boolean.class))
                .isTrue();
        assertThat(jdbc.queryForObject(
                        "SELECT title_ro FROM formats WHERE sport_id = 'football' AND id = '6v6'", String.class))
                .isEqualTo("Fotbal 6v6");
        assertThat(jdbc.queryForObject("SELECT name_ro FROM levels WHERE id = 'int'", String.class))
                .isEqualTo("mediu");
        assertThat(jdbc.queryForObject("SELECT default_format_id FROM sports WHERE id = 'football'", String.class))
                .isEqualTo("6v6");
        assertThat(jdbc.queryForList(
                        "SELECT sport_id FROM venue_sports WHERE venue_id = 'unirea' ORDER BY 1", String.class))
                .containsExactly("football", "tennis");
    }

    @Test
    void everyLabelHasARomanianValue() {
        // Decision D4: every text the app shows exists in Romanian too.
        Map<String, String> columns = Map.ofEntries(
                Map.entry("sports", "name_ro"),
                Map.entry("formats", "label_ro"),
                Map.entry("positions", "label_ro"),
                Map.entry("levels", "label_ro"),
                Map.entry("cities", "name_ro"),
                Map.entry("venues", "booking_how_ro"),
                Map.entry("badges", "title_ro"));
        columns.forEach((table, column) -> assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM " + table + " WHERE trim(" + column + ") = ''", Integer.class))
                .as("rows of %s with an empty %s", table, column)
                .isZero());

        assertThat(jdbc.queryForObject("SELECT name_ro FROM sports WHERE id = 'football'", String.class))
                .isEqualTo("Fotbal");
        assertThat(jdbc.queryForObject(
                        "SELECT label_ro FROM formats WHERE sport_id = 'tennis' AND id = 'singles'", String.class))
                .isEqualTo("Simplu");
        assertThat(jdbc.queryForObject("SELECT label_ro FROM positions WHERE id = 'gk'", String.class))
                .isEqualTo("Portar");
        assertThat(jdbc.queryForObject("SELECT label_ro FROM levels WHERE id = 'int'", String.class))
                .isEqualTo("Mediu");
        assertThat(jdbc.queryForObject("SELECT name_ro FROM cities WHERE id = 'buc'", String.class))
                .isEqualTo("București");
        assertThat(jdbc.queryForObject("SELECT booking_how_ro FROM venues WHERE id = 'faget'", String.class))
                .isEqualTo("La telefon");
        assertThat(jdbc.queryForObject("SELECT title_ro FROM badges WHERE id = 'first_game'", String.class))
                .isEqualTo("Primul meci");
    }

    @Test
    void everyLevelHasItsRangeFromTheSeed() {
        // D24: a game's level is a range of player levels on the 0 to 7 scale.
        for (JsonNode level : seed().get("LEVELS")) {
            Map<String, Object> row = jdbc.queryForMap(
                    "SELECT level_from, level_to FROM levels WHERE id = ?",
                    level.get("id").asString());
            assertThat((java.math.BigDecimal) row.get("level_from"))
                    .as("from of %s", level.get("id").asString())
                    .isEqualByComparingTo(level.get("from").decimalValue());
            assertThat((java.math.BigDecimal) row.get("level_to"))
                    .as("to of %s", level.get("id").asString())
                    .isEqualByComparingTo(level.get("to").decimalValue());
        }
        assertThat(jdbc.queryForMap("SELECT level_from, level_to FROM levels WHERE id = 'int'"))
                .containsEntry("level_from", new java.math.BigDecimal("2.0"))
                .containsEntry("level_to", new java.math.BigDecimal("5.0"));
    }

    @Test
    void venueDetailsComeFromTheSeed() {
        // COURTAL-85: the city, address, map location, booking page and phone of every venue.
        int located = 0;
        for (JsonNode venue : seed().get("VENUES")) {
            String id = venue.get("id").asString();
            Map<String, Object> row = jdbc.queryForMap(
                    "SELECT city_id, address, latitude, longitude, booking_url, phone FROM venues WHERE id = ?", id);
            assertThat(row.get("city_id"))
                    .as("city of %s", id)
                    .isEqualTo(venue.get("city").asString());
            assertThat(row.get("address")).as("address of %s", id).isEqualTo(textOrNull(venue, "addr"));
            assertThat(row.get("booking_url")).as("booking page of %s", id).isEqualTo(textOrNull(venue, "url"));
            assertThat(row.get("phone")).as("phone of %s", id).isEqualTo(textOrNull(venue, "phone"));
            if (venue.hasNonNull("lat")) {
                located++;
                assertThat((Double) row.get("latitude"))
                        .as("latitude of %s", id)
                        .isEqualTo(venue.get("lat").asDouble())
                        .as("latitude of %s is around Cluj-Napoca", id)
                        .isBetween(46.6, 46.95);
                assertThat((Double) row.get("longitude"))
                        .as("longitude of %s", id)
                        .isEqualTo(venue.get("lng").asDouble())
                        .as("longitude of %s is around Cluj-Napoca", id)
                        .isBetween(23.35, 23.9);
            } else {
                assertThat(row.get("latitude")).as("latitude of %s", id).isNull();
                assertThat(row.get("longitude")).as("longitude of %s", id).isNull();
            }
        }
        assertThat(located).as("venues with a map location").isPositive();
    }

    @Test
    void aVenueWithHalfALocationOrABrokenBookingPageStopsTheLoad() {
        assertThatThrownBy(() -> loaderWith(venue -> {
                            venue.put("lat", 46.77);
                            venue.remove("lng");
                        })
                        .load())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("'lat' or 'lng' but not both");
        assertThatThrownBy(() -> loaderWith(venue -> venue.put("url", "club.example.com/book"))
                        .load())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("'url' is not a web address");
        assertThatThrownBy(() -> loaderWith(venue -> venue.remove("city")).load())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("missing 'city'");

        assertThat(loader.load())
                .as("nothing of the broken seeds was kept")
                .isEqualTo(new ReferenceDataLoader.Result(0, 0));
    }

    /** A loader on the kit's seed with its first venue changed. */
    private ReferenceDataLoader loaderWith(Consumer<ObjectNode> change) {
        JsonNode seed = seed();
        change.accept((ObjectNode) seed.get("VENUES").get(0));
        return new ReferenceDataLoader(jdbc, json, new ByteArrayResource(json.writeValueAsBytes(seed)));
    }

    private static String textOrNull(JsonNode node, String field) {
        return node.hasNonNull(field) ? node.get(field).asString() : null;
    }

    @Test
    void runningTwiceChangesNothing() {
        assertThat(loader.load()).isEqualTo(new ReferenceDataLoader.Result(0, 0));
    }

    @Test
    void aChangedOrExtraRowIsPutBackAndOnlyThatCounts() {
        jdbc.update("UPDATE venues SET name = 'Old name' WHERE id = 'clujana'");
        jdbc.update("INSERT INTO venue_sports (venue_id, sport_id) VALUES ('clujana', 'padel')");

        ReferenceDataLoader.Result result = loader.load();

        assertThat(result.inserted()).isZero();
        assertThat(result.updated()).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT name FROM venues WHERE id = 'clujana'", String.class))
                .isEqualTo("Terenuri tenis Clujana");
        assertThat(jdbc.queryForList("SELECT sport_id FROM venue_sports WHERE venue_id = 'clujana'", String.class))
                .containsExactly("tennis");
        assertThat(loader.load()).isEqualTo(new ReferenceDataLoader.Result(0, 0));
    }

    @Test
    void sampleDataIsNotLoaded() {
        List<String> tables = jdbc.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'", String.class);
        assertThat(tables)
                .contains("sports", "formats", "format_positions", "positions", "levels", "cities", "venues")
                .contains("venue_sports", "badges")
                .noneMatch(t -> t.startsWith("sample"));
        // The feed's own tables hold only achievements people earn (COURTAL-95); SAMPLE_FEED's news and events are
        // unchecked placeholders and are never loaded.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM feed_items WHERE kind <> 'achievement'", Integer.class))
                .isZero();
    }
}
