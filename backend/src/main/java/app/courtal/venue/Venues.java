package app.courtal.venue;

import app.courtal.api.model.BookingMethodDto;
import app.courtal.api.model.LocationSourceDto;
import app.courtal.api.model.PointDto;
import app.courtal.api.model.VenueCourtBookingDto;
import app.courtal.api.model.VenueDetailDto;
import app.courtal.api.model.VenuesListDto;
import app.courtal.common.error.ApiException;
import app.courtal.management.ManagementViews;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import java.net.URI;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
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
    private final ManagementViews calendar;

    Venues(NamedParameterJdbcTemplate jdbc, ManagementViews calendar) {
        this.jdbc = jdbc;
        this.calendar = calendar;
    }

    /**
     * The venues of a city, or of the whole country with {@code cityId} {@code all}. Left out, the city is the
     * player's own. Paging comes with the venues across the country (COURTAL-138); until then every match comes in one
     * page: by name, or the nearest first when asked for and the player's location is saved.
     */
    @Transactional(readOnly = true)
    public VenuesListDto list(UUID me, String cityId, String sportId, String q, boolean byDistance) {
        Language lang = language(me);
        String city = cityId == null || cityId.isBlank() ? ownCity(me) : cityId;
        MapSqlParameterSource p = new MapSqlParameterSource().addValue("city", city);
        String sql = SELECT + ("all".equals(city) ? " WHERE true" : " WHERE v.city_id = :city");
        if (sportId != null && !sportId.isBlank() && !"all".equals(sportId)) {
            sql += " AND EXISTS (SELECT 1 FROM venue_sports f WHERE f.venue_id = v.id AND f.sport_id = :sport)";
            p.addValue("sport", sportId);
        }
        sql += " ORDER BY v.name, v.id";
        Map<String, VenueCourtBookingDto> inApp = calendar.bookableInApp();
        List<VenueDetailDto> all = jdbc.query(sql, p, (rs, i) -> venue(rs, lang, inApp));
        PointDto here = byDistance ? savedLocation(me) : null;
        if (here != null) {
            all.forEach(v -> v.setDistanceKm(v.getLocation() == null ? null : km(here, v.getLocation())));
            // The sort keeps the order by name where there is no location, and between equals.
            all.sort(Comparator.comparing(
                    VenueDetailDto::getDistanceKm, Comparator.nullsLast(Comparator.naturalOrder())));
        }
        String needle = fold(q);
        if (needle.isEmpty()) {
            return new VenuesListDto(all, null, all.size());
        }
        List<VenueDetailDto> found = new ArrayList<>();
        for (VenueDetailDto v : all) {
            if (fold(v.getName()).contains(needle) || fold(v.getShortName()).contains(needle)) {
                found.add(v);
            }
        }
        return new VenuesListDto(found, null, found.size());
    }

    @Transactional(readOnly = true)
    public VenueDetailDto get(UUID me, String venueId) {
        Language lang = language(me);
        Map<String, VenueCourtBookingDto> inApp = calendar.bookableInApp();
        return jdbc
                .query(SELECT + " WHERE v.id = :id", Map.of("id", venueId), (rs, i) -> venue(rs, lang, inApp))
                .stream()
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

    private static VenueDetailDto venue(ResultSet rs, Language lang, Map<String, VenueCourtBookingDto> inApp)
            throws SQLException {
        Double lat = (Double) rs.getObject("latitude");
        Double lng = (Double) rs.getObject("longitude");
        String url = rs.getString("booking_url");
        PointDto location = lat == null || lng == null ? null : new PointDto(lat, lng);
        return new VenueDetailDto(
                rs.getString("id"),
                rs.getString("city_id"),
                null, // the venue's town or commune, once the places are loaded (COURTAL-134)
                rs.getString("name"),
                rs.getString("short_name"),
                strings(rs.getArray("sport_ids")),
                BookingMethodDto.fromValue(rs.getString("booking_method")),
                lang == Language.ro ? rs.getString("booking_how_ro") : rs.getString("booking_how"),
                rs.getString("address"),
                location,
                // Every location in the seed is from OpenStreetMap (decision D25).
                location == null ? null : LocationSourceDto.OPENSTREETMAP,
                null, // set when the list is by distance
                url == null ? null : URI.create(url),
                rs.getString("phone"),
                strings(rs.getArray("photos")).stream().map(URI::create).toList(),
                inApp.get(rs.getString("id")));
    }

    private PointDto savedLocation(UUID me) {
        return jdbc
                .query(
                        "SELECT location_lat, location_lng FROM users WHERE id = :id AND location_lat IS NOT NULL",
                        Map.of("id", me),
                        (rs, i) -> new PointDto(rs.getDouble(1), rs.getDouble(2)))
                .stream()
                .findFirst()
                .orElse(null);
    }

    /** As the crow flies, to 0.1 km. */
    private static double km(PointDto a, PointDto b) {
        double lat = Math.toRadians(b.getLat() - a.getLat());
        double lng = Math.toRadians(b.getLng() - a.getLng());
        double h = Math.pow(Math.sin(lat / 2), 2)
                + Math.cos(Math.toRadians(a.getLat()))
                        * Math.cos(Math.toRadians(b.getLat()))
                        * Math.pow(Math.sin(lng / 2), 2);
        return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 10) / 10.0;
    }

    private static List<String> strings(Array array) throws SQLException {
        return array == null ? List.of() : Arrays.asList((String[]) array.getArray());
    }

    private String ownCity(UUID me) {
        List<String> found =
                jdbc.queryForList("SELECT city_id FROM users WHERE id = :id", Map.of("id", me), String.class);
        return found.isEmpty() || found.getFirst() == null ? "cluj" : found.getFirst();
    }

    /** The screen's language, or else the account's. */
    private Language language(UUID me) {
        return RequestLanguage.or(() -> {
            List<String> found =
                    jdbc.queryForList("SELECT language FROM users WHERE id = :id", Map.of("id", me), String.class);
            return found.isEmpty() ? Language.en : Language.valueOf(found.getFirst());
        });
    }
}
