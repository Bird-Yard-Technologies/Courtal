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
import app.courtal.notification.Notifications;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import app.courtal.user.UserRepository;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/games}: organising, editing and cancelling a game. */
@RestController
class GameController implements GamesApi {

    private final GameService service;
    private final GameMapper mapper;
    private final UserRepository users;
    private final GameForms forms;
    private final PlayedWith playedWith;
    private final GameSeries series;
    private final GameCalendars calendars;
    private final Notifications notifications;

    GameController(
            GameService service,
            GameMapper mapper,
            UserRepository users,
            GameForms forms,
            PlayedWith playedWith,
            GameSeries series,
            GameCalendars calendars,
            Notifications notifications) {
        this.service = service;
        this.mapper = mapper;
        this.users = users;
        this.forms = forms;
        this.playedWith = playedWith;
        this.series = series;
        this.calendars = calendars;
        this.notifications = notifications;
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
        Game game = service.get(me, gameId);
        notifications.gameOpened(me, gameId);
        return ResponseEntity.ok(mapper.toDto(game, language(me)));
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
        UUID me = CurrentUser.id();
        String text = forms.invite(me, gameId, language.getValue());
        String link = mapper.inviteLink(service.get(me, gameId));
        return ResponseEntity.ok(new InviteMessageDto(language, text, URI.create(link)));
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
