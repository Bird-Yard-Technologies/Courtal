package app.courtal.place;

import app.courtal.api.model.PlaceDto;
import app.courtal.api.model.PlaceKindDto;
import app.courtal.api.model.PointDto;
import app.courtal.common.error.ApiException;
import app.courtal.user.Language;
import java.text.Normalizer;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * The towns and communes of Romania (decision D5): the place search, the place a location is in, and one place by id.
 *
 * <p>The places are held in memory, about 3,200 of them, and read again whenever {@link PlaceLoader} loaded a
 * different file. Locations passed here are never logged.
 */
@Service
public class Places {

    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern SEPARATORS = Pattern.compile("[\\s\\-]+");

    /** Towns before communes; within the towns, the municipalities (the larger ones) first. */
    private static final List<String> KIND_ORDER = List.of("municipality", "town", "commune");

    private final JdbcTemplate jdbc;
    private final PlaceLocator locator;
    private volatile Snapshot snapshot;

    Places(JdbcTemplate jdbc, PlaceLocator locator) {
        this.jdbc = jdbc;
        this.locator = locator;
    }

    /** One place with its city's names and its centre. {@code folded} is the name for searching. */
    public record Entry(
            String id,
            String name,
            String kind,
            String county,
            String cityId,
            String cityNameEn,
            String cityNameRo,
            double latitude,
            double longitude,
            String folded) {

        Entry(
                String id,
                String name,
                String kind,
                String county,
                String cityId,
                String cityNameEn,
                String cityNameRo,
                double latitude,
                double longitude) {
            this(id, name, kind, county, cityId, cityNameEn, cityNameRo, latitude, longitude, fold(name));
        }

        public PlaceDto toDto(Language language) {
            return new PlaceDto(
                    id,
                    name,
                    PlaceKindDto.fromValue(kind),
                    county,
                    cityId,
                    language == Language.ro ? cityNameRo : cityNameEn,
                    new PointDto(latitude, longitude));
        }
    }

    private record Snapshot(String checksum, List<Entry> entries, Map<String, Entry> byId) {}

    /** The places whose name contains {@code q}, ignoring case and accents, best first. */
    public List<PlaceDto> search(String q, int limit, Language language) {
        return rank(snapshot().entries(), q, limit).stream()
                .map(e -> e.toDto(language))
                .toList();
    }

    /** The place with this id, or empty. */
    public Optional<PlaceDto> find(String placeId, Language language) {
        return entry(placeId).map(e -> e.toDto(language));
    }

    /** The place with this id, or a 404 {@code place-not-found}. */
    public Entry get(String placeId) {
        return entry(placeId).orElseThrow(() -> notFound("This place does not exist. Choose one from the search."));
    }

    /** The place the location is in, or a 404 {@code place-not-found} outside Romania. */
    public Entry at(double lat, double lng) {
        return locator.placeAt(lat, lng)
                .flatMap(this::entry)
                .orElseThrow(() -> notFound("This location is not in a town or commune of Romania."));
    }

    /** The language a user reads city names in: theirs, or English. */
    public Language languageOf(UUID userId) {
        List<String> found = jdbc.queryForList("SELECT language FROM users WHERE id = ?", String.class, userId);
        return found.isEmpty() ? Language.en : Language.valueOf(found.getFirst());
    }

    private Optional<Entry> entry(String placeId) {
        return placeId == null
                ? Optional.empty()
                : Optional.ofNullable(snapshot().byId().get(placeId));
    }

    private static ApiException notFound(String detail) {
        return new ApiException(HttpStatus.NOT_FOUND, "place-not-found", "Place not found", detail);
    }

    /**
     * The search order: names that start with {@code q}, then towns before communes (municipalities first), then by
     * name and county. The list has no population, so the kind stands in for the size of a place.
     */
    static List<Entry> rank(Collection<Entry> entries, String q, int limit) {
        String needle = fold(q);
        if (needle.isEmpty()) {
            return List.of();
        }
        Comparator<Entry> order = Comparator.<Entry>comparingInt(e -> e.folded().startsWith(needle) ? 0 : 1)
                .thenComparingInt(e -> kindRank(e.kind()))
                .thenComparing(Entry::folded)
                .thenComparing(Entry::county)
                .thenComparing(Entry::id);
        return entries.stream()
                .filter(e -> e.folded().contains(needle))
                .sorted(order)
                .limit(limit)
                .toList();
    }

    private static int kindRank(String kind) {
        int rank = KIND_ORDER.indexOf(kind);
        return rank < 0 ? KIND_ORDER.size() : rank;
    }

    /**
     * Lower case without accents, with hyphens and runs of spaces as one space: "Brașov", "Braşov" and "brasov" are
     * equal, and so are "Cluj-Napoca" and "cluj napoca". Both the comma-below (ș, ț) and the cedilla (ş, ţ) letters
     * lose their mark.
     */
    static String fold(String text) {
        if (text == null) {
            return "";
        }
        String decomposed = Normalizer.normalize(text, Normalizer.Form.NFD);
        String plain = MARKS.matcher(decomposed).replaceAll("").toLowerCase(Locale.ROOT);
        return SEPARATORS.matcher(plain).replaceAll(" ").strip();
    }

    /** The places as loaded now. Read again only when the loaded file changed. */
    private Snapshot snapshot() {
        List<String> loaded = jdbc.queryForList("SELECT checksum FROM place_data WHERE only_row", String.class);
        String checksum = loaded.isEmpty() ? "" : loaded.getFirst();
        Snapshot found = snapshot;
        if (found != null && found.checksum().equals(checksum)) {
            return found;
        }
        List<Entry> entries = jdbc.query(
                """
                SELECT p.id, p.name, p.kind, p.county, p.city_id, c.name_en, c.name_ro, p.latitude, p.longitude
                FROM places p JOIN cities c ON c.id = p.city_id
                """,
                (rs, i) -> new Entry(
                        rs.getString("id"),
                        rs.getString("name"),
                        rs.getString("kind"),
                        rs.getString("county"),
                        rs.getString("city_id"),
                        rs.getString("name_en"),
                        rs.getString("name_ro"),
                        rs.getDouble("latitude"),
                        rs.getDouble("longitude")));
        found = new Snapshot(
                checksum,
                List.copyOf(entries),
                entries.stream().collect(Collectors.toUnmodifiableMap(Entry::id, Function.identity())));
        snapshot = found;
        return found;
    }
}
