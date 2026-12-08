package app.courtal.game;

import app.courtal.api.GamesApi;
import app.courtal.api.model.GameDto;
import app.courtal.api.model.GameInputDto;
import app.courtal.api.model.InviteMessageDto;
import app.courtal.api.model.LanguageDto;
import app.courtal.api.model.PlayedWithDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ApiException;
import app.courtal.user.Language;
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

    GameController(GameService service, GameMapper mapper, UserRepository users) {
        this.service = service;
        this.mapper = mapper;
        this.users = users;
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
    public ResponseEntity<GameDto> updateGame(UUID gameId, GameInputDto body) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(mapper.toDto(service.update(me, gameId, body), language(me)));
    }

    @Override
    public ResponseEntity<GameDto> cancelGame(UUID gameId) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(mapper.toDto(service.cancel(me, gameId), language(me)));
    }

    @Override
    public ResponseEntity<InviteMessageDto> getInviteMessage(LanguageDto language, UUID gameId) {
        throw ApiException.notImplemented("The invite message");
    }

    @Override
    public ResponseEntity<List<PlayedWithDto>> listPlayedWith() {
        throw ApiException.notImplemented("People you played with");
    }

    private Language language(UUID userId) {
        return users.findById(userId).map(u -> u.getLanguage()).orElse(Language.en);
    }
}
