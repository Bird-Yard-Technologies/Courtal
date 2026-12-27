package app.courtal.notification;

import app.courtal.game.GameService;
import app.courtal.user.Language;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Reminds people of their games (COURTAL-175, decision D29 Q5): the evening before, at {@link #EVENING} in Cluj, and
 * {@link #BEFORE} before the start. Every accepted player and the organiser get them, for games with a day and time
 * that are not cancelled. Players of a repeating game who have not confirmed this week (D8) are asked once, the evening
 * before, to confirm or leave, instead of being reminded; the organiser hears how many have not confirmed.
 *
 * <p>A game with a booked court follows the court's times instead, 24 hours and 3 hours before (D35, {@link
 * CourtReminderTimes}). Whoever booked the court is reminded of the booking, not of the game as well.
 *
 * <p>A reminder is never late: it is skipped when its time had already passed when the person got their spot or the
 * game got its time ({@code memberships.spot_at} and {@code games.time_set_at}, kept by triggers), and dropped when the
 * job comes more than {@link #AT_MOST_LATE} after it. Each goes once per game time, person and kind, claimed in {@code
 * game_reminders} in the same transaction as the notification, so the job is safe to run twice and on several
 * backends. Email and push follow the person's settings, like every notification.
 */
@Component
public class GameReminders {

    /** The evening before a game: this local time in Cluj, on the day before. Chosen for COURTAL-175. */
    static final LocalTime EVENING = LocalTime.of(19, 0);

    /** D29, Q5: the second reminder goes this long before the start. */
    static final Duration BEFORE = Duration.ofHours(2);

    /** A reminder the job reaches later than this after its time, after a restart for example, is not sent. */
    static final Duration AT_MOST_LATE = Duration.ofHours(1);

    /** The evening before is at most 29 hours before a game, 30 across a clock change; with a court it can be more. */
    private static final Duration LOOK_AHEAD = CourtReminderTimes.LOOK_AHEAD;

    private static final Logger log = LoggerFactory.getLogger(GameReminders.class);

    /** Which reminder is due. */
    enum Moment {
        EVENING_BEFORE,
        HOURS_BEFORE
    }

    /** A reminder due now, and the time it was due. */
    record Due(Moment moment, Instant at) {}

    /** What is stored in {@code game_reminders.kind}. */
    private enum Kind {
        evening,
        two_hours,
        confirm,
        not_confirmed
    }

    /**
     * @param court whether a court is booked for it
     * @param courtBookedBy the account that booked the court, or {@code null}
     */
    private record GameRow(
            UUID id,
            Instant startsAt,
            Instant timeSetAt,
            String titleEn,
            String titleRo,
            String venue,
            boolean court,
            UUID courtBookedBy) {

        Due due(Instant now) {
            if (!court) {
                return GameReminders.due(startsAt, now);
            }
            CourtReminderTimes.Due due = CourtReminderTimes.due(startsAt, now);
            return due == null
                    ? null
                    : new Due(
                            due.moment() == CourtReminderTimes.Moment.day ? Moment.EVENING_BEFORE : Moment.HOURS_BEFORE,
                            due.at());
        }

        String title(Language lang) {
            return lang == Language.ro ? titleRo : titleEn;
        }
    }

    private record Member(UUID userId, boolean organiser, boolean confirmed, Instant spotAt) {}

    private final NamedParameterJdbcTemplate jdbc;
    private final Notifications notifications;
    private final TransactionTemplate tx;
    private final Clock clock;

    GameReminders(
            NamedParameterJdbcTemplate jdbc,
            Notifications notifications,
            PlatformTransactionManager transactions,
            Clock clock) {
        this.jdbc = jdbc;
        this.notifications = notifications;
        this.tx = new TransactionTemplate(transactions);
        this.clock = clock;
    }

    @Scheduled(
            fixedDelayString = "${courtal.notifications.remind-every:1m}",
            initialDelayString = "${courtal.notifications.remind-every:1m}")
    public void run() {
        try {
            int sent = sendDue(clock.instant());
            if (sent > 0) {
                log.info("Sent {} game reminders", sent);
            }
        } catch (RuntimeException e) {
            log.warn("Sending game reminders failed", e);
        }
    }

    /** The evening before a game starting at {@code start}: {@link #EVENING} in Cluj on the day before. */
    static Instant eveningBefore(Instant start) {
        return start.atZone(GameService.CLUJ)
                .toLocalDate()
                .minusDays(1)
                .atTime(EVENING)
                .atZone(GameService.CLUJ)
                .toInstant();
    }

    /** The reminder due at {@code now} for a game starting at {@code start}, or {@code null}. */
    static Due due(Instant start, Instant now) {
        if (!now.isBefore(start)) {
            return null;
        }
        Instant hoursBefore = start.minus(BEFORE);
        if (!now.isBefore(hoursBefore)) {
            return now.isBefore(hoursBefore.plus(AT_MOST_LATE)) ? new Due(Moment.HOURS_BEFORE, hoursBefore) : null;
        }
        Instant evening = eveningBefore(start);
        // The evening before never comes within 2 hours of the start; the check keeps it so if EVENING ever moves.
        if (!now.isBefore(evening) && now.isBefore(evening.plus(AT_MOST_LATE)) && evening.isBefore(hoursBefore)) {
            return new Due(Moment.EVENING_BEFORE, evening);
        }
        return null;
    }

    /** Sends the reminders due at {@code now}; returns how many went out. */
    public int sendDue(Instant now) {
        List<GameRow> games = jdbc.query(
                """
                SELECT g.id, g.starts_at, coalesce(g.time_set_at, g.updated_at) AS time_set_at, f.title_en, f.title_ro,
                       coalesce(v.name, g.custom_venue_name) AS venue, b.id IS NOT NULL AS court,
                       coalesce(b.user_id, l.user_id) AS court_booked_by
                FROM games g
                JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id
                LEFT JOIN venues v ON v.id = g.venue_id
                LEFT JOIN court_bookings b ON b.id = g.court_booking_id AND b.status = 'confirmed'
                LEFT JOIN whatsapp_links l ON b.user_id IS NULL AND '+' || l.phone = b.customer_phone
                WHERE g.status = 'scheduled' AND g.starts_at > :now AND g.starts_at <= :until
                ORDER BY g.starts_at
                """,
                new MapSqlParameterSource()
                        .addValue("now", Timestamp.from(now))
                        .addValue("until", Timestamp.from(now.plus(LOOK_AHEAD))),
                (rs, i) -> new GameRow(
                        rs.getObject("id", UUID.class),
                        rs.getTimestamp("starts_at").toInstant(),
                        rs.getTimestamp("time_set_at").toInstant(),
                        rs.getString("title_en"),
                        rs.getString("title_ro"),
                        rs.getString("venue"),
                        rs.getBoolean("court"),
                        rs.getObject("court_booked_by", UUID.class)));
        int sent = 0;
        for (GameRow game : games) {
            Due due = game.due(now);
            if (due == null || game.timeSetAt().isAfter(due.at())) {
                continue;
            }
            sent += remind(game, due, now);
        }
        return sent;
    }

    private int remind(GameRow game, Due due, Instant now) {
        List<Member> members = jdbc.query(
                """
                SELECT user_id, role, confirmed, coalesce(spot_at, updated_at) AS spot_at FROM memberships
                WHERE game_id = :game AND status = 'accepted' AND user_id IS NOT NULL
                """,
                Map.of("game", game.id()),
                (rs, i) -> new Member(
                        rs.getObject("user_id", UUID.class),
                        rs.getString("role").equals("organiser"),
                        rs.getBoolean("confirmed"),
                        rs.getTimestamp("spot_at").toInstant()));
        ZonedDateTime start = game.startsAt().atZone(GameService.CLUJ);
        LocalDate today = now.atZone(GameService.CLUJ).toLocalDate();
        int notConfirmed = (int)
                members.stream().filter(m -> !m.organiser() && !m.confirmed()).count();
        int sent = 0;
        for (Member m : members) {
            if (m.spotAt().isAfter(due.at())) {
                continue;
            }
            boolean toConfirm = !m.organiser() && !m.confirmed();
            boolean remindedOfCourt = m.userId().equals(game.courtBookedBy());
            if (due.moment() == Moment.HOURS_BEFORE) {
                if (!toConfirm && !remindedOfCourt) {
                    long minutesLeft = Duration.between(now, game.startsAt()).toMinutes();
                    // An early game's second reminder goes the evening before (D35).
                    boolean soon = minutesLeft <= CourtReminderTimes.HOURS_BEFORE.toMinutes();
                    sent += send(
                            game,
                            m.userId(),
                            Kind.two_hours,
                            NotificationType.game_reminder,
                            (lang, n) -> soon
                                    ? NotificationTexts.gameStartsSoon(lang, game.title(lang), start, minutesLeft)
                                    : NotificationTexts.gameReminder(
                                            lang, game.title(lang), start, today, game.venue()));
                }
                continue;
            }
            if (toConfirm) {
                sent += send(
                        game,
                        m.userId(),
                        Kind.confirm,
                        NotificationType.confirm_reminder,
                        (lang, n) -> NotificationTexts.confirmReminder(lang, game.title(lang), start, today));
            } else if (!remindedOfCourt) {
                sent += send(
                        game,
                        m.userId(),
                        Kind.evening,
                        NotificationType.game_reminder,
                        (lang, n) ->
                                NotificationTexts.gameReminder(lang, game.title(lang), start, today, game.venue()));
            }
            if (m.organiser() && notConfirmed > 0) {
                sent += send(
                        game,
                        m.userId(),
                        Kind.not_confirmed,
                        NotificationType.confirm_reminder,
                        (lang, n) ->
                                NotificationTexts.notConfirmed(lang, notConfirmed, game.title(lang), start, today));
            }
        }
        return sent;
    }

    /**
     * Claims the reminder and notifies, in one transaction: a second run, or another backend, finds it claimed. A
     * failure is logged and tried again on the next run. Returns 1 when sent.
     */
    private int send(GameRow game, UUID userId, Kind kind, NotificationType type, Notifications.Text text) {
        try {
            Boolean claimed = tx.execute(status -> {
                int rows = jdbc.update(
                        """
                        INSERT INTO game_reminders (game_id, user_id, kind, starts_at, sent_at)
                        VALUES (:game, :user, :kind, :startsAt, :now)
                        ON CONFLICT DO NOTHING
                        """,
                        new MapSqlParameterSource()
                                .addValue("game", game.id())
                                .addValue("user", userId)
                                .addValue("kind", kind.name())
                                .addValue("startsAt", Timestamp.from(game.startsAt()))
                                .addValue("now", Timestamp.from(clock.instant())));
                if (rows == 0) {
                    return false;
                }
                notifications.notify(userId, type, game.id(), null, game.id() + ":" + kind.name(), text);
                return true;
            });
            return Boolean.TRUE.equals(claimed) ? 1 : 0;
        } catch (RuntimeException e) {
            log.warn("Could not send the {} reminder of game {} to {}", kind, game.id(), userId, e);
            return 0;
        }
    }
}
