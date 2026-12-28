package app.courtal.notification;

import app.courtal.game.GameEvents;
import app.courtal.game.GameService;
import app.courtal.management.PlayerBookings;
import app.courtal.user.Language;
import java.sql.Timestamp;
import java.time.ZonedDateTime;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Turns game and roster events into notifications, once the change is committed. Nobody hears about their own action.
 * A failure here is logged and never undoes the change that caused it.
 *
 * <p>The organiser hears when a player leaves or joins from an instant link, and a removed player hears it from the
 * organiser (COURTAL-174). Cancelling a request notifies nobody.
 */
@Component
class GameNotifications {

    private static final Logger log = LoggerFactory.getLogger(GameNotifications.class);

    /** The changes that are emailed every time (COURTAL-364), by their names in {@code GameEdited}. */
    private static final Set<String> WHEN_AND_WHERE = Set.of("startsAt", "lengthMinutes", "venue", "city");

    private final Notifications notifications;
    private final NamedParameterJdbcTemplate jdbc;

    GameNotifications(Notifications notifications, NamedParameterJdbcTemplate jdbc) {
        this.notifications = notifications;
        this.jdbc = jdbc;
    }

    /** What the texts need about a game. */
    private record GameInfo(
            UUID organiserId,
            String organiserName,
            String titleEn,
            String titleRo,
            ZonedDateTime start,
            String venue,
            boolean scheduled) {
        String title(Language lang) {
            return lang == Language.ro ? titleRo : titleEn;
        }

        /** Their first name; "Organizatorul" when they deleted their account, which cancels the game. */
        String organiser(Language lang) {
            return organiserName != null ? organiserName : lang == Language.ro ? "Organizatorul" : "The organiser";
        }
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.JoinRequested e) {
        safely(e, () -> {
            GameInfo g = game(e.gameId());
            if (g.organiserId() == null || g.organiserId().equals(e.userId())) {
                return;
            }
            String name = firstName(e.userId());
            notifications.notify(
                    g.organiserId(),
                    NotificationType.join_request,
                    e.gameId(),
                    null,
                    e.gameId().toString(),
                    (lang, n) -> NotificationTexts.joinRequest(lang, n, name, g.title(lang)));
        });
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.RequestAccepted e) {
        safely(e, () -> answered(e.gameId(), e.userId(), e.by(), true));
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.RequestDeclined e) {
        safely(e, () -> answered(e.gameId(), e.userId(), e.by(), false));
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.GameEdited e) {
        safely(e, () -> {
            GameInfo g = game(e.gameId());
            List<UUID> players = people(e.gameId(), e.changedBy());
            players.removeAll(e.added());
            for (UUID player : players) {
                Set<String> changed = new HashSet<>(e.changes().keySet());
                changed.addAll(unseenChanges(e.gameId(), player));
                notifications.notifyOfChange(
                        player,
                        e.gameId(),
                        !Collections.disjoint(e.changes().keySet(), WHEN_AND_WHERE),
                        (lang, n) -> NotificationTexts.gameChanged(
                                lang, g.organiser(lang), g.title(lang), changed, g.start(), g.venue()));
            }
        });
    }

    /**
     * What else changed since the notification they have not read yet, which this change is added to. Its own first change
     * was made just before it.
     */
    private List<String> unseenChanges(UUID gameId, UUID player) {
        return jdbc.queryForList("""
                SELECT DISTINCT jsonb_object_keys(c.changes)
                FROM game_changes c
                JOIN notifications n ON n.game_id = c.game_id AND n.user_id = :player
                                    AND n.type = 'game_changed' AND n.read_at IS NULL
                WHERE c.game_id = :game AND c.kind = 'edited' AND c.changed_at >= n.created_at - interval '1 minute'
                """, Map.of("game", gameId, "player", player), String.class);
    }

    /** The game goes on without its court (COURTAL-368). A game cancelled together with it says only that. */
    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(PlayerBookings.GameCourtCancelled e) {
        safely(e, () -> {
            GameInfo g = game(e.gameId());
            if (g.organiserId() == null || !g.scheduled()) {
                return;
            }
            for (UUID player : people(e.gameId(), g.organiserId())) {
                notifications.notifyOfChange(
                        player,
                        e.gameId(),
                        true,
                        (lang, n) -> NotificationTexts.gameCourtCancelled(
                                lang, g.organiser(lang), g.title(lang), g.start(), g.venue()));
            }
        });
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.GameCancelled e) {
        safely(e, () -> {
            GameInfo g = game(e.gameId());
            Map<UUID, Integer> paid = new HashMap<>();
            jdbc.query(
                    "SELECT user_id, paid_ron FROM memberships WHERE game_id = :game AND status = 'accepted'"
                            + " AND user_id IS NOT NULL AND paid AND paid_ron > 0",
                    Map.of("game", e.gameId()),
                    (RowCallbackHandler) rs -> paid.put(rs.getObject("user_id", UUID.class), rs.getInt("paid_ron")));
            for (UUID player : people(e.gameId(), e.cancelledBy())) {
                notifications.notify(
                        player,
                        NotificationType.game_cancelled,
                        e.gameId(),
                        null,
                        e.gameId().toString(),
                        (lang, n) -> NotificationTexts.gameCancelled(
                                lang, g.organiser(lang), g.title(lang), g.start(), g.venue(), paid.get(player)));
            }
        });
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.PaymentRequested e) {
        safely(e, () -> {
            GameInfo g = game(e.gameId());
            notifications.notify(
                    e.userId(),
                    e.reminder() ? NotificationType.payment_reminder : NotificationType.payment_request,
                    e.gameId(),
                    null,
                    e.gameId().toString(),
                    (lang, n) -> e.reminder()
                            ? NotificationTexts.paymentReminder(lang, g.organiser(lang), e.amountRon(), g.title(lang))
                            : NotificationTexts.paymentRequest(lang, g.organiser(lang), e.amountRon(), g.title(lang)));
        });
    }

    /** A dropout: the organiser hears at once which spot opened, grouped per game while unread (COURTAL-174). */
    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.PlayerLeft e) {
        safely(e, () -> {
            GameInfo g = game(e.gameId());
            if (g.organiserId() == null || g.organiserId().equals(e.userId())) {
                return;
            }
            String name = firstName(e.userId());
            Position position = position(e.membershipId());
            notifications.notify(
                    g.organiserId(),
                    NotificationType.player_left,
                    e.gameId(),
                    null,
                    e.gameId().toString(),
                    (lang, n) -> NotificationTexts.playerLeft(
                            lang, n, name.equals(GONE) ? null : name, g.title(lang), position.in(lang)));
        });
    }

    /** Only an instant join from the invite link (D2); accepting a request is the organiser's own action. */
    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.PlayerJoined e) {
        safely(e, () -> {
            GameInfo g = game(e.gameId());
            if (g.organiserId() == null || g.organiserId().equals(e.userId())) {
                return;
            }
            String name = firstName(e.userId());
            notifications.notify(
                    g.organiserId(),
                    NotificationType.player_joined,
                    e.gameId(),
                    null,
                    e.gameId().toString(),
                    (lang, n) -> NotificationTexts.playerJoined(lang, n, name, g.title(lang)));
        });
    }

    /**
     * The removed player is told, without a game to open: it is no longer theirs. A friend added by name has no
     * account to tell.
     */
    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.PlayerAdded e) {
        safely(e, () -> {
            GameInfo g = game(e.gameId());
            notifications.notify(
                    e.userId(),
                    NotificationType.added_to_game,
                    e.gameId(),
                    null,
                    e.gameId().toString(),
                    (lang, n) -> NotificationTexts.addedToGame(
                            lang, g.organiser(lang), g.title(lang), g.start(), g.venue()));
        });
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.PlayerRemoved e) {
        safely(e, () -> {
            if (e.userId() == null || e.userId().equals(e.by())) {
                return;
            }
            GameInfo g = game(e.gameId());
            Integer paid = jdbc.query(
                    "SELECT paid_ron FROM memberships WHERE id = :id AND paid",
                    Map.of("id", e.membershipId()),
                    rs -> rs.next() ? (Integer) rs.getObject(1) : null);
            notifications.notify(
                    e.userId(),
                    NotificationType.removed_from_game,
                    null,
                    null,
                    e.gameId().toString(),
                    (lang, n) -> NotificationTexts.removedFromGame(
                            lang, g.organiser(lang), g.title(lang), g.start(), g.venue(), paid));
        });
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.LeftOutWithGroup e) {
        safely(e, () -> {
            GameInfo g = game(e.gameId());
            for (UUID user : e.userIds()) {
                notifications.notify(
                        user,
                        NotificationType.removed_from_game,
                        null,
                        null,
                        e.gameId().toString(),
                        (lang, n) -> NotificationTexts.leftOutWithGroup(
                                lang, e.group(), g.title(lang), g.start(), g.venue()));
            }
        });
    }

    private void answered(UUID gameId, UUID userId, UUID by, boolean accepted) {
        if (userId == null || userId.equals(by)) {
            return;
        }
        GameInfo g = game(gameId);
        notifications.notify(
                userId,
                accepted ? NotificationType.request_accepted : NotificationType.request_declined,
                gameId,
                null,
                gameId.toString(),
                (lang, n) -> accepted
                        ? NotificationTexts.requestAccepted(lang, g.organiser(lang), g.title(lang))
                        : NotificationTexts.requestDeclined(lang, g.organiser(lang), g.title(lang)));
    }

    /** D8: the next game of a series is out; last time's players are asked to confirm their spot. */
    @TransactionalEventListener(fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.NextGameCreated e) {
        safely(e, () -> {
            GameInfo g = game(e.gameId());
            ZonedDateTime start = jdbc.queryForObject(
                            "SELECT starts_at FROM games WHERE id = :id", Map.of("id", e.gameId()), Timestamp.class)
                    .toInstant()
                    .atZone(GameService.CLUJ);
            for (UUID player : e.toConfirm()) {
                notifications.notify(
                        player,
                        NotificationType.next_occurrence,
                        e.gameId(),
                        null,
                        e.gameId().toString(),
                        (lang, n) -> NotificationTexts.nextGame(lang, g.title(lang), start));
            }
        });
    }

    private GameInfo game(UUID gameId) {
        return jdbc.queryForObject(
                "SELECT g.organiser_id, g.status, u.first_name, f.title_en, f.title_ro, g.starts_at,"
                        + " coalesce(v.name, g.custom_venue_name) AS venue FROM games g"
                        + " LEFT JOIN venues v ON v.id = g.venue_id"
                        + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                        + " LEFT JOIN users u ON u.id = g.organiser_id WHERE g.id = :id",
                Map.of("id", gameId),
                (rs, i) -> new GameInfo(
                        rs.getObject("organiser_id", UUID.class),
                        rs.getString("first_name"),
                        rs.getString("title_en"),
                        rs.getString("title_ro"),
                        rs.getTimestamp("starts_at") == null
                                ? null
                                : rs.getTimestamp("starts_at").toInstant().atZone(GameService.CLUJ),
                        rs.getString("venue"),
                        "scheduled".equals(rs.getString("status"))));
    }

    /** A spot's position by its singular name, or none when the game has no named positions or the spot is generic. */
    private record Position(String en, String ro) {
        static final Position NONE = new Position(null, null);

        String in(Language lang) {
            return lang == Language.ro ? ro : en;
        }
    }

    private Position position(UUID membershipId) {
        List<Position> found = jdbc.query(
                "SELECT p.singular_en, p.singular_ro FROM memberships m JOIN games g ON g.id = m.game_id"
                        + " JOIN positions p ON p.id = m.position_id"
                        + " WHERE m.id = :id AND g.positions_enabled AND NOT p.generic",
                Map.of("id", membershipId),
                (rs, i) -> new Position(rs.getString("singular_en"), rs.getString("singular_ro")));
        return found.isEmpty() ? Position.NONE : found.getFirst();
    }

    /** Everyone in the game or waiting to be (also signed up or a reserve), with an account, except {@code except}. */
    private List<UUID> people(UUID gameId, UUID except) {
        return jdbc.queryForList(
                "SELECT DISTINCT user_id FROM memberships WHERE game_id = :game AND user_id IS NOT NULL"
                        + " AND user_id <> :except AND status IN ('requested', 'accepted', 'signed_up', 'reserve')",
                Map.of("game", gameId, "except", except),
                UUID.class);
    }

    /** Instead of the name of someone whose account is deleted. */
    private static final String GONE = "?";

    private String firstName(UUID userId) {
        List<String> names =
                jdbc.queryForList("SELECT first_name FROM users WHERE id = :id", Map.of("id", userId), String.class);
        return names.isEmpty() ? GONE : names.getFirst();
    }

    private static void safely(Object event, Runnable work) {
        try {
            work.run();
        } catch (RuntimeException ex) {
            log.error("Could not notify about {}", event, ex);
        }
    }
}
