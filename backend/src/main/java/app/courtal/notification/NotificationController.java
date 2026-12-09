package app.courtal.notification;

import app.courtal.api.NotificationsApi;
import app.courtal.api.model.MarkNotificationsReadRequestDto;
import app.courtal.api.model.NotificationsPageDto;
import app.courtal.auth.CurrentUser;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/me/notifications}: the in-app list and marking it read. */
@RestController
class NotificationController implements NotificationsApi {

    private final Notifications notifications;

    NotificationController(Notifications notifications) {
        this.notifications = notifications;
    }

    @Override
    public ResponseEntity<NotificationsPageDto> listNotifications(String cursor, Integer limit) {
        return ResponseEntity.ok(notifications.list(CurrentUser.id(), cursor, limit));
    }

    @Override
    public ResponseEntity<Void> markNotificationsRead(MarkNotificationsReadRequestDto body) {
        notifications.markRead(CurrentUser.id(), body == null ? null : body.getIds());
        return ResponseEntity.noContent().build();
    }
}
