package app.courtal.place;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HexFormat;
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

/**
 * Loads Romania's towns and communes (decision D5) from {@code places/places.csv} into the {@code places} table, and
 * every place that is a city into {@code cities}.
 *
 * <ul>
 *   <li>The six cities of the seed keep their rows in {@code cities}, with their English names.
 *   <li>Runs only when the file changed since the last load, so a restart does no work.
 *   <li>Places that disappeared from the file are kept, because venues and games may point at them; the loader logs
 *       them.
 * </ul>
 */
@Service
public class PlaceLoader {

    private static final Logger log = LoggerFactory.getLogger(PlaceLoader.class);
    private static final List<String> HEADER =
            List.of("id", "name", "kind", "county", "county_code", "city_id", "lat", "lng", "siruta", "osm_relation");

    private final JdbcTemplate jdbc;
    private final Resource list;
    private final Clock clock;

    public PlaceLoader(JdbcTemplate jdbc, @Value("${courtal.places.list}") Resource list, Clock clock) {
        this.jdbc = jdbc;
        this.list = list;
        this.clock = clock;
    }

    /** One line of places.csv. */
    record Row(
            String id,
            String name,
            String kind,
            String county,
            String countyCode,
            String cityId,
            double lat,
            double lng,
            String siruta,
            long osmRelation) {}

    /** Loads the places if the file changed; answers how many places the file has. */
    @Transactional
    public int load() {
        // Two backends starting at once must not load in parallel.
        jdbc.queryForObject("SELECT pg_advisory_xact_lock(hashtext('courtal-places'))", Object.class);
        byte[] file = read();
        String checksum = sha256(file);
        List<Row> rows = parse(new String(file, StandardCharsets.UTF_8));
        List<String> loaded = jdbc.queryForList("SELECT checksum FROM place_data WHERE only_row", String.class);
        if (!loaded.isEmpty() && loaded.getFirst().equals(checksum)) {
            log.info("Places are up to date ({} places)", rows.size());
            return rows.size();
        }

        // Cities first, because every place points at one.
        List<Object[]> cities = new ArrayList<>();
        for (Row r : rows) {
            if (r.id().equals(r.cityId())) {
                cities.add(new Object[] {r.id(), r.name(), r.name()});
            }
        }
        jdbc.batchUpdate(
                "INSERT INTO cities (id, name_en, name_ro, sort_order) VALUES (?, ?, ?, 1000)"
                        + " ON CONFLICT (id) DO NOTHING",
                cities);

        List<Object[]> places = rows.stream()
                .map(r -> new Object[] {
                    r.id(),
                    r.name(),
                    r.kind(),
                    r.county(),
                    r.countyCode(),
                    r.cityId(),
                    r.lat(),
                    r.lng(),
                    r.siruta().isEmpty() ? null : r.siruta(),
                    r.osmRelation()
                })
                .toList();
        jdbc.batchUpdate("""
                INSERT INTO places (id, name, kind, county, county_code, city_id, latitude, longitude, siruta,
                                    osm_relation)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (id) DO UPDATE SET
                    name = EXCLUDED.name, kind = EXCLUDED.kind, county = EXCLUDED.county,
                    county_code = EXCLUDED.county_code, city_id = EXCLUDED.city_id, latitude = EXCLUDED.latitude,
                    longitude = EXCLUDED.longitude, siruta = EXCLUDED.siruta, osm_relation = EXCLUDED.osm_relation
                """, places);

        Set<String> inFile = new java.util.HashSet<>(rows.stream().map(Row::id).toList());
        List<String> removed = jdbc.queryForList("SELECT id FROM places ORDER BY id", String.class).stream()
                .filter(id -> !inFile.contains(id))
                .toList();
        if (!removed.isEmpty()) {
            log.warn("Places no longer in places.csv, kept because data may point at them: {}", removed);
        }

        jdbc.update(
                "INSERT INTO place_data (only_row, checksum, places, loaded_at) VALUES (true, ?, ?, ?)"
                        + " ON CONFLICT (only_row) DO UPDATE SET checksum = EXCLUDED.checksum,"
                        + " places = EXCLUDED.places, loaded_at = EXCLUDED.loaded_at",
                checksum,
                rows.size(),
                Timestamp.from(clock.instant()));
        log.info("Places loaded: {} places, {} cities", rows.size(), cities.size());
        return rows.size();
    }

    /** The rows of places.csv. Fails loudly on a malformed file: a half-loaded list would be worse. */
    static List<Row> parse(String csv) {
        List<String> lines = csv.lines().filter(l -> !l.isBlank()).toList();
        if (lines.isEmpty() || !List.of(lines.getFirst().split(",", -1)).equals(HEADER)) {
            throw new IllegalStateException("places.csv must start with the header " + String.join(",", HEADER));
        }
        Map<String, Row> rows = new LinkedHashMap<>();
        for (int i = 1; i < lines.size(); i++) {
            String[] f = lines.get(i).split(",", -1);
            if (f.length != HEADER.size()) {
                throw new IllegalStateException("places.csv line " + (i + 1) + " has " + f.length + " fields");
            }
            Row row = new Row(
                    f[0],
                    f[1],
                    f[2],
                    f[3],
                    f[4],
                    f[5],
                    Double.parseDouble(f[6]),
                    Double.parseDouble(f[7]),
                    f[8],
                    Long.parseLong(f[9]));
            if (rows.put(row.id(), row) != null) {
                throw new IllegalStateException("places.csv has the id " + row.id() + " twice");
            }
        }
        for (Row r : rows.values()) {
            if (!rows.containsKey(r.cityId())) {
                throw new IllegalStateException("The city " + r.cityId() + " of " + r.id() + " is not a place");
            }
        }
        return List.copyOf(rows.values());
    }

    private byte[] read() {
        try (InputStream in = list.getInputStream()) {
            return in.readAllBytes();
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read the places from " + list, e);
        }
    }

    private static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
