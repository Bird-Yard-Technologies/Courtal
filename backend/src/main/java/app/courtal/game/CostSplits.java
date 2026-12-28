package app.courtal.game;

import app.courtal.api.model.AttendanceDto;
import app.courtal.api.model.CostSplitDto;
import app.courtal.api.model.CostSplitInputDto;
import app.courtal.api.model.CostSplitPlayerDto;
import app.courtal.api.model.MyPaymentDto;
import app.courtal.api.model.PaymentMethodDto;
import app.courtal.common.error.ApiException;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Split the cost (decision D9): the organiser sets the court price and how to pay, Courtal works out each share, sends
 * payment requests and reminders, and keeps the Paid marks the organiser sets by hand. No money moves through
 * Courtal.
 *
 * <p>From the game's start the cost split is also the attendance list (F5, COURTAL-155): each player's attendance sits
 * next to Paid. Players who cancelled late are listed too, after the others: they are out of the split (not counted
 * in the filled spots, no new request or reminder) but keep their Paid toggle, so a request sent before they left can
 * still be marked Paid. The organiser may put one back in the split (decision D29 Q6, COURTAL-210): then they count
 * and are asked like a player. It is still only a request, never a charge.
 */
@Service
public class CostSplits {

    private final NamedParameterJdbcTemplate jdbc;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final Attendances attendances;

    CostSplits(
            NamedParameterJdbcTemplate jdbc, ApplicationEventPublisher events, Clock clock, Attendances attendances) {
        this.jdbc = jdbc;
        this.events = events;
        this.clock = clock;
        this.attendances = attendances;
    }

    /**
     * A player whose attendance counts: one with a spot, or one who cancelled late (a {@code left} membership with an
     * attendance record). Use with the membership as {@code m}.
     */
    private static final String CAME_OR_LEFT_LATE = """
            m.role = 'player' AND (m.status = 'accepted' OR (m.status = 'left'
                AND EXISTS (SELECT 1 FROM attendance_records a WHERE a.membership_id = m.id)))
            """;

    /** On the cost split list: those, and whoever had paid before they went, whose money is still to give back. */
    private static final String ON_THE_LIST =
            "(" + CAME_OR_LEFT_LATE + " OR (m.role = 'player' AND m.status IN ('left', 'removed') AND m.paid))";

    /** In the split: everyone with a spot, and the late leavers the organiser included. With the membership as {@code m}. */
    private static final String IN_THE_SPLIT = """
            (m.status = 'accepted' OR (m.status = 'left'
                AND EXISTS (SELECT 1 FROM attendance_records a WHERE a.membership_id = m.id AND a.in_split)))
            """;

    /**
     * What a player with a payment request owes now: the share as it is, since it changes when players come and go, or
     * what they were asked for when they are out of the split. With the game as {@code g}, the membership as {@code m}
     * and the request as {@code r}.
     */
    public static final String OWED_NOW = "CASE WHEN g.price_bani IS NOT NULL AND " + IN_THE_SPLIT
            + " THEN CAST(ceil(CAST(g.price_bani / 100 AS numeric) / (SELECT count(*) FROM memberships c WHERE"
            + " c.game_id = g.id AND " + IN_THE_SPLIT.replace("m.", "c.") + ")) AS integer) ELSE r.amount_ron END";

    /** The share of one person in the split: the price divided by their number, rounded up to the whole RON. */
    static int share(int priceRon, int filledSpots) {
        return (priceRon + filledSpots - 1) / Math.max(filledSpots, 1);
    }

    @Transactional(readOnly = true)
    public CostSplitDto get(UUID me, UUID gameId) {
        own(me, gameId, false);
        return split(gameId, me);
    }

    @Transactional
    public CostSplitDto set(UUID me, UUID gameId, CostSplitInputDto input) {
        Owned game = own(me, gameId, true);
        requireNotCancelled(game);
        String details =
                input.getPaymentDetails() == null || input.getPaymentDetails().isBlank()
                        ? null
                        : input.getPaymentDetails().strip();
        jdbc.update(
                "UPDATE games SET price_bani = :bani, payment_method = :method, payment_details = :details,"
                        + " updated_at = :now WHERE id = :game",
                new MapSqlParameterSource()
                        .addValue("bani", input.getPriceRon() * 100)
                        .addValue("method", input.getMethod().getValue())
                        .addValue("details", details)
                        .addValue("now", now())
                        .addValue("game", gameId));
        // A corrected price: whoever has not paid sees what they owe now, not the old amount (COURTAL-381).
        jdbc.update(
                """
                UPDATE payment_requests r SET amount_ron = :amount, method = :method
                FROM memberships m
                WHERE m.id = r.membership_id AND r.game_id = :game AND NOT m.paid AND
                """ + IN_THE_SPLIT,
                new MapSqlParameterSource()
                        .addValue("amount", share(input.getPriceRon(), filledSpots(gameId)))
                        .addValue("method", input.getMethod().getValue())
                        .addValue("game", gameId));
        // A repeating game: the next games of its series get the same price and way to pay (E10).
        jdbc.update("""
                UPDATE game_series s
                SET template = s.template || jsonb_build_object('priceBani', g.price_bani,
                                                                'paymentMethod', g.payment_method,
                                                                'paymentDetails', g.payment_details)
                FROM games g
                WHERE g.id = :game AND s.id = g.series_id AND s.status <> 'ended'
                """, new MapSqlParameterSource().addValue("game", gameId));
        return split(gameId, me);
    }

    @Transactional
    public CostSplitDto setPaid(UUID me, UUID gameId, UUID membershipId, boolean paid) {
        Owned game = own(me, gameId, true);
        // Marked again after the share changed, they have settled the difference. Out of the split, what they paid
        // stays.
        int updated = jdbc.update(
                "UPDATE memberships m SET paid = :paid, paid_at = CASE WHEN CAST(:paid AS boolean) THEN CAST(:now AS timestamptz) END,"
                        + " paid_ron = CASE WHEN CAST(:paid AS boolean) THEN CASE WHEN " + IN_THE_SPLIT
                        + " THEN CAST(:share AS integer) ELSE coalesce(m.paid_ron,"
                        + " (SELECT r.amount_ron FROM payment_requests r WHERE r.membership_id = m.id),"
                        + " CAST(:share AS integer)) END END, updated_at = :now"
                        + " WHERE m.id = :membership AND m.game_id = :game AND " + ON_THE_LIST,
                new MapSqlParameterSource()
                        .addValue("paid", paid)
                        .addValue("share", game.priceRon() == null ? null : share(game.priceRon(), filledSpots(gameId)))
                        .addValue("now", now())
                        .addValue("membership", membershipId)
                        .addValue("game", gameId));
        if (updated == 0) {
            throw memberNotFound();
        }
        return split(gameId, me);
    }

    /**
     * Includes a late leaver in the split, or leaves them out again (D29 Q6). Only for someone on the list who left
     * after the late time: a player who left earlier is not on it.
     */
    @Transactional
    public CostSplitDto setLateLeaverInSplit(UUID me, UUID gameId, UUID membershipId, boolean inSplit) {
        Owned game = own(me, gameId, true);
        requireNotCancelled(game);
        List<String> status = jdbc.queryForList(
                "SELECT m.status FROM memberships m WHERE m.id = :membership AND m.game_id = :game AND "
                        + CAME_OR_LEFT_LATE,
                Map.of("membership", membershipId, "game", gameId),
                String.class);
        if (status.isEmpty()) {
            throw memberNotFound();
        }
        if (MembershipStatus.accepted.name().equals(status.getFirst())) {
            throw conflict(
                    "not-a-late-leaver",
                    "Not a late leaver",
                    "This player has a spot in the game, so they are always in the split.");
        }
        if (!Attendances.started(GameStatus.valueOf(game.status()), game.startsAt(), clock.instant())) {
            throw memberNotFound(); // late leavers join the list from the game's start
        }
        jdbc.update(
                "UPDATE attendance_records SET in_split = :in WHERE membership_id = :membership",
                Map.of("in", inSplit, "membership", membershipId));
        return split(gameId, me);
    }

    /**
     * "Mark whether a player came" (F5): organiser only, from the game's start until 30 days after it. Works for every
     * game, in a group or not, and for late leavers, whose {@code late_cancel} the organiser can change.
     */
    @Transactional
    public CostSplitDto setAttendance(UUID me, UUID gameId, UUID membershipId, AttendanceDto attendance) {
        Owned game = own(me, gameId, true);
        GameStatus status = GameStatus.valueOf(game.status());
        if (!Attendances.open(status, game.startsAt(), clock.instant())) {
            throw conflict(
                    "attendance-not-open",
                    "Attendance not open",
                    status == GameStatus.cancelled
                            ? "This game was cancelled."
                            : "You can mark who came from the start of the game until 30 days after it.");
        }
        List<UUID> player = jdbc.query(
                "SELECT m.user_id FROM memberships m WHERE m.id = :membership AND m.game_id = :game AND "
                        + CAME_OR_LEFT_LATE,
                Map.of("membership", membershipId, "game", gameId),
                (rs, i) -> rs.getObject("user_id", UUID.class));
        if (player.isEmpty()) {
            throw memberNotFound();
        }
        attendances.set(gameId, membershipId, player.getFirst(), attendance);
        return split(gameId, me);
    }

    /** "Send payment requests": every unpaid player with an account is asked for the share, once. */
    @Transactional
    public CostSplitDto sendRequests(UUID me, UUID gameId) {
        Owned game = own(me, gameId, true);
        requireNotCancelled(game);
        if (game.priceRon() == null) {
            throw conflict("price-not-set", "Price not set", "Set the court price before sending payment requests.");
        }
        if (game.requestsSentAt() != null) {
            throw conflict(
                    "requests-already-sent", "Requests already sent", "Requests are out. Send a reminder instead.");
        }
        ask(game, false, false);
        jdbc.update(
                "UPDATE games SET payment_requests_sent_at = :now WHERE id = :game",
                Map.of("now", now(), "game", gameId));
        events.publishEvent(new GameEvents.PaymentRequestsSent(gameId, false));
        return split(gameId, me);
    }

    /**
     * "Send a reminder": only players with an account who still owe something: the current share, or what is missing
     * when they paid and the share went up since (COURTAL-416).
     */
    @Transactional
    public CostSplitDto sendReminder(UUID me, UUID gameId) {
        Owned game = own(me, gameId, true);
        requireNotCancelled(game);
        if (game.requestsSentAt() == null) {
            throw conflict("requests-not-sent", "No requests yet", "Send payment requests first.");
        }
        if (ask(game, true, false)) {
            events.publishEvent(new GameEvents.PaymentRequestsSent(gameId, true));
        }
        return split(gameId, me);
    }

    @Transactional(readOnly = true)
    public Optional<MyPaymentDto> myPayment(UUID me, UUID gameId) {
        Language lang = language(me);
        Optional<MyPaymentDto> mine = jdbc
                .query(
                        "SELECT " + OWED_NOW + " AS owed, g.status <> 'cancelled' AND " + IN_THE_SPLIT
                                + " AS in_split,\n" + """
                               m.paid_ron, r.method, r.requested_at, m.paid, g.payment_details,
                               coalesce(o.first_name, '?') AS organiser, f.title_en, f.title_ro
                        FROM payment_requests r
                        JOIN memberships m ON m.id = r.membership_id
                        JOIN games g ON g.id = r.game_id
                        JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id
                        LEFT JOIN users o ON o.id = g.organiser_id
                        WHERE r.game_id = :game AND r.user_id = :me
                        """,
                        Map.of("game", gameId, "me", me),
                        (rs, i) -> withPaid(
                                new MyPaymentDto(
                                        gameId,
                                        lang == Language.ro ? rs.getString("title_ro") : rs.getString("title_en"),
                                        rs.getString("organiser"),
                                        rs.getInt("owed"),
                                        PaymentMethodDto.fromValue(rs.getString("method")),
                                        rs.getString("payment_details"),
                                        rs.getBoolean("paid"),
                                        rs.getTimestamp("requested_at")
                                                .toInstant()
                                                .atOffset(ZoneOffset.UTC)),
                                (Integer) rs.getObject("paid_ron"),
                                rs.getBoolean("in_split")))
                .stream()
                .findFirst();
        // Having none is normal for someone in the game. A stranger must not learn that the game exists.
        if (mine.isEmpty()
                && jdbc.queryForList(
                                "SELECT 1 FROM memberships WHERE game_id = :game AND user_id = :me LIMIT 1",
                                Map.of("game", gameId, "me", me),
                                Integer.class)
                        .isEmpty()) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND,
                    "payment-not-found",
                    "No payment request",
                    "You have no payment request for this game.");
        }
        return mine;
    }

    /**
     * A player who had paid, or was asked to, and is in the game again: with a new membership, which takes over the
     * Paid mark and the request (COURTAL-395). Friends added by name are taken out and put in again when the game is
     * edited, so they are matched by name.
     */
    @Transactional
    public void takeOver(UUID gameId) {
        String again = """
                WITH places AS (
                    SELECT m.*, row_number() OVER (
                        PARTITION BY m.status = 'accepted', m.user_id, m.guest_name ORDER BY m.created_at, m.id) AS n
                    FROM memberships m
                    WHERE m.game_id = :game AND m.role = 'player' AND (m.status = 'accepted' AND NOT m.paid
                        OR m.status IN ('left', 'removed') AND %s)
                ), again AS (
                    SELECT a.id AS now_id, b.id AS old_id, b.paid_at, b.paid_ron
                    FROM places a JOIN places b ON a.status = 'accepted' AND b.status <> 'accepted' AND a.n = b.n
                        AND a.user_id IS NOT DISTINCT FROM b.user_id
                        AND (a.user_id IS NOT NULL OR a.guest_name = b.guest_name)
                )
                """;
        Map<String, Object> game = Map.of("game", gameId);
        jdbc.update(again.formatted("m.paid") + """
                , moved AS (
                    UPDATE memberships m SET paid = TRUE, paid_at = again.paid_at, paid_ron = again.paid_ron
                    FROM again WHERE m.id = again.now_id
                )
                UPDATE memberships m SET paid = FALSE, paid_at = NULL, paid_ron = NULL
                FROM again WHERE m.id = again.old_id
                """, game);
        jdbc.update(
                again.replace("AND NOT m.paid", "")
                                .formatted("EXISTS (SELECT 1 FROM payment_requests r WHERE r.membership_id = m.id)")
                        + """
                UPDATE payment_requests r SET membership_id = again.now_id
                FROM again
                WHERE r.membership_id = again.old_id
                  AND NOT EXISTS (SELECT 1 FROM payment_requests x WHERE x.membership_id = again.now_id)
                """,
                game);
    }

    /**
     * Somebody has a place now. When the payment requests are out they are asked too, instead of waiting for the
     * organiser to send a reminder (COURTAL-402).
     */
    private void cameIn(UUID gameId) {
        takeOver(gameId);
        List<UUID> organiser = jdbc.queryForList(
                "SELECT organiser_id FROM games WHERE id = :game AND organiser_id IS NOT NULL AND price_bani IS NOT NULL"
                        + " AND payment_requests_sent_at IS NOT NULL AND status <> 'cancelled'",
                Map.of("game", gameId),
                UUID.class);
        if (!organiser.isEmpty()) {
            ask(own(organiser.getFirst(), gameId, false), false, true);
        }
    }

    @EventListener
    public void on(GameEvents.PlayerAdded e) {
        cameIn(e.gameId());
    }

    @EventListener
    public void on(GameEvents.PlayerJoined e) {
        cameIn(e.gameId());
    }

    @EventListener
    public void on(GameEvents.RequestAccepted e) {
        cameIn(e.gameId());
    }

    @EventListener
    public void on(GameEvents.SpotGiven e) {
        cameIn(e.gameId());
    }

    @EventListener
    public void on(GameEvents.SpotFilled e) {
        cameIn(e.gameId());
    }

    // ---------------------------------------------------------------- helpers

    /** What they paid, and how far that is from their share now: more is to give back, less is still to pay. */
    private static MyPaymentDto withPaid(MyPaymentDto payment, Integer paidRon, boolean inSplit) {
        return payment.paidRon(paidRon).differenceRon(difference(paidRon, inSplit ? payment.getAmountRon() : 0));
    }

    private static Integer difference(Integer paidRon, Integer owed) {
        return paidRon == null || owed == null ? null : paidRon - owed;
    }

    private record Owned(
            UUID id, String status, Integer priceRon, String method, Instant requestsSentAt, Instant startsAt) {}

    /** The game, if {@code me} organises it; locked when it is about to change. To anyone else it does not exist. */
    private Owned own(UUID me, UUID gameId, boolean lock) {
        return jdbc
                .query(
                        "SELECT id, status, price_bani, payment_method, payment_requests_sent_at, starts_at FROM games"
                                + " WHERE id = :game AND organiser_id = :me" + (lock ? " FOR UPDATE" : ""),
                        Map.of("game", gameId, "me", me),
                        (rs, i) -> {
                            Integer bani = (Integer) rs.getObject("price_bani");
                            Timestamp sent = rs.getTimestamp("payment_requests_sent_at");
                            Timestamp starts = rs.getTimestamp("starts_at");
                            return new Owned(
                                    rs.getObject("id", UUID.class),
                                    rs.getString("status"),
                                    bani == null ? null : bani / 100,
                                    rs.getString("payment_method"),
                                    sent == null ? null : sent.toInstant(),
                                    starts == null ? null : starts.toInstant());
                        })
                .stream()
                .findFirst()
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "game-not-found",
                        "Game not found",
                        "This game does not exist or is not yours."));
    }

    /**
     * Asks every unpaid player with an account for the current share; a reminder updates existing requests. {@code
     * onlyNew}: only those not asked before. Returns whether anybody was asked.
     */
    private boolean ask(Owned game, boolean reminder, boolean onlyNew) {
        int share = share(game.priceRon(), filledSpots(game.id()));
        Timestamp now = now();
        record Target(UUID membershipId, UUID userId, boolean requested, int paidRon) {}
        List<Target> targets = jdbc.query(
                """
                SELECT m.id, m.user_id, r.membership_id IS NOT NULL AS requested,
                       CASE WHEN m.paid THEN m.paid_ron ELSE 0 END AS paid_ron
                FROM memberships m LEFT JOIN payment_requests r ON r.membership_id = m.id
                WHERE m.game_id = :game AND m.role = 'player' AND m.user_id IS NOT NULL
                  AND (NOT m.paid OR CAST(:reminder AS boolean) AND m.paid_ron < :share) AND
                """ + IN_THE_SPLIT,
                Map.of("game", game.id(), "reminder", reminder, "share", share),
                (rs, i) -> new Target(
                        rs.getObject("id", UUID.class),
                        rs.getObject("user_id", UUID.class),
                        rs.getBoolean("requested"),
                        rs.getInt("paid_ron")));
        boolean asked = false;
        for (Target t : targets) {
            if (onlyNew && t.requested()) {
                continue;
            }
            asked = true;
            MapSqlParameterSource p = new MapSqlParameterSource()
                    .addValue("membership", t.membershipId())
                    .addValue("game", game.id())
                    .addValue("user", t.userId())
                    .addValue("amount", share)
                    .addValue("method", game.method())
                    .addValue("now", now);
            if (t.requested()) {
                jdbc.update(
                        "UPDATE payment_requests SET amount_ron = :amount, method = :method, reminded_at = :now"
                                + " WHERE membership_id = :membership",
                        p);
            } else {
                jdbc.update(
                        "INSERT INTO payment_requests (membership_id, game_id, user_id, amount_ron, method, requested_at)"
                                + " VALUES (:membership, :game, :user, :amount, :method, :now)",
                        p);
            }
            events.publishEvent(new GameEvents.PaymentRequested(
                    game.id(), t.userId(), share - t.paidRon(), reminder && (t.requested() || t.paidRon() > 0)));
        }
        return asked;
    }

    private CostSplitDto split(UUID gameId, UUID me) {
        Language lang = language(me);
        record Row(
                Integer priceRon, String method, String details, Timestamp sentAt, String status, Timestamp startsAt) {}
        Row game = jdbc.queryForObject(
                "SELECT price_bani, payment_method, payment_details, payment_requests_sent_at, status, starts_at"
                        + " FROM games WHERE id = :game",
                Map.of("game", gameId),
                (rs, i) -> {
                    Integer bani = (Integer) rs.getObject("price_bani");
                    return new Row(
                            bani == null ? null : bani / 100,
                            rs.getString("payment_method"),
                            rs.getString("payment_details"),
                            rs.getTimestamp("payment_requests_sent_at"),
                            rs.getString("status"),
                            rs.getTimestamp("starts_at"));
                });
        // Nobody owes anything for a cancelled game: what is left is the money to give back (COURTAL-416).
        boolean cancelled = "cancelled".equals(game.status());
        int filled = filledSpots(gameId);
        Integer share = game.priceRon() == null ? null : share(game.priceRon(), filled);
        // Attendance from the start; late leavers are listed from then too, after the others.
        boolean started = Attendances.started(
                GameStatus.valueOf(game.status()),
                game.startsAt() == null ? null : game.startsAt().toInstant(),
                clock.instant());
        List<CostSplitPlayerDto> players = jdbc.query(
                """
                SELECT m.id, m.user_id, m.paid, m.paid_ron, m.status = 'left' AND a.membership_id IS NOT NULL AS late_leaver,
                       m.status <> 'accepted' AS gone, r.membership_id IS NOT NULL AS requested,
                       coalesce(u.first_name, m.guest_name) AS name, a.attendance, coalesce(a.in_split, false) AS included
                FROM memberships m
                LEFT JOIN users u ON u.id = m.user_id
                LEFT JOIN payment_requests r ON r.membership_id = m.id
                LEFT JOIN attendance_records a ON a.membership_id = m.id
                WHERE m.game_id = :game AND m.role = 'player' AND (m.paid OR NOT CAST(:cancelled AS boolean))
                  AND (m.status = 'accepted' OR (m.status = 'left' AND a.membership_id IS NOT NULL
                       AND (CAST(:started AS boolean) OR a.in_split))
                       OR (m.status IN ('left', 'removed') AND m.paid))
                ORDER BY m.status <> 'accepted', m.created_at, m.id
                """,
                new MapSqlParameterSource()
                        .addValue("game", gameId)
                        .addValue("started", started)
                        .addValue("cancelled", cancelled),
                (rs, i) -> {
                    String name = rs.getString("name");
                    String attendance = rs.getString("attendance");
                    boolean lateLeaver = rs.getBoolean("late_leaver");
                    boolean gone = rs.getBoolean("gone");
                    boolean inSplit = !cancelled && (!gone || rs.getBoolean("included"));
                    Integer paidRon = (Integer) rs.getObject("paid_ron");
                    return new CostSplitPlayerDto(
                                    rs.getObject("id", UUID.class),
                                    rs.getObject("user_id", UUID.class),
                                    name != null ? name : lang == Language.ro ? "Fost jucător" : "Former player",
                                    rs.getBoolean("paid"),
                                    rs.getBoolean("requested"),
                                    lateLeaver,
                                    inSplit,
                                    !started || (gone && !lateLeaver)
                                            ? null
                                            : attendance == null
                                                    ? AttendanceDto.CAME
                                                    : AttendanceDto.fromValue(attendance))
                            .left(gone)
                            .paidRon(paidRon)
                            .differenceRon(difference(paidRon, inSplit ? share : Integer.valueOf(0)));
                });
        OffsetDateTime sent =
                game.sentAt() == null ? null : game.sentAt().toInstant().atOffset(ZoneOffset.UTC);
        return new CostSplitDto(
                game.priceRon(),
                game.method() == null ? null : PaymentMethodDto.fromValue(game.method()),
                game.details(),
                filled,
                share,
                sent,
                players);
    }

    /** How many people the price is divided by. */
    private int filledSpots(UUID gameId) {
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM memberships m WHERE m.game_id = :game AND " + IN_THE_SPLIT,
                Map.of("game", gameId),
                Integer.class);
        return n == null ? 0 : n;
    }

    private static void requireNotCancelled(Owned game) {
        if ("cancelled".equals(game.status())) {
            throw conflict("game-cancelled", "Game cancelled", "This game was cancelled.");
        }
    }

    private static ApiException memberNotFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND, "member-not-found", "Player not found", "This person is not in this game.");
    }

    private static ApiException conflict(String type, String title, String detail) {
        return new ApiException(HttpStatus.CONFLICT, type, title, detail);
    }

    /** The screen's language, or else the account's. */
    private Language language(UUID me) {
        return RequestLanguage.or(() -> {
            List<String> found =
                    jdbc.queryForList("SELECT language FROM users WHERE id = :id", Map.of("id", me), String.class);
            return found.isEmpty() ? Language.en : Language.valueOf(found.getFirst());
        });
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MICROS));
    }
}
