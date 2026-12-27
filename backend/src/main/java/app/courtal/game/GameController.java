package app.courtal.game;

import app.courtal.api.GamesApi;
import app.courtal.api.model.GameDto;
import app.courtal.api.model.GameInputDto;
import app.courtal.api.model.InviteMessageDto;
import app.courtal.api.model.LanguageDto;
import app.courtal.api.model.PlayedWithDto;
import app.courtal.api.model.SeriesDto;
import app.courtal.api.model.SeriesUpdateDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ProblemHandler;
import app.courtal.reference.ReferenceData;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import app.courtal.user.UserRepository;
import java.net.URI;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/games}: organising, editing and cancelling a game. */
@RestController
class GameController implements GamesApi {

    private final GameService service;
    private final GameMapper mapper;
    private final UserRepository users;
    private final InviteMessages messages;
    private final ReferenceData reference;
    private final Clock clock;
    private final PlayedWith playedWith;
    private final GameSeries series;
    private final GameCalendars calendars;

    GameController(
            GameService service,
            GameMapper mapper,
            UserRepository users,
            InviteMessages messages,
            ReferenceData reference,
            Clock clock,
            PlayedWith playedWith,
            GameSeries series,
            GameCalendars calendars) {
        this.service = service;
        this.mapper = mapper;
        this.users = users;
        this.messages = messages;
        this.reference = reference;
        this.clock = clock;
        this.playedWith = playedWith;
        this.series = series;
        this.calendars = calendars;
    }

    @Override
    public ResponseEntity<GameDto> createGame(GameInputDto body) {
        UUID me = CurrentUser.id();
        Game game = service.create(me, body);
        return ResponseEntity.created(URI.create("/api/v1/games/" + game.getId()))
                .body(mapper.toDto(game, language(me)));
    }

    @Override
    public ResponseEntity<GameDto> getGame(UUID gameId) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(mapper.toDto(service.get(me, gameId), language(me)));
    }

    @Override
    public ResponseEntity<GameDto> updateGame(UUID gameId, GameInputDto body, String scope) {
        UUID me = CurrentUser.id();
        GameService.Scope s = switch (scope == null ? "this" : scope) {
            case "this" -> GameService.Scope.this_game;
            case "following" -> GameService.Scope.following;
            default -> throw ProblemHandler.fieldProblem("scope", "Use this or following.");
        };
        return ResponseEntity.ok(mapper.toDto(service.update(me, gameId, body, s), language(me)));
    }

    @Override
    public ResponseEntity<SeriesDto> getSeries(UUID seriesId) {
        return ResponseEntity.ok(series.get(CurrentUser.id(), seriesId));
    }

    @Override
    public ResponseEntity<SeriesDto> updateSeries(UUID seriesId, SeriesUpdateDto body) {
        return ResponseEntity.ok(series.update(CurrentUser.id(), seriesId, body));
    }

    @Override
    public ResponseEntity<GameDto> cancelGame(UUID gameId, Boolean cancelCourt) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(
                mapper.toDto(service.cancel(me, gameId, Boolean.TRUE.equals(cancelCourt)), language(me)));
    }

    @Override
    public ResponseEntity<InviteMessageDto> getInviteMessage(LanguageDto language, UUID gameId) {
        Game game = service.get(CurrentUser.id(), gameId);
        String link = mapper.inviteLink(game);
        String text = messages.render(inviteInput(game, link), language.getValue());
        return ResponseEntity.ok(new InviteMessageDto(language, text, URI.create(link)));
    }

    /** The message's inputs from the game as it is now, with days seen from today in Cluj. */
    private InviteMessages.Input inviteInput(Game game, String link) {
        Map<String, Integer> filled = new HashMap<>();
        game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted)
                .forEach(m -> filled.merge(m.getPositionId() == null ? "" : m.getPositionId(), 1, Integer::sum));
        String venue = game.getVenueId() != null ? reference.venueName(game.getVenueId()) : game.typedVenue();
        LocalDate today = LocalDate.now(clock.withZone(GameService.CLUJ));
        if (game.getCourt() == Court.find_later) {
            return new InviteMessages.Input(
                    game.getSportId(),
                    game.getFormatId(),
                    game.isPositionsEnabled(),
                    game.getLevelId(),
                    venue,
                    true,
                    null,
                    game.getRepeat().name(),
                    null,
                    game.getCandidateDays().stream()
                            .map(d -> InviteMessages.weekdayId(d.getDayOfWeek()))
                            .distinct()
                            .toList(),
                    game.getTimeWindowIds(),
                    filled,
                    link);
        }
        ZonedDateTime start = game.getStartsAt().atZone(GameService.CLUJ);
        return new InviteMessages.Input(
                game.getSportId(),
                game.getFormatId(),
                game.isPositionsEnabled(),
                game.getLevelId(),
                venue,
                false,
                game.getRepeat() == Repeat.once
                        ? InviteMessages.whenOf(start.toLocalDate(), today)
                        : InviteMessages.weekdayId(start.getDayOfWeek()),
                game.getRepeat().name(),
                start.toLocalTime().format(DateTimeFormatter.ofPattern("HH:mm")),
                List.of(),
                List.of(),
                filled,
                link);
    }

    @Override
    public ResponseEntity<List<PlayedWithDto>> listPlayedWith() {
        return ResponseEntity.ok(playedWith.of(CurrentUser.id()).stream()
                .map(p -> new PlayedWithDto(p.userId(), p.firstName(), p.initial()))
                .toList());
    }

    /** The screen's language, or else the account's. */
    private Language language(UUID userId) {
        return RequestLanguage.or(
                () -> users.findById(userId).map(u -> u.getLanguage()).orElse(Language.en));
    }

    @Override
    public ResponseEntity<String> getGameCalendar(UUID gameId) {
        UUID me = CurrentUser.id();
        return calendars.file(calendars.mine(me, gameId), language(me) == Language.ro);
    }
}
