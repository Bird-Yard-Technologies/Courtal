package app.courtal.venue;

import app.courtal.api.model.BookingMethodDto;
import app.courtal.api.model.PointDto;
import app.courtal.api.model.VenueDetailDto;
import app.courtal.api.model.VenuesListDto;
import app.courtal.common.error.ApiException;
import app.courtal.user.Language;
import java.net.URI;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The venues from the reference data (kit/data/seed.json), for the Courts tab, the venue sheet and Organise. Search
 * ignores case and accents. Details still being collected (COURTAL-85) come back as {@code null} or empty.
 */
@Service
public class Venues {

    private static final Pattern MARKS = Pattern.compile("\\p{M}+");

    private static final String SELECT = """
            SELECT v.id, v.city_id, v.name, v.short_name, v.booking_method, v.booking_how, v.booking_how_ro,
                   v.address, v.latitude, v.longitude, v.booking_url, v.phone, v.photos,
                   ARRAY(SELECT vs.sport_id FROM venue_sports vs JOIN sports s ON s.id = vs.sport_id
                         WHERE vs.venue_id = v.id ORDER BY s.sort_order, s.id) AS sport_ids
            FROM venues v
            """;

    private final NamedParameterJdbcTemplate jdbc;

    Venues(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public VenuesListDto list(UUID me, String cityId, String sportId, String q) {
        Language lang = language(me);
        MapSqlParameterSource p = new MapSqlParameterSource().addValue("city", cityId);
        String sql = SELECT + " WHERE v.city_id = :city";
        if (sportId != null && !sportId.isBlank() && !"all".equals(sportId)) {
            sql += " AND EXISTS (SELECT 1 FROM venue_sports f WHERE f.venue_id = v.id AND f.sport_id = :sport)";
            p.addValue("sport", sportId);
        }
        sql += " ORDER BY v.name, v.id";
        List<VenueDetailDto> all = jdbc.query(sql, p, (rs, i) -> venue(rs, lang));
        String needle = fold(q);
        if (needle.isEmpty()) {
            return new VenuesListDto(all);
        }
        List<VenueDetailDto> found = new ArrayList<>();
        for (VenueDetailDto v : all) {
            if (fold(v.getName()).contains(needle) || fold(v.getShortName()).contains(needle)) {
                found.add(v);
            }
        }
        return new VenuesListDto(found);
    }

    @Transactional(readOnly = true)
    public VenueDetailDto get(UUID me, String venueId) {
        Language lang = language(me);
        return jdbc.query(SELECT + " WHERE v.id = :id", Map.of("id", venueId), (rs, i) -> venue(rs, lang)).stream()
                .findFirst()
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND, "venue-not-found", "Venue not found", "This venue does not exist."));
    }

    /** Lower case without accents or extra spaces, so "Făget" and "faget" compare equal. */
    static String fold(String text) {
        if (text == null) {
            return "";
        }
        String decomposed = Normalizer.normalize(text.strip(), Normalizer.Form.NFD);
        return MARKS.matcher(decomposed).replaceAll("").toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    private static VenueDetailDto venue(ResultSet rs, Language lang) throws SQLException {
        Double lat = (Double) rs.getObject("latitude");
        Double lng = (Double) rs.getObject("longitude");
        String url = rs.getString("booking_url");
        return new VenueDetailDto(
                rs.getString("id"),
                rs.getString("city_id"),
                rs.getString("name"),
                rs.getString("short_name"),
                strings(rs.getArray("sport_ids")),
                BookingMethodDto.fromValue(rs.getString("booking_method")),
                lang == Language.ro ? rs.getString("booking_how_ro") : rs.getString("booking_how"),
                rs.getString("address"),
                lat == null || lng == null ? null : new PointDto(lat, lng),
                url == null ? null : URI.create(url),
                rs.getString("phone"),
                strings(rs.getArray("photos")).stream().map(URI::create).toList());
    }

    private static List<String> strings(Array array) throws SQLException {
        return array == null ? List.of() : Arrays.asList((String[]) array.getArray());
    }

    private Language language(UUID me) {
        List<String> found =
                jdbc.queryForList("SELECT language FROM users WHERE id = :id", Map.of("id", me), String.class);
        return found.isEmpty() ? Language.en : Language.valueOf(found.getFirst());
    }
}
