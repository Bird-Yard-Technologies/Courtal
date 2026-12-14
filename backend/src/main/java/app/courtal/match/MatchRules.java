package app.courtal.match;

import app.courtal.game.GameService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * When an open game fits a Find a match request (decision D7). These are the rules that depend only on the request,
 * the player's level and the game; whether the game still has a free public spot is checked where matches are read.
 *
 * <ul>
 *   <li>The same sport and city, and never the player's own game.
 *   <li>The player's level is inside the game's level range (D24). A player with no level matches Beginner games only.
 *   <li>The game starts on one of the request's days, today or later, inside its time windows or hours.
 *   <li>The venue is within the chosen distance of the player. Without the player's location, or for a game at a
 *       place with no map location, the distance is not used.
 * </ul>
 */
final class MatchRules {

    /** The level whose games match a player with no level of their own. */
    static final String BEGINNER = "beg";

    private static final double EARTH_RADIUS_KM = 6371.0088;

    private MatchRules() {}

    /** What a request asks for. {@code nearLat} and {@code nearLng} are {@code null} when the player refused. */
    record Request(
            UUID id,
            UUID userId,
            String sportId,
            String cityId,
            int distanceKm,
            Double nearLat,
            Double nearLng,
            Set<LocalDate> days,
            boolean perDay,
            List<String> timeWindowIds,
            Map<LocalDate, Set<Integer>> hoursByDay) {}

    /** What matching needs of a game. The venue's location is {@code null} for a typed place or an unmapped venue. */
    record Game(
            UUID id,
            UUID organiserId,
            String sportId,
            String cityId,
            String levelId,
            BigDecimal levelFrom,
            BigDecimal levelTo,
            Instant startsAt,
            Double venueLat,
            Double venueLng) {}

    /** A game that fits, with the distance to it in km when it was measured. */
    record Fit(BigDecimal distanceKm) {}

    /**
     * @param playerLevel the player's 0 to 7 level for the request's sport, or {@code null} when they have none
     * @param windowHours the start hours each time window covers, from the seed's {@code WINDOW_HOURS}
     */
    static Optional<Fit> fit(
            Request request,
            BigDecimal playerLevel,
            Game game,
            LocalDate today,
            Map<String, Set<Integer>> windowHours) {
        if (!request.sportId().equals(game.sportId()) || !request.cityId().equals(game.cityId())) {
            return Optional.empty();
        }
        if (request.userId().equals(game.organiserId())) {
            return Optional.empty();
        }
        if (!levelFits(playerLevel, game) || !timeFits(request, game.startsAt(), today, windowHours)) {
            return Optional.empty();
        }
        if (request.nearLat() == null || game.venueLat() == null) {
            return Optional.of(new Fit(null));
        }
        double km = kilometres(request.nearLat(), request.nearLng(), game.venueLat(), game.venueLng());
        if (km > request.distanceKm()) {
            return Optional.empty();
        }
        return Optional.of(new Fit(BigDecimal.valueOf(km).setScale(1, RoundingMode.HALF_UP)));
    }

    static boolean levelFits(BigDecimal playerLevel, Game game) {
        if (playerLevel == null) {
            return BEGINNER.equals(game.levelId());
        }
        return game.levelFrom() != null
                && playerLevel.compareTo(game.levelFrom()) >= 0
                && playerLevel.compareTo(game.levelTo()) <= 0;
    }

    static boolean timeFits(Request request, Instant startsAt, LocalDate today, Map<String, Set<Integer>> windowHours) {
        if (startsAt == null) {
            return false;
        }
        ZonedDateTime start = startsAt.atZone(GameService.CLUJ);
        LocalDate day = start.toLocalDate();
        if (day.isBefore(today) || !request.days().contains(day)) {
            return false;
        }
        int hour = start.getHour();
        if (request.perDay()) {
            return request.hoursByDay().getOrDefault(day, Set.of()).contains(hour);
        }
        return window(request.timeWindowIds(), hour, windowHours) != null;
    }

    /**
     * The request's time window the hour falls in, or {@code null}. A named part of the day wins over "anytime", so
     * the results can say "evening".
     */
    static String window(List<String> timeWindowIds, int hour, Map<String, Set<Integer>> windowHours) {
        String narrowest = null;
        for (String id : timeWindowIds) {
            Set<Integer> hours = windowHours.getOrDefault(id, Set.of());
            if (hours.contains(hour)
                    && (narrowest == null
                            || hours.size()
                                    < windowHours
                                            .getOrDefault(narrowest, Set.of())
                                            .size())) {
                narrowest = id;
            }
        }
        return narrowest;
    }

    /** The great-circle distance between two points, in km. */
    static double kilometres(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1))
                        * Math.cos(Math.toRadians(lat2))
                        * Math.sin(dLng / 2)
                        * Math.sin(dLng / 2);
        return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
    }
}
