package app.courtal.game;

import app.courtal.api.OpenGamesApi;
import app.courtal.api.model.AskToJoinRequestDto;
import app.courtal.api.model.GameDetailDto;
import app.courtal.api.model.JoinResultDto;
import app.courtal.api.model.JoinStatusDto;
import app.courtal.api.model.MemberActionDto;
import app.courtal.api.model.MyGamesPageDto;
import app.courtal.api.model.OpenGamesPageDto;
import app.courtal.api.model.PlayerProfileDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ApiException;
import app.courtal.user.Language;
import app.courtal.user.User;
import app.courtal.user.UserRepository;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Open games, join requests, the game sheet and my games. */
@RestController
class OpenGamesController implements OpenGamesApi {

    private final OpenGames openGames;
    private final RosterService roster;
    private final GameSheet sheet;
    private final MyGames myGames;
    private final PlayerProfiles profiles;
    private final UserRepository users;

    OpenGamesController(
            OpenGames openGames,
            RosterService roster,
            GameSheet sheet,
            MyGames myGames,
            PlayerProfiles profiles,
            UserRepository users) {
        this.openGames = openGames;
        this.roster = roster;
        this.sheet = sheet;
        this.myGames = myGames;
        this.profiles = profiles;
        this.users = users;
    }

    @Override
    public ResponseEntity<OpenGamesPageDto> listOpenGames(
            String cityId, String sportId, LocalDate from, LocalDate to, String cursor, Integer limit) {
        return ResponseEntity.ok(openGames.list(CurrentUser.id(), cityId, sportId, from, to, cursor, limit));
    }

    @Override
    public ResponseEntity<GameDetailDto> getGameDetail(UUID gameId) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(sheet.of(roster.visible(me, gameId), me, language(me)));
    }

    @Override
    public ResponseEntity<JoinResultDto> askToJoin(UUID gameId, AskToJoinRequestDto body) {
        Membership m = roster.ask(CurrentUser.id(), gameId, body == null ? null : body.getPositionId());
        return ResponseEntity.ok(
                new JoinResultDto(gameId, JoinStatusDto.fromValue(m.getStatus().name()), m.getPositionId()));
    }

    @Override
    public ResponseEntity<Void> leaveGame(UUID gameId) {
        roster.leave(CurrentUser.id(), gameId);
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<GameDetailDto> confirmMySpot(UUID gameId) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(sheet.of(roster.confirm(me, gameId), me, language(me)));
    }

    @Override
    public ResponseEntity<GameDetailDto> actOnMember(UUID gameId, UUID membershipId, MemberActionDto action) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(sheet.of(roster.act(me, gameId, membershipId, action), me, language(me)));
    }

    @Override
    public ResponseEntity<MyGamesPageDto> listMyGames(String role, String when, String cursor, Integer limit) {
        return ResponseEntity.ok(myGames.list(CurrentUser.id(), role, when, cursor, limit));
    }

    @Override
    public ResponseEntity<PlayerProfileDto> getPlayerProfile(String sportId, UUID userId) {
        return ResponseEntity.ok(profiles.of(CurrentUser.id(), userId, sportId));
    }

    @Override
    public ResponseEntity<Resource> getPlayerPhoto(UUID userId, String v) {
        throw ApiException.notImplemented("Profile photos (COURTAL-205)");
    }

    private Language language(UUID userId) {
        return users.findById(userId).map(User::getLanguage).orElse(Language.en);
    }
}
