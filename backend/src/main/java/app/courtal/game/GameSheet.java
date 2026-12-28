package app.courtal.game;

import app.courtal.api.model.AvailableTimeDto;
import app.courtal.api.model.CourtStatusDto;
import app.courtal.api.model.GameDetailDto;
import app.courtal.api.model.GameStatusDto;
import app.courtal.api.model.JoinRequestDto;
import app.courtal.api.model.LateCancelHoursDto;
import app.courtal.api.model.LevelIdDto;
import app.courtal.api.model.MyGameStatusDto;
import app.courtal.api.model.OpenPositionDto;
import app.courtal.api.model.PlayerSummaryDto;
import app.courtal.api.model.PlayersTimeDto;
import app.courtal.api.model.TimeWindowIdDto;
import app.courtal.api.model.VenueDto;
import app.courtal.photo.ProfilePhotos;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import app.courtal.user.Language;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * The game sheet ({@code GameDetail}). Players see the roster, the organiser and their own status; the organiser also
 * gets the requests waiting and each player's membership id. First names only, never contact details. A player sees
 * only their own attendance ({@code myAttendance}), never anyone else's.
 */
@Component
public class GameSheet {

    private final ReferenceData reference;
    private final GameMapper mapper;
    private final PlayerStats stats;
    private final Attendances attendances;
    private final SignUps signUps;
    private final Replacements replacements;
    private final ProfilePhotos profilePhotos;
    private final GameCourts courts;

    GameSheet(
            ReferenceData reference,
            GameMapper mapper,
            PlayerStats stats,
            Attendances attendances,
            SignUps signUps,
            Replacements replacements,
            ProfilePhotos profilePhotos,
            GameCourts courts) {
        this.reference = reference;
        this.mapper = mapper;
        this.stats = stats;
        this.attendances = attendances;
        this.signUps = signUps;
        this.replacements = replacements;
        this.profilePhotos = profilePhotos;
        this.courts = courts;
    }

    /** Call inside the transaction that loaded the game: it reads the memberships. */
    public GameDetailDto of(Game game, UUID viewer, Language language) {
        boolean ro = language == Language.ro;
        boolean organiserView = viewer.equals(game.getOrganiserId());
        List<Membership> accepted = game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted)
                .toList();
        List<Membership> requested = organiserView
                ? game.getMemberships().stream()
                        .filter(m -> m.getStatus() == MembershipStatus.requested)
                        .toList()
                : List.of();
        // Who left after the late time: the organiser sees them after the players, the player sees only their own.
        java.util.Set<UUID> lateLeavers = attendances.lateLeavers(game);
        List<Membership> leftLate = organiserView
                ? game.getMemberships().stream()
                        .filter(m -> lateLeavers.contains(m.getId()))
                        .filter(m -> m.getUserId() == null
                                || accepted.stream()
                                        .noneMatch(a -> m.getUserId().equals(a.getUserId())))
                        .toList()
                : List.of();
        List<Membership> shown = new ArrayList<>(accepted);
        shown.addAll(requested);
        shown.addAll(leftLate);
        List<UUID> people = shown.stream()
                .map(Membership::getUserId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<UUID, String> names = mapper.firstNames(shown);
        Map<UUID, String> photos = profilePhotos.addresses(viewer, people); // only those the viewer may see (D29, Q3)
        Map<UUID, String> levels = stats.levels(people, game.getSportId());
        Map<UUID, BigDecimal> surveyLevels = stats.surveyLevels(people, game.getSportId());
        Map<UUID, Integer> played = stats.gamesPlayed(people, game.getSportId());

        // Spots: everyone in the game sees every position; strangers only the ones the organiser opened.
        boolean insider = organiserView
                || game.getMemberships().stream().anyMatch(m -> m.isActive() && viewer.equals(m.getUserId()))
                || signUps.isMember(game, viewer);
        List<FormatPosition> rows = reference.formatPositions(game.getSportId(), game.getFormatId());
        int total = rows.stream().mapToInt(FormatPosition::spots).sum();
        List<OpenPositionDto> open = new ArrayList<>();
        if (game.isPositionsEnabled()) {
            for (FormatPosition row : rows) {
                if (insider || game.getPublicPositionIds().contains(row.positionId())) {
                    open.add(new OpenPositionDto(row.positionId(), (int) Math.max(0, row.spots() - taken(game, row))));
                }
            }
        } else {
            open.add(new OpenPositionDto(null, Math.max(0, total - accepted.size())));
        }

        List<PlayerSummaryDto> players = new ArrayList<>(accepted.stream()
                .map(m -> summary(m, names, photos, surveyLevels, levels, played, ro, organiserView))
                .toList());
        for (Membership m : leftLate) {
            players.add(summary(m, names, photos, surveyLevels, levels, played, ro, true)
                    .leftLate(true));
        }
        PlayerSummaryDto organiser = accepted.stream()
                .filter(m -> m.getRole() == MembershipRole.organiser)
                .findFirst()
                .map(m -> summary(m, names, photos, surveyLevels, levels, played, ro, false))
                .orElseGet(() -> new PlayerSummaryDto(
                        null,
                        ro ? "Fost jucător" : "Former player",
                        "F",
                        null,
                        null,
                        null,
                        0,
                        null,
                        true,
                        false,
                        null,
                        null));

        VenueDto venue = game.getVenueId() != null
                ? new VenueDto(reference.venueName(game.getVenueId())).id(game.getVenueId())
                : new VenueDto(game.typedVenue());
        MyGameStatusDto mine = InviteService.sheetStatusOf(game, viewer)
                .map(MyGameStatusDto::fromValue)
                .orElse(null);

        GameDetailDto dto = new GameDetailDto(
                game.getId(),
                game.getInviteCode(),
                GameStatusDto.fromValue(game.getStatus().name()),
                reference.formatTitle(game.getSportId(), game.getFormatId(), ro),
                game.getSportId(),
                game.getFormatId(),
                game.isPositionsEnabled(),
                LevelIdDto.fromValue(game.getLevelId()),
                venue,
                CourtStatusDto.fromValue(game.getCourt().name()),
                GameMapper.utc(game.getStartsAt()),
                GameMapper.utc(game.getEndsAt()),
                game.getLengthMinutes(),
                Math.max(0, total - accepted.size()),
                open,
                organiser,
                players,
                mine,
                game.getGroupId() != null || game.getLateCancelHours() == null
                        ? null
                        : LateCancelHoursDto.fromValue(game.getLateCancelHours()),
                !organiserView && attendances.leftLate(game, viewer, lateLeavers),
                game.getGroupId(),
                SignUps.myReservePlace(game, viewer),
                signUps.sheet(game, viewer),
                game.getGroupId() == null || viewer == null
                        ? List.of()
                        : replacements.mine(viewer, game.getId(), language),
                attendances.mine(game, viewer),
                game.getNotes());
        dto.courtBooking(courts.view(game, organiserView));
        if (organiserView
                || accepted.stream().anyMatch(m -> viewer.equals(m.getUserId()))) {
            playersTimes(dto, game, accepted, names, ro);
        }
        dto.turnedDown(mine == null && viewer != null && game.turnedDown(viewer));
        if (organiserView) {
            // Where each person asking likes to play in this sport (COURTAL-191), for the organiser only.
            Map<UUID, String> preferred = stats.preferredPositions(
                    requested.stream()
                            .map(Membership::getUserId)
                            .filter(Objects::nonNull)
                            .toList(),
                    game.getSportId());
            dto.openToEveryone(game.isOpenToEveryone());
            dto.requests(requested.stream()
                    .map(m -> new JoinRequestDto(
                                    m.getId(),
                                    summary(m, names, photos, surveyLevels, levels, played, ro, false)
                                            .preferredPositionId(
                                                    m.getUserId() == null ? null : preferred.get(m.getUserId())),
                                    m.getPositionId(),
                                    GameMapper.utc(m.getCreatedAt()),
                                    JoinRequestDto.SourceEnum.fromValue(
                                            m.getSource().name()))
                            .positionFull(isFull(game, rows, m.getPositionId()))
                            .availableTimes(times(game, m)))
                    .toList());
        }
        return dto;
    }

    /** When the players can play, in a game still without a time: the time that suits most of them first. */
    private void playersTimes(GameDetailDto dto, Game game, List<Membership> accepted, Map<UUID, String> names, boolean ro) {
        Map<AvailableTimeDto, List<String>> byTime = new LinkedHashMap<>();
        int answered = 0;
        for (Membership m : accepted) {
            List<AvailableTimeDto> times = times(game, m);
            answered += times.isEmpty() ? 0 : 1;
            times.forEach(t -> byTime.computeIfAbsent(t, k -> new ArrayList<>())
                    .add(GameMapper.player(m, names, ro).getFirstName()));
        }
        dto.playersWithTimes(answered);
        dto.playersTimes(byTime.entrySet().stream()
                .sorted(Comparator.<Map.Entry<AvailableTimeDto, List<String>>>comparingInt(
                                e -> -e.getValue().size())
                        .thenComparing(e -> e.getKey().getDay())
                        .thenComparing(e -> e.getKey().getTimeWindowId()))
                .map(e -> new PlayersTimeDto(e.getKey().getDay(), e.getKey().getTimeWindowId(), e.getValue()))
                .toList());
    }

    /** What this person picked, without the days and times of day the organiser took out since. */
    private static List<AvailableTimeDto> times(Game game, Membership m) {
        if (game.getCourt() != Court.find_later) {
            return List.of();
        }
        return m.getAvailability().stream()
                .filter(a -> game.getCandidateDays().contains(a.day())
                        && game.getTimeWindowIds().contains(a.timeWindowId()))
                .map(a -> new AvailableTimeDto(a.day(), TimeWindowIdDto.fromValue(a.timeWindowId())))
                .sorted(Comparator.comparing(AvailableTimeDto::getDay).thenComparing(AvailableTimeDto::getTimeWindowId))
                .toList();
    }

    /** Accepted players in this position, or in the game when positions are off. */
    static long taken(Game game, FormatPosition row) {
        return game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted
                        && row.positionId().equals(m.getPositionId()))
                .count();
    }

    /** No spot left for someone asking for this position ({@code null} when positions are off). */
    static boolean isFull(Game game, List<FormatPosition> rows, String positionId) {
        int capacity = positionId == null
                ? rows.stream().mapToInt(FormatPosition::spots).sum()
                : rows.stream()
                        .filter(r -> r.positionId().equals(positionId))
                        .mapToInt(FormatPosition::spots)
                        .findFirst()
                        .orElse(0);
        long taken = game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted
                        && (positionId == null || positionId.equals(m.getPositionId())))
                .count();
        return taken >= capacity;
    }

    private static PlayerSummaryDto summary(
            Membership m,
            Map<UUID, String> names,
            Map<UUID, String> photos,
            Map<UUID, BigDecimal> surveyLevels,
            Map<UUID, String> levels,
            Map<UUID, Integer> played,
            boolean ro,
            boolean withMembership) {
        var p = GameMapper.player(m, names, ro);
        String level = m.getUserId() == null ? null : levels.get(m.getUserId());
        PlayerSummaryDto dto = new PlayerSummaryDto(
                m.getUserId(),
                p.getFirstName(),
                p.getInitial(),
                m.getUserId() == null ? null : photos.get(m.getUserId()),
                m.getUserId() == null ? null : surveyLevels.get(m.getUserId()),
                level == null ? null : LevelIdDto.fromValue(level),
                m.getUserId() == null ? 0 : played.getOrDefault(m.getUserId(), 0),
                m.getPositionId(),
                p.getOrganiser(),
                p.getGuest(),
                // leftLate: the organiser's view only; late leavers are set to true by the caller.
                withMembership ? Boolean.FALSE : null,
                null); // preferredPositionId: only for join requests, set by the caller
        if (withMembership) {
            dto.membershipId(m.getId());
        }
        return dto;
    }
}
