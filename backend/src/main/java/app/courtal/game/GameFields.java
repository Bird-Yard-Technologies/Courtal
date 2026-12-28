package app.courtal.game;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** What the Organise form holds of a game, by the names of {@code GameInput}. */
@Component
class GameFields {

    private final GameSeries series;
    private final JsonMapper json;

    GameFields(GameSeries series, JsonMapper json) {
        this.series = series;
        this.json = json;
    }

    /**
     * Every field as it is now. The people the organiser added are in it, as an edit replaces them; those who joined by
     * themselves are not, as they keep their spots.
     */
    Map<String, Object> of(Game g) {
        Map<String, Object> f = new LinkedHashMap<>();
        f.put("sportId", g.getSportId());
        f.put("formatId", g.getFormatId());
        f.put("positionsEnabled", g.isPositionsEnabled());
        f.put("levelId", g.getLevelId());
        f.put("cityId", g.getCityId());
        f.put("venueId", g.getVenueId());
        String typed = g.getVenueId() != null ? null : g.typedVenue();
        f.put("customVenueName", typed == null || typed.isBlank() ? null : typed);
        f.put("court", g.getCourt().name());
        ZonedDateTime start = g.getStartsAt() == null ? null : g.getStartsAt().atZone(GameService.CLUJ);
        f.put("day", start == null ? null : start.toLocalDate().toString());
        f.put("startTime", start == null ? null : start.toLocalTime().format(DateTimeFormatter.ofPattern("HH:mm")));
        f.put(
                "candidateDays",
                g.getCandidateDays().stream().map(LocalDate::toString).toList());
        f.put("timeWindowIds", List.copyOf(g.getTimeWindowIds()));
        f.put("lengthMinutes", g.getLengthMinutes());
        f.put("repeat", (g.getSeriesId() == null ? g.getRepeat() : series.repeatOf(g.getSeriesId())).name());
        f.put("openToEveryone", g.isOpenToEveryone());
        f.put("publicPositionIds", List.copyOf(g.getPublicPositionIds()));
        f.put("linkJoin", g.getLinkJoin().name());
        f.put(
                "organiserPositionId",
                g.getMemberships().stream()
                        .filter(m -> m.getRole() == MembershipRole.organiser && m.isActive())
                        .findFirst()
                        .map(Membership::getPositionId)
                        .orElse(null));
        f.put(
                "namedPlayers",
                g.getMemberships().stream()
                        .filter(m -> m.isActive() && m.getSource() == MembershipSource.added_by_organiser)
                        .map(m -> {
                            Map<String, Object> spot = new LinkedHashMap<>();
                            spot.put("positionId", m.getPositionId());
                            spot.put("name", m.getUserId() == null ? m.getGuestName() : null);
                            spot.put("userId", m.getUserId());
                            return spot;
                        })
                        .toList());
        f.put("groupId", g.getGroupId());
        f.put("lateCancelHours", g.getLateCancelHours());
        f.put("notes", g.getNotes());
        return f;
    }

    /**
     * Changes whenever something the form holds does, and only then: people joining do not change it. The form sends it
     * back, so that an edit made from an older game does not undo a newer one (COURTAL-401).
     */
    String revision(Game g) {
        Map<String, Object> fields = of(g);
        // In a list only what is in it matters.
        fields.replaceAll((name, value) -> value instanceof List<?> l
                ? l.stream().map(json::writeValueAsString).sorted().toList()
                : value);
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256")
                    .digest(json.writeValueAsString(fields).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash, 0, 12);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
