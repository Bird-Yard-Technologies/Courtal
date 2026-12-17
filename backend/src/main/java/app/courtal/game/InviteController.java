package app.courtal.game;

import app.courtal.api.InvitesApi;
import app.courtal.api.model.CourtStatusDto;
import app.courtal.api.model.GameStatusDto;
import app.courtal.api.model.InvitePlayerDto;
import app.courtal.api.model.JoinInviteRequestDto;
import app.courtal.api.model.JoinResultDto;
import app.courtal.api.model.JoinStatusDto;
import app.courtal.api.model.LevelIdDto;
import app.courtal.api.model.LinkJoinDto;
import app.courtal.api.model.MyInviteStatusDto;
import app.courtal.api.model.OpenPositionDto;
import app.courtal.api.model.PublicInviteDto;
import app.courtal.api.model.TimeWindowIdDto;
import app.courtal.auth.AuthProperties;
import app.courtal.auth.CurrentUser;
import app.courtal.auth.OptionalUser;
import app.courtal.auth.RateLimiter;
import app.courtal.common.error.ApiException;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** The invite link: {@code /api/v1/public/invites/{code}} for anyone, and joining from it with an account. */
@RestController
class InviteController implements InvitesApi {

    private final InviteService invites;
    private final CalendarFiles calendars;
    private final GameMapper mapper;
    private final ReferenceData reference;
    private final OptionalUser optionalUser;
    private final RateLimiter limiter;
    private final AuthProperties props;
    private final HttpServletRequest request;

    InviteController(
            InviteService invites,
            CalendarFiles calendars,
            GameMapper mapper,
            ReferenceData reference,
            OptionalUser optionalUser,
            RateLimiter limiter,
            AuthProperties props,
            HttpServletRequest request) {
        this.invites = invites;
        this.calendars = calendars;
        this.mapper = mapper;
        this.reference = reference;
        this.optionalUser = optionalUser;
        this.limiter = limiter;
        this.props = props;
        this.request = request;
    }

    @Override
    public ResponseEntity<PublicInviteDto> getInvite(String code) {
        limiter.hit("invite:ip:" + request.getRemoteAddr(), props.inviteLimit(), props.limitWindow());
        Game game = invites.read(code);
        UUID viewer = optionalUser.id(request).orElse(null);
        if (invites.blockedOut(game, viewer)) {
            throw InviteService.notFound();
        }
        boolean ro = prefersRomanian(request.getHeader(HttpHeaders.ACCEPT_LANGUAGE));

        List<Membership> accepted = game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted)
                .toList();
        Map<UUID, String> names = mapper.firstNames(accepted);
        List<InvitePlayerDto> players = accepted.stream()
                .map(m -> new InvitePlayerDto(GameMapper.player(m, names, ro).getFirstName(), m.getPositionId()))
                .toList();
        String organiser = accepted.stream()
                .filter(m -> m.getRole() == MembershipRole.organiser)
                .map(m -> GameMapper.player(m, names, ro).getFirstName())
                .findFirst()
                .orElse(ro ? "Fost jucător" : "Former player");

        List<OpenPositionDto> open = new ArrayList<>();
        List<FormatPosition> rows = reference.formatPositions(game.getSportId(), game.getFormatId());
        if (game.isPositionsEnabled()) {
            for (FormatPosition row : rows) {
                long taken = accepted.stream()
                        .filter(m -> row.positionId().equals(m.getPositionId()))
                        .count();
                open.add(new OpenPositionDto(row.positionId(), (int) Math.max(0, row.spots() - taken)));
            }
        } else {
            int total = rows.stream().mapToInt(FormatPosition::spots).sum();
            open.add(new OpenPositionDto(null, Math.max(0, total - accepted.size())));
        }

        String venue = game.getVenueId() != null ? reference.venueName(game.getVenueId()) : game.getCustomVenueName();
        MyInviteStatusDto mine = InviteService.statusOf(game, viewer)
                .map(MyInviteStatusDto::fromValue)
                .orElse(null);
        return ResponseEntity.ok(new PublicInviteDto(
                game.getInviteCode(),
                GameStatusDto.fromValue(game.getStatus().name()),
                reference.formatTitle(game.getSportId(), game.getFormatId(), ro),
                game.getSportId(),
                game.getFormatId(),
                organiser,
                venue,
                LevelIdDto.fromValue(game.getLevelId()),
                CourtStatusDto.fromValue(game.getCourt().name()),
                GameMapper.utc(game.getStartsAt()),
                game.getLengthMinutes(),
                List.copyOf(game.getCandidateDays()),
                game.getTimeWindowIds().stream().map(TimeWindowIdDto::fromValue).toList(),
                game.isPositionsEnabled(),
                LinkJoinDto.fromValue(game.getLinkJoin().name()),
                open,
                players,
                mine,
                null)); // notes: stored from COURTAL-213
    }

    @Override
    public ResponseEntity<String> getInviteCalendar(String code) {
        limiter.hit("invite:ip:" + request.getRemoteAddr(), props.inviteLimit(), props.limitWindow());
        Game game = invites.read(code);
        if (game.getStartsAt() == null) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "time-not-set",
                    "Time not set yet",
                    "The organiser has not picked the time yet.");
        }
        boolean ro = prefersRomanian(request.getHeader(HttpHeaders.ACCEPT_LANGUAGE));
        String venue = game.getVenueId() != null ? reference.venueName(game.getVenueId()) : game.getCustomVenueName();
        String file = calendars.render(new CalendarFiles.Event(
                game.getId(),
                reference.formatTitle(game.getSportId(), game.getFormatId(), ro),
                game.getStartsAt(),
                game.getEndsAt(),
                venue + ", " + reference.cityName(game.getCityId(), ro),
                mapper.inviteLink(game),
                game.getStatus() == GameStatus.cancelled,
                invites.changeCount(game.getId()),
                game.getUpdatedAt()));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/calendar; charset=utf-8"))
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"courtal-" + game.getInviteCode() + ".ics\"")
                .body(file);
    }

    @Override
    public ResponseEntity<JoinResultDto> joinFromInvite(String code, JoinInviteRequestDto body) {
        limiter.hit("join:ip:" + request.getRemoteAddr(), props.inviteLimit(), props.limitWindow());
        limiter.hit("join:code:" + InviteService.normalize(code), props.inviteLimit(), props.limitWindow());
        InviteService.Joined joined = invites.join(code, CurrentUser.id(), body);
        return ResponseEntity.ok(new JoinResultDto(
                joined.game().getId(),
                JoinStatusDto.fromValue(joined.membership().getStatus().name()),
                joined.membership().getPositionId()));
    }

    /** Romanian when the browser prefers Romanian, otherwise English (decision D4). */
    static boolean prefersRomanian(String acceptLanguage) {
        return acceptLanguage != null
                && acceptLanguage.split(",")[0].trim().toLowerCase(Locale.ROOT).startsWith("ro");
    }
}
