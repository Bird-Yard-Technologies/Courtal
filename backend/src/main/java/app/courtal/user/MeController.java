package app.courtal.user;

import app.courtal.api.MeApi;
import app.courtal.api.model.ChangeEmailRequestDto;
import app.courtal.api.model.MeDto;
import app.courtal.api.model.SessionDto;
import app.courtal.api.model.SetMySportsRequestDto;
import app.courtal.api.model.SetPasswordRequestDto;
import app.courtal.api.model.UpdateMeRequestDto;
import app.courtal.auth.CurrentUser;
import app.courtal.auth.SessionCookies;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.photo.ProfilePhotos;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** {@code /api/v1/me}: the signed-in user's own account. */
@RestController
class MeController implements MeApi {

    private final ProfileService profiles;
    private final SessionCookies cookies;
    private final MeViews views;
    private final ProfilePhotos photos;

    MeController(ProfileService profiles, SessionCookies cookies, MeViews views, ProfilePhotos photos) {
        this.profiles = profiles;
        this.cookies = cookies;
        this.views = views;
        this.photos = photos;
    }

    @Override
    public ResponseEntity<MeDto> getMe() {
        return ResponseEntity.ok(views.of(profiles.get(CurrentUser.id())));
    }

    @Override
    public ResponseEntity<MeDto> updateMe(UpdateMeRequestDto body) {
        return ResponseEntity.ok(views.of(profiles.update(CurrentUser.id(), body)));
    }

    @Override
    public ResponseEntity<MeDto> setMySports(SetMySportsRequestDto body) {
        return ResponseEntity.ok(views.of(profiles.setSports(CurrentUser.id(), body.getSports())));
    }

    @Override
    public ResponseEntity<MeDto> setMyPhoto(MultipartFile photo) {
        photos.set(CurrentUser.id(), photo);
        return getMe();
    }

    @Override
    public ResponseEntity<Void> deleteMyPhoto() {
        photos.remove(CurrentUser.id());
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<Void> changeMyEmail(ChangeEmailRequestDto body) {
        throw ApiException.notImplemented("Changing my email (COURTAL-200)");
    }

    @Override
    public ResponseEntity<SessionDto> setMyPassword(SetPasswordRequestDto body, String courtalSession) {
        throw ApiException.notImplemented("Changing my password (COURTAL-200)");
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
