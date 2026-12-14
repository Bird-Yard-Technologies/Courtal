package app.courtal.user;

import app.courtal.api.MeApi;
import app.courtal.api.model.MeDto;
import app.courtal.api.model.SetMySportsRequestDto;
import app.courtal.api.model.UpdateMeRequestDto;
import app.courtal.auth.CurrentUser;
import app.courtal.auth.SessionCookies;
import app.courtal.common.error.ProblemHandler;
import app.courtal.level.Levels;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/me}: the signed-in user's own account. */
@RestController
class MeController implements MeApi {

    private final ProfileService profiles;
    private final SessionCookies cookies;
    private final Levels levels;

    MeController(ProfileService profiles, SessionCookies cookies, Levels levels) {
        this.profiles = profiles;
        this.cookies = cookies;
        this.levels = levels;
    }

    @Override
    public ResponseEntity<MeDto> getMe() {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(MeMapper.toDto(profiles.get(me), levels.of(me)));
    }

    @Override
    public ResponseEntity<MeDto> updateMe(UpdateMeRequestDto body) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(MeMapper.toDto(profiles.update(me, body), levels.of(me)));
    }

    @Override
    public ResponseEntity<MeDto> setMySports(SetMySportsRequestDto body) {
        UUID me = CurrentUser.id();
        return ResponseEntity.ok(MeMapper.toDto(profiles.setSports(me, body.getSports()), levels.of(me)));
    }

    @Override
    public ResponseEntity<Void> deleteMe(Boolean confirm) {
        if (!Boolean.TRUE.equals(confirm)) {
            throw ProblemHandler.fieldProblem("confirm", "Confirm that you want to delete your account.");
        }
        profiles.delete(CurrentUser.id());
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, cookies.cleared().toArray(String[]::new))
                .build();
    }
}
