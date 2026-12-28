package app.courtal.notification;

import app.courtal.group.GroupEvents;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Turns group events into notifications once the change is committed (COURTAL-154): {@code group_join_request} to the
 * organiser, {@code group_invitation} and {@code group_request_accepted} to the person. Each carries the group, whose
 * sheet it opens. A failure here is logged and never undoes the change that caused it.
 */
@Component
class GroupNotifications {

    private static final Logger log = LoggerFactory.getLogger(GroupNotifications.class);

    private final Notifications notifications;
    private final NamedParameterJdbcTemplate jdbc;

    GroupNotifications(Notifications notifications, NamedParameterJdbcTemplate jdbc) {
        this.notifications = notifications;
        this.jdbc = jdbc;
    }

    /** What the texts need about a group. The name is the organiser's own, in whatever language they wrote it. */
    private record GroupInfo(String name, String organiserName) {}

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GroupEvents.JoinRequested e) {
        safely(e, () -> {
            GroupInfo g = group(e.groupId());
            if (g == null) {
                return;
            }
            String name = firstName(e.userId());
            notifications.notify(
                    e.organiserId(),
                    NotificationType.group_join_request,
                    null,
                    null,
                    e.groupId(),
                    e.groupId().toString(),
                    (lang, n) -> NotificationTexts.groupJoinRequest(lang, n, name, g.name()));
        });
    }

    /** Without the group, which is gone: the notification opens nothing. */
    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GroupEvents.Deleted e) {
        safely(e, () -> {
            for (UUID member : e.members()) {
                notifications.notify(
                        member,
                        NotificationType.removed_from_game,
                        null,
                        null,
                        e.groupId().toString(),
                        (lang, n) -> NotificationTexts.groupDeleted(lang, e.name()));
            }
        });
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GroupEvents.Invited e) {
        safely(e, () -> {
            GroupInfo g = group(e.groupId());
            if (g == null) {
                return;
            }
            notifications.notify(
                    e.userId(),
                    NotificationType.group_invitation,
                    null,
                    null,
                    e.groupId(),
                    e.groupId().toString(),
                    (lang, n) -> NotificationTexts.groupInvitation(lang, g.organiserName(), g.name()));
        });
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GroupEvents.RequestAccepted e) {
        safely(e, () -> {
            GroupInfo g = group(e.groupId());
            if (g == null) {
                return;
            }
            notifications.notify(
                    e.userId(),
                    NotificationType.group_request_accepted,
                    null,
                    null,
                    e.groupId(),
                    e.groupId().toString(),
                    (lang, n) -> NotificationTexts.groupRequestAccepted(lang, g.organiserName(), g.name()));
        });
    }

    private GroupInfo group(UUID groupId) {
        List<GroupInfo> found = jdbc.query(
                "SELECT g.name, u.first_name FROM groups g JOIN users u ON u.id = g.organiser_id WHERE g.id = :id",
                Map.of("id", groupId),
                (rs, i) -> new GroupInfo(rs.getString("name"), rs.getString("first_name")));
        return found.isEmpty() ? null : found.getFirst();
    }

    private String firstName(UUID userId) {
        List<String> names =
                jdbc.queryForList("SELECT first_name FROM users WHERE id = :id", Map.of("id", userId), String.class);
        return names.isEmpty() ? "?" : names.getFirst();
    }

    private static void safely(Object event, Runnable work) {
        try {
            work.run();
        } catch (RuntimeException ex) {
            log.error("Could not notify about {}", event, ex);
        }
    }
}
