package app.courtal.game;

import app.courtal.api.InvitesApi;
import app.courtal.api.model.AskToJoinRequestDto;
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
import app.courtal.api.model.WaitingPlaceDto;
import app.courtal.auth.AuthProperties;
import app.courtal.auth.CurrentUser;
import app.courtal.auth.OptionalUser;
import app.courtal.auth.RateLimiter;
import app.courtal.notification.Notifications;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import app.courtal.user.Language;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** The invite link: {@code /api/v1/public/invites/{code}} for anyone, and joining from it with an account. */
@RestController
class InviteController implements InvitesApi {

    private final InviteService invites;
    private final WaitingList waiting;
    private final GameCalendars calendars;
    private final GameMapper mapper;
    private final ReferenceData reference;
    private final OptionalUser optionalUser;
    private final RateLimiter limiter;
    private final AuthProperties props;
    private final HttpServletRequest request;
    private final Notifications notifications;
    private final Replacements replacements;

    InviteController(
            InviteService invites,
            WaitingList waiting,
            GameCalendars calendars,
            GameMapper mapper,
            ReferenceData reference,
            OptionalUser optionalUser,
            RateLimiter limiter,
            AuthProperties props,
            HttpServletRequest request,
            Notifications notifications,
            Replacements replacements) {
        this.invites = invites;
        this.waiting = waiting;
        this.calendars = calendars;
        this.mapper = mapper;
        this.reference = reference;
        this.optionalUser = optionalUser;
        this.limiter = limiter;
        this.props = props;
        this.request = request;
        this.notifications = notifications;
        this.replacements = replacements;
    }

    @Override
    public ResponseEntity<PublicInviteDto> getInvite(String code) {
        limiter.hit("invite:ip:" + request.getRemoteAddr(), props.inviteLimit(), props.limitWindow());
        Game game = invites.read(code);
        UUID viewer = optionalUser.id(request).orElse(null);
        if (invites.blockedOut(game, viewer)) {
            throw InviteService.notFound();
        }
        if (viewer != null) {
            notifications.gameOpened(viewer, game.getId());
        }
        boolean ro = prefersRomanian(request.getHeader(HttpHeaders.ACCEPT_LANGUAGE));

        List<Membership> accepted = game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted)
                .toList();
        Map<UUID, String> names = mapper.firstNames(accepted);
        List<InvitePlayerDto> players = accepted.stream()
                .map(m -> new InvitePlayerDto(
                        GameMapper.player(m, names, ro, false).getFirstName(), m.getPositionId()))
                .toList();
        String organiser = accepted.stream()
                .filter(m -> m.getRole() == MembershipRole.organiser)
                .map(m -> GameMapper.player(m, names, ro, false).getFirstName())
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

        String venue = game.getVenueId() != null ? reference.venueName(game.getVenueId()) : game.typedVenue();
        MyInviteStatusDto mine = InviteService.statusOf(game, viewer)
                .map(MyInviteStatusDto::fromValue)
                .orElse(null);
        boolean groupMember = invites.isGroupMember(game, viewer);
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
                        game.getTimeWindowIds().stream()
                                .map(TimeWindowIdDto::fromValue)
                                .toList(),
                        game.isPositionsEnabled(),
                        LinkJoinDto.fromValue(InviteService.linkJoin(game).name()),
                        open,
                        players,
                        mine,
                        mine == null
                                        && !groupMember
                                        && (game.getGroupId() != null || SignUps.myReservePlace(game, viewer) == null)
                                ? null
                                : game.getId(),
                        game.getNotes())
                .groupMember(groupMember)
                .spotOffered(viewer != null
                        && !replacements
                                .mine(viewer, game.getId(), ro ? Language.ro : Language.en)
                                .isEmpty())
                .waitingList(game.getGroupId() == null && game.getCourt() == Court.have)
                .myWaitingPlace(game.getGroupId() == null ? SignUps.myReservePlace(game, viewer) : null));
    }

    @Override
    public ResponseEntity<String> getInviteCalendar(String code) {
        limiter.hit("invite:ip:" + request.getRemoteAddr(), props.inviteLimit(), props.limitWindow());
        Game game = invites.read(code);
        return calendars.file(game, prefersRomanian(request.getHeader(HttpHeaders.ACCEPT_LANGUAGE)));
    }

    @Override
    public ResponseEntity<WaitingPlaceDto> waitFromInvite(String code, AskToJoinRequestDto body) {
        limiter.hit("join:ip:" + request.getRemoteAddr(), props.inviteLimit(), props.limitWindow());
        WaitingList.Place p = waiting.fromInvite(CurrentUser.id(), code, body == null ? null : body.getPositionId());
        return ResponseEntity.ok(new WaitingPlaceDto(p.gameId(), p.positionId(), p.place()));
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
