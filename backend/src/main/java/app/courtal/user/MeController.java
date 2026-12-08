package app.courtal.user;

import app.courtal.api.MeApi;
import app.courtal.api.model.MeDto;
import app.courtal.api.model.SetMySportsRequestDto;
import app.courtal.api.model.UpdateMeRequestDto;
import app.courtal.auth.CurrentUser;
import app.courtal.auth.SessionCookies;
import app.courtal.common.error.ProblemHandler;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/me}: the signed-in user's own account. */
@RestController
class MeController implements MeApi {

    private final ProfileService profiles;
    private final SessionCookies cookies;

    MeController(ProfileService profiles, SessionCookies cookies) {
        this.profiles = profiles;
        this.cookies = cookies;
    }

    @Override
    public ResponseEntity<MeDto> getMe() {
        return ResponseEntity.ok(MeMapper.toDto(profiles.get(CurrentUser.id())));
    }

    @Override
    public ResponseEntity<MeDto> updateMe(UpdateMeRequestDto body) {
        return ResponseEntity.ok(MeMapper.toDto(profiles.update(CurrentUser.id(), body)));
    }

    @Override
    public ResponseEntity<MeDto> setMySports(SetMySportsRequestDto body) {
        return ResponseEntity.ok(MeMapper.toDto(profiles.setSports(CurrentUser.id(), body.getSports())));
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
