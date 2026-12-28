package app.courtal.notification;

import app.courtal.game.GameEvents;
import app.courtal.game.GameService;
import app.courtal.user.Language;
import java.sql.Timestamp;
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
 * sheet. A spot that opens is also offered to who waits for a full game outside a group (COURTAL-428), which has no
 * sign-up times. A failure here is logged and never undoes the step.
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

    /** {@code closes} is null for a game outside a group: nobody signs up for it. */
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

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.SpotOffered e) {
        GameInfo g = game(e.gameId());
        if (g == null) {
            return;
        }
        Position p = position(e.positionId());
        for (UUID user : e.userIds()) {
            boolean asks = asksOrganiser(e.gameId(), user);
            safely(
                    e,
                    () -> notifications.notify(
                            user,
                            NotificationType.spot_offer,
                            e.gameId(),
                            null,
                            e.replacementId().toString(),
                            (lang, n) ->
                                    NotificationTexts.spotOffer(lang, g.title(lang), g.start(), p.in(lang), asks)));
        }
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.SpotFilled e) {
        GameInfo g = game(e.gameId());
        if (g == null) {
            return;
        }
        for (UUID other : e.others()) {
            safely(
                    e,
                    () -> notifications.notify(
                            other,
                            NotificationType.spot_filled,
                            e.gameId(),
                            null,
                            e.replacementId().toString(),
                            (lang, n) -> NotificationTexts.spotTaken(lang, g.title(lang), g.start())));
        }
        if (e.organiserId() != null && e.takerId() != null && !e.organiserId().equals(e.takerId())) {
            String name = firstName(e.takerId());
            safely(
                    e,
                    () -> notifications.notify(
                            e.organiserId(),
                            NotificationType.spot_filled,
                            e.gameId(),
                            null,
                            e.replacementId().toString(),
                            (lang, n) -> NotificationTexts.spotFilled(lang, name, g.title(lang), g.start())));
        }
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.SpotNotFilled e) {
        GameInfo g = game(e.gameId());
        if (g == null) {
            return;
        }
        safely(
                e,
                () -> notifications.notify(
                        e.organiserId(),
                        NotificationType.spot_filled,
                        e.gameId(),
                        null,
                        e.replacementId().toString(),
                        (lang, n) -> NotificationTexts.spotNotFilled(lang, g.title(lang), g.start())));
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.NotEnoughPlayers e) {
        GameInfo g = game(e.gameId());
        if (g == null) {
            return;
        }
        safely(
                e,
                () -> notifications.notify(
                        e.organiserId(),
                        NotificationType.not_enough_players,
                        e.gameId(),
                        null,
                        e.gameId().toString(),
                        (lang, n) -> NotificationTexts.notEnoughPlayers(
                                lang, g.title(lang), g.start(), e.players(), e.minimum())));
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.SignUpReminder e) {
        GameInfo g = game(e.gameId());
        if (g == null) {
            return;
        }
        for (UUID member : e.members()) {
            safely(
                    e,
                    () -> notifications.notify(
                            member,
                            NotificationType.sign_up_reminder,
                            e.gameId(),
                            null,
                            e.gameId().toString(),
                            (lang, n) -> NotificationTexts.signUpReminder(lang, g.title(lang), g.start(), g.closes())));
        }
    }

    /** Whether who waits only asks for the spot, because the organiser accepts each player. */
    private boolean asksOrganiser(UUID gameId, UUID user) {
        return !jdbc.queryForList(
                        "SELECT 1 FROM games g JOIN memberships m ON m.game_id = g.id AND m.user_id = :user"
                                + " WHERE g.id = :id AND g.group_id IS NULL AND m.status = 'reserve'"
                                + " AND (g.link_join = 'approval' OR m.source = 'public_list')",
                        Map.of("id", gameId, "user", user),
                        Integer.class)
                .isEmpty();
    }

    /** A position by its singular name; none with positions off or for a generic spot. */
    private record Position(String en, String ro) {
        String in(Language lang) {
            return lang == Language.ro ? ro : en;
        }
    }

    private Position position(String positionId) {
        if (positionId == null) {
            return new Position(null, null);
        }
        List<Position> found = jdbc.query(
                "SELECT singular_en, singular_ro FROM positions WHERE id = :id AND NOT generic",
                Map.of("id", positionId),
                (rs, i) -> new Position(rs.getString("singular_en"), rs.getString("singular_ro")));
        return found.isEmpty() ? new Position(null, null) : found.getFirst();
    }

    private String firstName(UUID userId) {
        List<String> names =
                jdbc.queryForList("SELECT first_name FROM users WHERE id = :id", Map.of("id", userId), String.class);
        return names.isEmpty() ? "?" : names.getFirst();
    }

    private GameInfo game(UUID gameId) {
        List<GameInfo> found = jdbc.query(
                "SELECT f.title_en, f.title_ro, g.starts_at, g.sign_up_closes_at FROM games g"
                        + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                        + " WHERE g.id = :id AND g.starts_at IS NOT NULL",
                Map.of("id", gameId),
                (rs, i) -> {
                    Timestamp closes = rs.getTimestamp("sign_up_closes_at");
                    return new GameInfo(
                            rs.getString("title_en"),
                            rs.getString("title_ro"),
                            rs.getTimestamp("starts_at").toInstant().atZone(GameService.CLUJ),
                            closes == null ? null : closes.toInstant().atZone(GameService.CLUJ));
                });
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
