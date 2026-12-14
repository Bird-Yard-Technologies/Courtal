package app.courtal.reference;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Loads the reference data (sports, formats, positions, levels, cities, venues, badges) from the build kit's
 * {@code seed.json} into the database.
 *
 * <ul>
 *   <li>Rows are inserted, or updated only when a value changed, so running it twice changes nothing.
 *   <li>Rows that disappeared from the seed are kept, because games may point at them; the loader logs them.
 *   <li>Sample keys ({@code SAMPLE_*}) are never loaded.
 * </ul>
 */
@Service
public class ReferenceDataLoader {

    private static final Logger log = LoggerFactory.getLogger(ReferenceDataLoader.class);

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final Resource seed;

    public ReferenceDataLoader(
            JdbcTemplate jdbc, JsonMapper json, @Value("${courtal.reference-data.seed}") Resource seed) {
        this.jdbc = jdbc;
        this.json = json;
        this.seed = seed;
    }

    /** What one run changed. */
    public record Result(int inserted, int updated) {
        boolean unchanged() {
            return inserted == 0 && updated == 0;
        }
    }

    @Transactional
    public Result load() {
        // Two backends starting at once must not load in parallel.
        jdbc.queryForObject("SELECT pg_advisory_xact_lock(hashtext('courtal-reference-data'))", Object.class);
        JsonNode root = readSeed();
        Counter counter = new Counter();

        loadPositions(root.get("POSITIONS"), counter);
        loadSports(root.get("SPORTS"), root.get("DEFAULT_FORMAT"), root.get("SPORT_EMOJI"), counter);
        loadLevels(root.get("LEVELS"), counter);
        loadCities(root.get("CITIES"), counter);
        loadVenues(root.get("VENUES"), counter);
        loadBadges(root.get("BADGES"), counter);

        Result result = new Result(counter.inserted, counter.updated);
        if (result.unchanged()) {
            log.info("Reference data is up to date");
        } else {
            log.info("Reference data loaded: {} rows inserted, {} rows updated", result.inserted(), result.updated());
        }
        return result;
    }

    private JsonNode readSeed() {
        try (InputStream in = seed.getInputStream()) {
            return json.readTree(in);
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read the reference data from " + seed, e);
        }
    }

    private void loadPositions(JsonNode positions, Counter counter) {
        Set<String> ids = new HashSet<>();
        for (Map.Entry<String, JsonNode> e : positions.properties()) {
            JsonNode p = e.getValue();
            ids.add(e.getKey());
            counter.add(upsert(
                    "positions",
                    List.of("id"),
                    row(
                            "id", e.getKey(),
                            "label_en", text(p, "en"),
                            "label_ro", text(p, "rl"),
                            "singular_en", text(p, "s"),
                            "plural_en", text(p, "pl"),
                            "singular_ro", text(p, "ro"),
                            "plural_ro", text(p, "rp"),
                            "generic", p.path("g").asInt(0) == 1)));
        }
        warnAboutRemoved("positions", "id", ids);
    }

    private void loadSports(JsonNode sports, JsonNode defaultFormats, JsonNode emoji, Counter counter) {
        Set<String> sportIds = new HashSet<>();
        int sportOrder = 0;
        for (JsonNode sport : sports) {
            String sportId = text(sport, "id");
            sportIds.add(sportId);
            counter.add(upsert(
                    "sports",
                    List.of("id"),
                    row(
                            "id", sportId,
                            "name_en", text(sport, "en"),
                            "name_ro", text(sport, "ro"),
                            "emoji", emoji.path(sportId).asString(""),
                            "default_format_id", text(defaultFormats, sportId),
                            "sort_order", sportOrder++)));

            int formatOrder = 0;
            for (JsonNode format : sport.get("fm")) {
                String formatId = text(format, "id");
                int total = 0;
                for (JsonNode p : format.get("p")) {
                    total += p.get(1).asInt();
                }
                counter.add(upsert(
                        "formats",
                        List.of("sport_id", "id"),
                        row(
                                "sport_id",
                                sportId,
                                "id",
                                formatId,
                                "label_en",
                                text(format, "en"),
                                "label_ro",
                                text(format, "ro"),
                                "title_en",
                                text(format, "t"),
                                "title_ro",
                                text(format, "r"),
                                "total_players",
                                total,
                                "sort_order",
                                formatOrder++)));

                List<String> positionIds = new ArrayList<>();
                int positionOrder = 0;
                for (JsonNode p : format.get("p")) {
                    String positionId = p.get(0).asString();
                    positionIds.add(positionId);
                    counter.add(upsert(
                            "format_positions",
                            List.of("sport_id", "format_id", "position_id"),
                            row(
                                    "sport_id", sportId,
                                    "format_id", formatId,
                                    "position_id", positionId,
                                    "spots", p.get(1).asInt(),
                                    "sort_order", positionOrder++)));
                }
                counter.updated += jdbc.update(
                        "DELETE FROM format_positions WHERE sport_id = ? AND format_id = ? AND position_id <> ALL (?)",
                        sportId,
                        formatId,
                        positionIds.toArray(String[]::new));
            }
        }
        warnAboutRemoved("sports", "id", sportIds);
    }

    private void loadLevels(JsonNode levels, Counter counter) {
        int order = 0;
        for (JsonNode level : levels) {
            counter.add(upsert(
                    "levels",
                    List.of("id"),
                    row(
                            "id", text(level, "id"),
                            "name_en", text(level, "en"),
                            "name_ro", text(level, "ro"),
                            "label_ro", text(level, "rl"),
                            "level_from", range(level, "from"),
                            "level_to", range(level, "to"),
                            "sort_order", order++)));
        }
    }

    /** One end of the player levels a game of this level is for, on the 0 to 7 scale (decision D24). */
    private static BigDecimal range(JsonNode level, String field) {
        JsonNode value = level.get(field);
        if (value == null || !value.isNumber()) {
            throw new IllegalStateException("The seed's '" + field + "' is missing or not a number in " + level);
        }
        return value.decimalValue();
    }

    private void loadCities(JsonNode cities, Counter counter) {
        int order = 0;
        for (JsonNode city : cities) {
            counter.add(upsert(
                    "cities",
                    List.of("id"),
                    row(
                            "id", text(city, "id"),
                            "name_en", text(city, "en"),
                            "name_ro", text(city, "ro"),
                            "sort_order", order++)));
        }
    }

    private void loadVenues(JsonNode venues, Counter counter) {
        Set<String> ids = new HashSet<>();
        for (JsonNode venue : venues) {
            String venueId = text(venue, "id");
            ids.add(venueId);
            counter.add(upsert(
                    "venues",
                    List.of("id"),
                    row(
                            "id", venueId,
                            "city_id", text(venue, "city"),
                            "name", text(venue, "name"),
                            "short_name", text(venue, "short"),
                            "booking_method", text(venue, "book"),
                            "booking_how", text(venue, "how"),
                            "booking_how_ro", text(venue, "how_ro"),
                            "address", optionalText(venue, "addr"),
                            "latitude", coordinate(venue, "lat", "lng"),
                            "longitude", coordinate(venue, "lng", "lat"),
                            "booking_url", bookingUrl(venue),
                            "phone", optionalText(venue, "phone"))));

            List<String> sportIds = new ArrayList<>();
            for (JsonNode sport : venue.get("sports")) {
                sportIds.add(sport.asString());
                counter.add(upsert(
                        "venue_sports",
                        List.of("venue_id", "sport_id"),
                        row("venue_id", venueId, "sport_id", sport.asString())));
            }
            counter.updated += jdbc.update(
                    "DELETE FROM venue_sports WHERE venue_id = ? AND sport_id <> ALL (?)",
                    venueId,
                    sportIds.toArray(String[]::new));
        }
        warnAboutRemoved("venues", "id", ids);
    }

    private void loadBadges(JsonNode badges, Counter counter) {
        int order = 0;
        for (JsonNode badge : badges) {
            counter.add(upsert(
                    "badges",
                    List.of("id"),
                    row(
                            "id", text(badge, "id"),
                            "title_en", text(badge, "title"),
                            "title_ro", text(badge, "title_ro"),
                            "target", badge.get("target").asInt(),
                            "icon_path", text(badge, "icon"),
                            "sort_order", order++)));
        }
    }

    /**
     * Inserts the row, or updates it only if a value differs. Returns whether it was inserted, updated or left alone.
     */
    private Change upsert(String table, List<String> keys, Map<String, Object> row) {
        List<String> columns = List.copyOf(row.keySet());
        List<String> values = columns.stream().filter(c -> !keys.contains(c)).toList();
        StringBuilder sql = new StringBuilder("INSERT INTO ")
                .append(table)
                .append(" (")
                .append(String.join(", ", columns))
                .append(") VALUES (")
                .append(String.join(", ", Collections.nCopies(columns.size(), "?")))
                .append(") ON CONFLICT (")
                .append(String.join(", ", keys))
                .append(")");
        if (values.isEmpty()) {
            sql.append(" DO NOTHING");
        } else {
            sql.append(" DO UPDATE SET ")
                    .append(String.join(
                            ", ",
                            values.stream().map(c -> c + " = EXCLUDED." + c).toList()))
                    .append(" WHERE (")
                    .append(String.join(
                            ", ", values.stream().map(c -> table + "." + c).toList()))
                    .append(") IS DISTINCT FROM (")
                    .append(String.join(
                            ", ", values.stream().map(c -> "EXCLUDED." + c).toList()))
                    .append(")");
        }
        // xmax = 0 only for a freshly inserted row. No row back means nothing changed.
        sql.append(" RETURNING (xmax = 0)");
        List<Boolean> result =
                jdbc.queryForList(sql.toString(), Boolean.class, row.values().toArray());
        if (result.isEmpty()) {
            return Change.NONE;
        }
        return result.getFirst() ? Change.INSERTED : Change.UPDATED;
    }

    private void warnAboutRemoved(String table, String idColumn, Set<String> idsInSeed) {
        List<String> existing = jdbc.queryForList("SELECT " + idColumn + " FROM " + table, String.class);
        List<String> removed =
                existing.stream().filter(id -> !idsInSeed.contains(id)).toList();
        if (!removed.isEmpty()) {
            log.warn("These {} are no longer in the seed but stay in the database: {}", table, removed);
        }
    }

    private static Map<String, Object> row(Object... keysAndValues) {
        Map<String, Object> row = new LinkedHashMap<>();
        for (int i = 0; i < keysAndValues.length; i += 2) {
            row.put((String) keysAndValues[i], keysAndValues[i + 1]);
        }
        return row;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || value.isNull()) {
            throw new IllegalStateException("The seed is missing '" + field + "' in " + node);
        }
        return value.asString();
    }

    /** A detail the venue may not have yet (COURTAL-85): {@code null} when the seed leaves it out. */
    private static String optionalText(JsonNode node, String field) {
        return node.hasNonNull(field) ? node.get(field).asString() : null;
    }

    /** A venue's {@code lat} or {@code lng}. The seed gives both or neither, because half a location is no location. */
    private static Double coordinate(JsonNode venue, String field, String other) {
        if (venue.hasNonNull(field) != venue.hasNonNull(other)) {
            throw new IllegalStateException("The seed has '" + field + "' or '" + other + "' but not both in " + venue);
        }
        if (!venue.hasNonNull(field)) {
            return null;
        }
        if (!venue.get(field).isNumber()) {
            throw new IllegalStateException("The seed's '" + field + "' is not a number in " + venue);
        }
        return venue.get(field).asDouble();
    }

    /** The page where the venue's courts are booked. The API returns it as a link, so it must be one. */
    private static String bookingUrl(JsonNode venue) {
        String url = optionalText(venue, "url");
        if (url == null) {
            return null;
        }
        try {
            URI parsed = new URI(url);
            if (parsed.getHost() != null && ("https".equals(parsed.getScheme()) || "http".equals(parsed.getScheme()))) {
                return url;
            }
        } catch (URISyntaxException e) {
            // Reported below, with the venue.
        }
        throw new IllegalStateException("The seed's 'url' is not a web address in " + venue);
    }

    private enum Change {
        INSERTED,
        UPDATED,
        NONE
    }

    private static final class Counter {
        int inserted;
        int updated;

        void add(Change change) {
            if (change == Change.INSERTED) {
                inserted++;
            } else if (change == Change.UPDATED) {
                updated++;
            }
        }
    }
}
