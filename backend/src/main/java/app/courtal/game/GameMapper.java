package app.courtal.game;

import app.courtal.api.model.AvailableTimeDto;
import app.courtal.api.model.CourtStatusDto;
import app.courtal.api.model.GameDto;
import app.courtal.api.model.GameStatusDto;
import app.courtal.api.model.LateCancelHoursDto;
import app.courtal.api.model.LevelIdDto;
import app.courtal.api.model.LinkJoinDto;
import app.courtal.api.model.RepeatDto;
import app.courtal.api.model.RosterPlayerDto;
import app.courtal.api.model.RosterPositionDto;
import app.courtal.api.model.TimeWindowIdDto;
import app.courtal.api.model.VenueDto;
import app.courtal.common.text.Initials;
import app.courtal.common.text.PublicName;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import app.courtal.user.Language;
import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/** A game as its organiser sees it. Players appear by first name only. */
@Component
public class GameMapper {

    private final ReferenceData reference;
    private final NamedParameterJdbcTemplate jdbc;
    private final String webUrl;
    private final GameSeries series;
    private final GameCourts courts;
    private final GameFields fields;

    GameMapper(
            ReferenceData reference,
            NamedParameterJdbcTemplate jdbc,
            @Value("${courtal.web-url}") String webUrl,
            GameSeries series,
            GameCourts courts,
            GameFields fields) {
        this.reference = reference;
        this.jdbc = jdbc;
        this.webUrl = webUrl.replaceAll("/+$", "");
        this.series = series;
        this.courts = courts;
        this.fields = fields;
    }

    public String inviteLink(Game game) {
        return webUrl + "/g/" + game.getInviteCode();
    }

    public GameDto toDto(Game game, Language viewerLanguage) {
        boolean ro = viewerLanguage == Language.ro;
        List<Membership> accepted = game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted)
                .toList();
        Map<UUID, String> names = firstNames(accepted);

        List<RosterPositionDto> roster = new ArrayList<>();
        List<FormatPosition> rows = reference.formatPositions(game.getSportId(), game.getFormatId());
        if (game.isPositionsEnabled()) {
            for (FormatPosition row : rows) {
                roster.add(rosterRow(row.positionId(), row.spots(), accepted, names, ro));
            }
        } else {
            roster.add(rosterRow(
                    null, rows.stream().mapToInt(FormatPosition::spots).sum(), accepted, names, ro));
        }
        int total = roster.stream().mapToInt(RosterPositionDto::getTotal).sum();

        VenueDto venue = game.getVenueId() != null
                ? new VenueDto(reference.venueName(game.getVenueId())).id(game.getVenueId())
                : new VenueDto(game.typedVenue());

        return new GameDto(
                        game.getId(),
                        game.getInviteCode(),
                        URI.create(inviteLink(game)),
                        GameStatusDto.fromValue(game.getStatus().name()),
                        reference.formatTitle(game.getSportId(), game.getFormatId(), ro),
                        game.getSportId(),
                        game.getFormatId(),
                        game.isPositionsEnabled(),
                        LevelIdDto.fromValue(game.getLevelId()),
                        game.getCityId(),
                        venue,
                        CourtStatusDto.fromValue(game.getCourt().name()),
                        utc(game.getStartsAt()),
                        utc(game.getEndsAt()),
                        List.copyOf(game.getCandidateDays()),
                        game.getTimeWindowIds().stream()
                                .map(TimeWindowIdDto::fromValue)
                                .toList(),
                        game.getLengthMinutes(),
                        RepeatDto.fromValue(game.getRepeat().name()),
                        game.isOpenToEveryone(),
                        List.copyOf(game.getPublicPositionIds()),
                        LinkJoinDto.fromValue(game.getLinkJoin().name()),
                        roster,
                        total - accepted.size(),
                        utc(game.getCreatedAt()),
                        game.getGroupId(),
                        game.getLateCancelHours() == null
                                ? null
                                : LateCancelHoursDto.fromValue(game.getLateCancelHours()),
                        game.getNotes())
                .series(series.dto(game.getSeriesId()))
                .courtBooking(courts.view(game, true))
                .revision(fields.revision(game));
    }

    private RosterPositionDto rosterRow(
            String positionId, int spots, List<Membership> accepted, Map<UUID, String> names, boolean ro) {
        List<RosterPlayerDto> players = accepted.stream()
                .filter(m -> Objects.equals(m.getPositionId(), positionId))
                .map(m -> player(m, names, ro, true))
                .toList();
        return new RosterPositionDto(positionId, spots, players.size(), players);
    }

    /** {@code organiserView}: the organiser sees the names of friends as they typed them, others only the first word. */
    static RosterPlayerDto player(Membership m, Map<UUID, String> names, boolean ro, boolean organiserView) {
        String name;
        if (m.getUserId() != null) {
            name = names.getOrDefault(m.getUserId(), "?");
        } else if (m.getGuestName() != null) {
            name = organiserView ? m.getGuestName() : PublicName.of(m.getGuestName());
        } else {
            name = ro ? "Fost jucător" : "Former player";
        }
        return new RosterPlayerDto(
                        name,
                        Initials.of(name),
                        m.getRole() == MembershipRole.organiser,
                        m.getUserId() == null && m.getGuestName() != null)
                .userId(m.getUserId())
                .joined(m.getRole() == MembershipRole.player && m.getSource() != MembershipSource.added_by_organiser)
                .confirmed(m.isConfirmed());
    }

    /** First names of the users among these spots, in one query. */
    Map<UUID, String> firstNames(List<Membership> memberships) {
        List<UUID> ids = memberships.stream()
                .map(Membership::getUserId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<UUID, String> names = new HashMap<>();
        if (!ids.isEmpty()) {
            jdbc.query("SELECT id, first_name FROM users WHERE id IN (:ids)", Map.of("ids", ids), rs -> {
                names.put(rs.getObject("id", UUID.class), rs.getString("first_name"));
            });
        }
        return names;
    }

    /**
     * When each of these people can play, by membership, in a game still without a time. Without the days and times of
     * day the organiser took out since.
     */
    Map<UUID, List<AvailableTimeDto>> times(Game game, List<Membership> memberships) {
        Map<UUID, List<AvailableTimeDto>> times = new HashMap<>();
        if (game.getCourt() != Court.find_later || memberships.isEmpty()) {
            return times;
        }
        jdbc.query(
                "SELECT membership_id, day, time_window_id FROM membership_availability WHERE membership_id IN (:ids)"
                        + " ORDER BY day, time_window_id",
                Map.of("ids", memberships.stream().map(Membership::getId).toList()),
                rs -> {
                    LocalDate day = rs.getObject("day", LocalDate.class);
                    String window = rs.getString("time_window_id");
                    if (game.getCandidateDays().contains(day)
                            && game.getTimeWindowIds().contains(window)) {
                        times.computeIfAbsent(rs.getObject("membership_id", UUID.class), id -> new ArrayList<>())
                                .add(new AvailableTimeDto(day, TimeWindowIdDto.fromValue(window)));
                    }
                });
        return times;
    }

    static OffsetDateTime utc(Instant instant) {
        return instant == null ? null : instant.atOffset(ZoneOffset.UTC);
    }
}
