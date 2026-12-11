package app.courtal.notification;

import app.courtal.api.NotificationsApi;
import app.courtal.api.model.MarkNotificationsReadRequestDto;
import app.courtal.api.model.NotificationSettingsDto;
import app.courtal.api.model.NotificationSettingsUpdateDto;
import app.courtal.api.model.NotificationsPageDto;
import app.courtal.api.model.PushSubscriptionInputDto;
import app.courtal.auth.CurrentUser;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code /api/v1/me/notifications}: the in-app list and marking it read; which types go by email and push; the
 * browsers that receive push.
 */
@RestController
class NotificationController implements NotificationsApi {

    private final Notifications notifications;
    private final NotificationSettings settings;
    private final PushSubscriptions subscriptions;

    NotificationController(
            Notifications notifications, NotificationSettings settings, PushSubscriptions subscriptions) {
        this.notifications = notifications;
        this.settings = settings;
        this.subscriptions = subscriptions;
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

    @Override
    public ResponseEntity<NotificationSettingsDto> getNotificationSettings() {
        return ResponseEntity.ok(settings.get(CurrentUser.id()));
    }

    @Override
    public ResponseEntity<NotificationSettingsDto> updateNotificationSettings(NotificationSettingsUpdateDto body) {
        return ResponseEntity.ok(settings.update(CurrentUser.id(), body.getItems()));
    }

    @Override
    public ResponseEntity<Void> addPushSubscription(PushSubscriptionInputDto body) {
        subscriptions.add(CurrentUser.id(), body);
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<Void> removePushSubscription(String endpoint) {
        subscriptions.remove(CurrentUser.id(), endpoint);
        return ResponseEntity.noContent().build();
    }
}
