package app.courtal.notification;

import app.courtal.game.GameEvents;
import app.courtal.game.GameService;
import app.courtal.user.Language;
import java.time.ZonedDateTime;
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
 * Sign-up for the games of a group (COURTAL-156), once the step is committed: {@code sign_up_open} to the members who
 * have not answered, and {@code sign_up_result} to everyone who signed up when the list is decided (and to the
 * organiser, when the rule leaves the spots to them: {@code organiser_picks}). Both open the game
 * sheet. A failure here is logged and never undoes the step.
 */
@Component
class SignUpNotifications {

    private static final Logger log = LoggerFactory.getLogger(SignUpNotifications.class);

    private final Notifications notifications;
    private final NamedParameterJdbcTemplate jdbc;

    SignUpNotifications(Notifications notifications, NamedParameterJdbcTemplate jdbc) {
        this.notifications = notifications;
        this.jdbc = jdbc;
    }

    private record GameInfo(String titleEn, String titleRo, ZonedDateTime start, ZonedDateTime closes) {
        String title(Language lang) {
            return lang == Language.ro ? titleRo : titleEn;
        }
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.SignUpOpened e) {
        GameInfo g = game(e.gameId());
        if (g == null) {
            return;
        }
        for (UUID member : e.members()) {
            safely(
                    e,
                    () -> notifications.notify(
                            member,
                            NotificationType.sign_up_open,
                            e.gameId(),
                            null,
                            e.gameId().toString(),
                            (lang, n) -> NotificationTexts.signUpOpen(lang, g.title(lang), g.start(), g.closes())));
        }
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.SignUpDecided e) {
        GameInfo g = game(e.gameId());
        if (g == null) {
            return;
        }
        for (GameEvents.SignUpResult r : e.results()) {
            safely(
                    e,
                    () -> notifications.notify(
                            r.userId(),
                            NotificationType.sign_up_result,
                            e.gameId(),
                            null,
                            e.gameId().toString(),
                            (lang, n) -> NotificationTexts.signUpResult(
                                    lang, g.title(lang), g.start(), r.in() ? null : r.reservePlace())));
        }
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.OrganiserToPick e) {
        GameInfo g = game(e.gameId());
        if (g == null) {
            return;
        }
        safely(
                e,
                () -> notifications.notify(
                        e.organiserId(),
                        NotificationType.sign_up_result,
                        e.gameId(),
                        null,
                        e.gameId().toString(),
                        (lang, n) -> NotificationTexts.organiserToPick(
                                lang, g.title(lang), g.start(), e.free(), e.waiting())));
    }

    private GameInfo game(UUID gameId) {
        List<GameInfo> found = jdbc.query(
                "SELECT f.title_en, f.title_ro, g.starts_at, g.sign_up_closes_at FROM games g"
                        + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                        + " WHERE g.id = :id AND g.starts_at IS NOT NULL AND g.sign_up_closes_at IS NOT NULL",
                Map.of("id", gameId),
                (rs, i) -> new GameInfo(
                        rs.getString("title_en"),
                        rs.getString("title_ro"),
                        rs.getTimestamp("starts_at").toInstant().atZone(GameService.CLUJ),
                        rs.getTimestamp("sign_up_closes_at").toInstant().atZone(GameService.CLUJ)));
        return found.isEmpty() ? null : found.getFirst();
    }

    private static void safely(Object event, Runnable work) {
        try {
            work.run();
        } catch (RuntimeException ex) {
            log.error("Could not notify about {}", event, ex);
        }
    }
}
