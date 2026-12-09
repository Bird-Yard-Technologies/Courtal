package app.courtal.game;

import app.courtal.api.OpenGamesApi;
import app.courtal.api.model.AskToJoinRequestDto;
import app.courtal.api.model.GameDetailDto;
import app.courtal.api.model.JoinResultDto;
import app.courtal.api.model.MemberActionDto;
import app.courtal.api.model.MyGamesPageDto;
import app.courtal.api.model.OpenGamesPageDto;
import app.courtal.api.model.PlayerProfileDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ApiException;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Open games, join requests, the game sheet and my games. */
@RestController
class OpenGamesController implements OpenGamesApi {

    private final OpenGames openGames;

    OpenGamesController(OpenGames openGames) {
        this.openGames = openGames;
    }

    @Override
    public ResponseEntity<OpenGamesPageDto> listOpenGames(
            String cityId, String sportId, LocalDate from, LocalDate to, String cursor, Integer limit) {
        return ResponseEntity.ok(openGames.list(CurrentUser.id(), cityId, sportId, from, to, cursor, limit));
    }

    // The rest arrive with COURTAL-68 (join requests and roster changes) and COURTAL-69 (my games and profiles).

    @Override
    public ResponseEntity<GameDetailDto> getGameDetail(UUID gameId) {
        throw ApiException.notImplemented("The game sheet");
    }

    @Override
    public ResponseEntity<JoinResultDto> askToJoin(UUID gameId, AskToJoinRequestDto askToJoinRequestDto) {
        throw ApiException.notImplemented("Asking to join");
    }

    @Override
    public ResponseEntity<Void> leaveGame(UUID gameId) {
        throw ApiException.notImplemented("Leaving a game");
    }

    @Override
    public ResponseEntity<GameDetailDto> actOnMember(UUID gameId, UUID membershipId, MemberActionDto action) {
        throw ApiException.notImplemented("Answering requests");
    }

    @Override
    public ResponseEntity<MyGamesPageDto> listMyGames(String role, String when, String cursor, Integer limit) {
        throw ApiException.notImplemented("My games");
    }

    @Override
    public ResponseEntity<PlayerProfileDto> getPlayerProfile(String sportId, UUID userId) {
        throw ApiException.notImplemented("Player profiles");
    }
}
