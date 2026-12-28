package app.courtal.game;

import app.courtal.api.model.GameSignUpDto;
import app.courtal.api.model.OpenPositionDto;
import app.courtal.api.model.SignUpEntryDto;
import app.courtal.api.model.SignUpLeaverDto;
import app.courtal.api.model.SignUpListDto;
import app.courtal.api.model.SignUpPersonDto;
import app.courtal.api.model.SignUpReasonDto;
import app.courtal.api.model.SignUpRuleDto;
import app.courtal.api.model.SignUpStateDto;
import app.courtal.api.model.SubgroupDto;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.text.Initials;
import app.courtal.group.GroupEvents;
import app.courtal.group.GroupSignUp;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sign-up with deadlines for the games of a group (P12-S4, F3). Each game of a group gets three times from the group's
 * settings: sign-up opens ({@code sign_up_open} to the members), it closes and the list is decided ({@code
 * sign_up_result} to everyone who signed up), and later leaving with a spot is a late cancellation.
 *
 * <p>Members answer with a membership of their own: {@code signed_up} until the list is decided, then {@code accepted}
 * or {@code reserve}; {@code declined_week} for "Not this week". Who gets the spots is the group's rule; until
 * COURTAL-157 every group gives them first come, first served: a spot is given as soon as someone signs up, while there
 * is one, and a spot that opens before the list is decided goes to the first one waiting. After the list is decided, a
 * new sign-up takes a free spot straight away or goes to the end of the reserves.
 *
 * <p>The steps are taken by a job every minute, and also at once whenever someone acts on the game, so the list is
 * never acted on in a stale state. Each step is taken once, under the game's row lock.
 */
@Service
public class SignUps {

    private static final Logger log = LoggerFactory.getLogger(SignUps.class);

    private final GameRepository games;
    private final GroupSignUp groups;
    private final ReferenceData reference;
    private final PlayerStats stats;
    private final Attendances attendances;
    private final ApplicationEventPublisher events;
    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;
    private final TransactionTemplate tx;
    private final Replacements replacements;

    SignUps(
            GameRepository games,
            GroupSignUp groups,
            ReferenceData reference,
            PlayerStats stats,
            Attendances attendances,
            ApplicationEventPublisher events,
            NamedParameterJdbcTemplate jdbc,
            Clock clock,
            PlatformTransactionManager transactions,
            Replacements replacements) {
        this.games = games;
        this.groups = groups;
        this.reference = reference;
        this.stats = stats;
        this.attendances = attendances;
        this.events = events;
        this.jdbc = jdbc;
        this.clock = clock;
        this.tx = new TransactionTemplate(transactions);
        this.replacements = replacements;
    }

    // ---------------------------------------------------------------- the times

    /** A new game of a group gets its times, in the transaction that creates it. */
    @EventListener
    public void on(GameEvents.GameCreated e) {
        games.findById(e.gameId()).ifPresent(game -> {
            if (game.getGroupId() != null) {
                setTimes(game, true, true);
                games.saveAndFlush(game);
            }
        });
    }

    /**
     * A moved game, or one linked to a group, gets new times: all of them before sign-up opens, the close and the late
     * time before the list is decided, and the late time after that.
     */
    @EventListener
    public void on(GameEvents.GameEdited e) {
        games.findById(e.gameId()).ifPresent(game -> {
            if (game.getGroupId() == null
                    && (e.changes().containsKey("format") || e.changes().containsKey("positionsEnabled"))) {
                replacements.moreRoom(game);
            }
            if (game.getGroupId() != null && game.getStatus() == GameStatus.scheduled) {
                setTimes(game, game.getSignUpOpenedAt() == null, game.getSignUpDecidedAt() == null);
                games.saveAndFlush(game);
                if (e.changes().containsKey("format") || e.changes().containsKey("positionsEnabled")) {
                    placesChanged(game);
                }
            }
        });
    }

    /**
     * The game has room for more people than before (COURTAL-402): before the list is decided the first ones waiting are
     * in at once, and after that each new place is offered to the reserves, as when somebody leaves.
     */
    private void placesChanged(Game game) {
        if (game.getSignUpOpenedAt() == null) {
            return;
        }
        fillBeforeClose(game);
        List<String> positions = game.isPositionsEnabled()
                ? rows(game).stream().map(FormatPosition::positionId).toList()
                : List.of("");
        for (String position : positions) {
            long reserves = game.getMemberships().stream()
                    .filter(m -> m.getStatus() == MembershipStatus.reserve)
                    .filter(m -> !game.isPositionsEnabled() || position.equals(m.getPositionId()))
                    .count();
            String key = game.isPositionsEnabled() ? position : null;
            for (long i = Math.min(reserves, replacements.free(game, key)); i > 0; i--) {
                replacements.spotOpened(game, key);
            }
        }
    }

    /**
     * The group goes and its games stay: whoever was waiting gets a place that is still free, first come, and the others
     * hear that they are not waiting any more (COURTAL-402).
     */
    @EventListener
    public void on(GroupEvents.Deleting e) {
        List<UUID> ids = jdbc.queryForList(
                "SELECT id FROM games WHERE group_id = :group AND status = 'scheduled'"
                        + " AND (starts_at IS NULL OR starts_at > :now) ORDER BY id",
                Map.of("group", e.groupId(), "now", Timestamp.from(clock.instant())),
                UUID.class);
        for (UUID id : ids) {
            games.lockById(id).ifPresent(game -> withoutItsGroup(game, e.name()));
        }
    }

    private void withoutItsGroup(Game game, String group) {
        List<Membership> waiting = new ArrayList<>(game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.reserve)
                .sorted(Comparator.comparing(
                        Membership::getReserveRank, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList());
        waiting.addAll(waiting(game));
        List<UUID> out = new ArrayList<>();
        for (Membership m : waiting) {
            if (Replacements.rawFree(game, rows(game), game.isPositionsEnabled() ? m.getPositionId() : null) > 0) {
                give(game, m, SignUpReasonDto.SIGN_UP_ORDER);
                tellTheyAreIn(game, m);
            } else {
                m.setStatus(MembershipStatus.left);
                m.setReserveRank(null);
                out.add(m.getUserId());
            }
        }
        games.saveAndFlush(game);
        if (!out.isEmpty()) {
            events.publishEvent(new GameEvents.LeftOutWithGroup(game.getId(), group, out));
        }
    }

    /** New settings apply from the next game of the group whose sign-up has not opened yet. */
    @EventListener
    public void on(GroupEvents.SignUpSettingsChanged e) {
        List<UUID> ids = jdbc.queryForList(
                "SELECT id FROM games WHERE group_id = :group AND status = 'scheduled' AND sign_up_opened_at IS NULL"
                        + " AND starts_at IS NOT NULL",
                Map.of("group", e.groupId()),
                UUID.class);
        for (UUID id : ids) {
            games.findById(id).ifPresent(game -> {
                setTimes(game, true, true);
                games.saveAndFlush(game);
            });
        }
    }

    /** Once a game's times are committed, the steps already due are taken at once. */
    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void after(GameEvents.GameCreated e) {
        catchUpSafely(e.gameId());
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void after(GameEvents.GameEdited e) {
        catchUpSafely(e.gameId());
    }

    @TransactionalEventListener
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void after(GroupEvents.SignUpSettingsChanged e) {
        jdbc.queryForList(
                        "SELECT id FROM games WHERE group_id = :group AND status = 'scheduled'"
                                + " AND sign_up_decided_at IS NULL AND sign_up_opens_at <= :now",
                        new MapSqlParameterSource()
                                .addValue("group", e.groupId())
                                .addValue("now", Timestamp.from(clock.instant())),
                        UUID.class)
                .forEach(this::catchUpSafely);
    }

    private void setTimes(Game game, boolean opens, boolean closes) {
        Instant created = game.getCreatedAt() == null ? clock.instant() : game.getCreatedAt();
        groups.times(game.getGroupId(), game.getStartsAt(), created)
                .ifPresent(t -> game.setSignUpTimes(
                        opens || game.getSignUpOpensAt() == null ? t.opensAt() : game.getSignUpOpensAt(),
                        closes || game.getSignUpClosesAt() == null ? t.closesAt() : game.getSignUpClosesAt(),
                        t.lateAfter()));
        if (opens && game.getStartsAt() != null) {
            // Before sign-up opens, the rotation's priority follows the group's settings.
            GroupSignUp.Rules rules = groups.rules(game.getGroupId());
            game.setSignUpPriority(null);
            if ("rotation".equals(rules.rule())) {
                priority(game, rules.subgroupCount());
            }
        }
    }

    // ---------------------------------------------------------------- the steps

    /**
     * Takes every step that is due, as the job does each minute: opens sign-up and decides lists. Each game is done in
     * a transaction of its own, under its row lock, so running twice at once changes nothing. Returns how many games
     * it moved on.
     */
    public int advanceDue() {
        List<UUID> due = jdbc.queryForList("""
                SELECT id FROM games
                WHERE group_id IS NOT NULL AND status = 'scheduled' AND sign_up_decided_at IS NULL
                  AND sign_up_opens_at <= :now AND (sign_up_opened_at IS NULL OR sign_up_closes_at <= :now)
                ORDER BY sign_up_opens_at
                """, Map.of("now", Timestamp.from(clock.instant())), UUID.class);
        int moved = 0;
        for (UUID id : due) {
            try {
                Boolean done =
                        tx.execute(s -> games.lockById(id).map(this::catchUp).orElse(false));
                if (Boolean.TRUE.equals(done)) {
                    moved++;
                }
            } catch (RuntimeException e) {
                log.warn("Could not take the sign-up steps of game {}", id, e);
            }
        }
        return moved;
    }

    private void catchUpSafely(UUID gameId) {
        try {
            games.lockById(gameId).ifPresent(this::catchUp);
        } catch (RuntimeException e) {
            log.warn("Could not take the sign-up steps of game {}", gameId, e);
        }
    }

    /** Takes the steps that are due for a locked game of a group. Returns whether it took one. */
    boolean catchUp(Game game) {
        if (game.getGroupId() == null
                || game.getSignUpOpensAt() == null
                || game.getStatus() != GameStatus.scheduled
                || game.getSignUpDecidedAt() != null) {
            return false;
        }
        Instant now = clock.instant();
        boolean started = game.getStartsAt() != null && !game.getStartsAt().isAfter(now);
        boolean moved = false;
        if (game.getSignUpOpenedAt() == null && !now.isBefore(game.getSignUpOpensAt())) {
            game.setSignUpOpenedAt(now);
            moved = true;
            if (!started) {
                Set<UUID> answered = new HashSet<>();
                game.getMemberships().forEach(m -> answered.add(m.getUserId()));
                List<UUID> told = groups.members(game.getGroupId()).stream()
                        .filter(u -> !answered.contains(u) && !u.equals(game.getOrganiserId()))
                        .toList();
                events.publishEvent(new GameEvents.SignUpOpened(game.getId(), told));
            }
        }
        if (game.getSignUpOpenedAt() != null && !now.isBefore(game.getSignUpClosesAt())) {
            decide(game, now, !started);
            moved = true;
        }
        if (moved) {
            games.saveAndFlush(game);
        }
        return moved;
    }

    /**
     * Decides the list at {@code closesAt}: free spots go to who is waiting, by the group's rule, and the others become
     * reserves in that order. Sign-ups of people who left the group in the meantime are dropped.
     */
    private void decide(Game game, Instant now, boolean tell) {
        Set<UUID> members = new HashSet<>(groups.members(game.getGroupId()));
        List<FormatPosition> rows = rows(game);
        WhoPlays.Context rule = context(game);
        List<WhoPlays.Candidate> candidates = new ArrayList<>();
        for (Membership m : waiting(game)) {
            if (m.getUserId() != null && !members.contains(m.getUserId())) {
                m.setStatus(MembershipStatus.declined_week);
                m.setLeftAt(now);
                continue;
            }
            candidates.add(new WhoPlays.Candidate(m.getId(), m.getUserId(), m.getPositionId(), m.getSignedUpAt()));
        }
        Map<String, Integer> free = new HashMap<>();
        for (OpenPositionDto p : openPositions(game)) {
            free.put(p.getPositionId() == null ? "" : p.getPositionId(), p.getOpen());
        }
        List<Membership> given = new ArrayList<>();
        for (WhoPlays.Placed p : WhoPlays.decide(rule, candidates, free)) {
            Membership m = byId(game, p.candidate().membershipId());
            m.setSignUpReason(p.reason().getValue());
            if (p.in()) {
                m.setStatus(MembershipStatus.accepted);
                given.add(m);
            } else {
                m.setStatus(MembershipStatus.reserve);
                m.setReserveRank(nextRank(game));
            }
        }
        game.setSignUpDecidedAt(now);
        // Below the group's minimum (COURTAL-190): the organiser chooses to play anyway or cancel. A game with fewer
        // spots than the minimum uses its number of spots. Only before the start: after it there is nothing to decide.
        Integer minimum = groups.minPlayers(game.getGroupId());
        int need = minimum == null
                ? 0
                : Math.min(
                        minimum, rows.stream().mapToInt(FormatPosition::spots).sum());
        int playing = (int) game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted)
                .count();
        boolean below = tell && playing < need;
        if (below) {
            game.setSignUpBelowMinimum("waiting");
        }
        games.saveAndFlush(game);
        given.forEach(m -> events.publishEvent(new GameEvents.SpotGiven(game.getId(), m.getId(), m.getUserId())));
        if (!tell) {
            return;
        }
        List<GameEvents.SignUpResult> results = new ArrayList<>();
        for (Membership m : game.getMemberships()) {
            if (m.getUserId() == null || m.getSignedUpAt() == null || m.getRole() != MembershipRole.player) {
                continue;
            }
            if (m.getStatus() == MembershipStatus.accepted) {
                results.add(new GameEvents.SignUpResult(m.getUserId(), true, null));
            } else if (m.getStatus() == MembershipStatus.reserve) {
                results.add(new GameEvents.SignUpResult(m.getUserId(), false, reservePlace(game, m)));
            }
        }
        events.publishEvent(new GameEvents.SignUpDecided(game.getId(), results));
        if (below && game.getOrganiserId() != null) {
            events.publishEvent(new GameEvents.NotEnoughPlayers(game.getId(), game.getOrganiserId(), playing, need));
        }
        if (!WhoPlays.givesSpots(rule)) {
            // organiser_picks: the organiser is reminded of the free spots.
            int open = openPositions(game).stream().mapToInt(p -> p.getOpen()).sum();
            long waitingNow = game.getMemberships().stream()
                    .filter(m -> m.getStatus() == MembershipStatus.reserve)
                    .count();
            if (open > 0 && game.getOrganiserId() != null) {
                events.publishEvent(
                        new GameEvents.OrganiserToPick(game.getId(), game.getOrganiserId(), open, (int) waitingNow));
            }
        }
    }

    /** Signed up and waiting for the list, in sign-up order. */
    private static List<Membership> waiting(Game game) {
        return game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.signed_up)
                .sorted(Comparator.comparing(Membership::getSignedUpAt).thenComparing(Membership::getCreatedAt))
                .toList();
    }

    /**
     * Whether this member takes a free spot as they sign up, by the rule, and nobody who also would signed up before
     * them for their position (in the game, with positions off).
     */
    private static boolean isFirstWaiting(Game game, Membership member, WhoPlays.Context rule) {
        if (!WhoPlays.takesAtOnce(rule, member.getUserId())) {
            return false;
        }
        return waiting(game).stream()
                .filter(m -> Objects.equals(m.getPositionId(), member.getPositionId()))
                .filter(m -> WhoPlays.takesAtOnce(rule, m.getUserId()))
                .findFirst()
                .map(m -> m.getId().equals(member.getId()))
                .orElse(false);
    }

    private static Membership byId(Game game, UUID id) {
        return game.getMemberships().stream()
                .filter(m -> m.getId().equals(id))
                .findFirst()
                .orElseThrow();
    }

    /**
     * First come: a spot that opened before the list is decided goes at once to the first one waiting for it. After
     * the list is decided, free spots are offered in waves (COURTAL-158).
     */
    private void fillBeforeClose(Game game) {
        if (game.getSignUpDecidedAt() != null) {
            return;
        }
        List<FormatPosition> rows = rows(game);
        WhoPlays.Context rule = context(game);
        for (Membership m : waiting(game)) {
            if (WhoPlays.takesAtOnce(rule, m.getUserId()) && replacements.free(game, m.getPositionId()) > 0) {
                give(game, m, atOnce(rule));
                tellTheyAreIn(game, m);
            }
        }
    }

    /** Someone who was waiting got a spot without doing anything themselves: they hear it at once (COURTAL-396). */
    private void tellTheyAreIn(Game game, Membership m) {
        events.publishEvent(new GameEvents.SignUpDecided(
                game.getId(), List.of(new GameEvents.SignUpResult(m.getUserId(), true, null))));
    }

    /** The reason of a spot taken as soon as someone signs up. */
    private static SignUpReasonDto atOnce(WhoPlays.Context rule) {
        return "rotation".equals(rule.rule()) ? SignUpReasonDto.PRIORITY_GROUP : SignUpReasonDto.SIGN_UP_ORDER;
    }

    private void give(Game game, Membership m, SignUpReasonDto reason) {
        m.setStatus(MembershipStatus.accepted);
        m.setReserveRank(null);
        m.setSignUpReason(reason.getValue());
        games.saveAndFlush(game);
        events.publishEvent(new GameEvents.SpotGiven(game.getId(), m.getId(), m.getUserId()));
    }

    // ---------------------------------------------------------------- the rule

    /** How far back reliable_first looks for late cancellations and no-shows. */
    static final Duration RELIABLE_FOR = Duration.ofDays(90);

    /** What the group's rule needs for this game (COURTAL-157). */
    WhoPlays.Context context(Game game) {
        GroupSignUp.Rules rules = groups.rules(game.getGroupId());
        if ("first_come".equals(rules.rule()) && !rules.lastAfterLateCancel()) {
            return WhoPlays.Context.firstCome();
        }
        UUID previous = previousGame(game);
        Set<UUID> satOut = new HashSet<>();
        Set<UUID> late = new HashSet<>();
        if (previous != null) {
            satOut.addAll(jdbc.queryForList(
                    "SELECT user_id FROM memberships WHERE game_id = :game AND user_id IS NOT NULL"
                            + " AND signed_up_at IS NOT NULL AND status = 'reserve'",
                    Map.of("game", previous),
                    UUID.class));
            late.addAll(jdbc.queryForList(
                    "SELECT user_id FROM attendance_records WHERE game_id = :game AND user_id IS NOT NULL"
                            + " AND attendance IN ('late_cancel', 'no_show')",
                    Map.of("game", previous),
                    UUID.class));
        }
        Map<UUID, Integer> unreliable = new HashMap<>();
        if ("reliable_first".equals(rules.rule())) {
            Instant now = clock.instant();
            jdbc.query(
                    "SELECT a.user_id, count(*) AS n FROM attendance_records a JOIN games g ON g.id = a.game_id"
                            + " WHERE g.group_id = :group AND a.user_id IS NOT NULL"
                            + " AND a.attendance IN ('late_cancel', 'no_show')"
                            + " AND g.starts_at > :from AND g.starts_at <= :now GROUP BY a.user_id",
                    new MapSqlParameterSource()
                            .addValue("group", game.getGroupId())
                            .addValue("from", Timestamp.from(now.minus(RELIABLE_FOR)))
                            .addValue("now", Timestamp.from(now)),
                    rs -> {
                        unreliable.put(rs.getObject("user_id", UUID.class), rs.getInt("n"));
                    });
        }
        return new WhoPlays.Context(
                rules.rule(),
                rules.lastAfterLateCancel(),
                "rotation".equals(rules.rule()) ? priority(game, rules.subgroupCount()) : null,
                groups.subgroups(game.getGroupId()),
                satOut,
                late,
                unreliable);
    }

    /**
     * The subgroup with priority in this game under {@code rotation}: it moves on by one with each game of the series
     * (of the group, for a game outside a series). Kept once known, so it never changes under the members.
     */
    private String priority(Game game, Integer subgroupCount) {
        if (game.getSignUpPriority() != null || subgroupCount == null) {
            return game.getSignUpPriority();
        }
        Integer earlier = jdbc.queryForObject(
                "SELECT count(*) FROM games WHERE id <> :id AND status <> 'cancelled' AND starts_at < :start"
                        + (game.getSeriesId() != null ? " AND series_id = :series" : " AND group_id = :group"),
                sameRun(game),
                Integer.class);
        game.setSignUpPriority(WhoPlays.priority(subgroupCount, earlier == null ? 0 : earlier));
        return game.getSignUpPriority();
    }

    /** "Last time": the previous game of the same series; for a game outside a series, the group's latest game. */
    private UUID previousGame(Game game) {
        List<UUID> found = jdbc.queryForList(
                "SELECT id FROM games WHERE id <> :id AND status <> 'cancelled' AND starts_at < :start"
                        + (game.getSeriesId() != null ? " AND series_id = :series" : " AND group_id = :group")
                        + " ORDER BY starts_at DESC LIMIT 1",
                sameRun(game),
                UUID.class);
        return found.isEmpty() ? null : found.getFirst();
    }

    private static MapSqlParameterSource sameRun(Game game) {
        return new MapSqlParameterSource()
                .addValue("id", game.getId())
                .addValue("start", Timestamp.from(game.getStartsAt()))
                .addValue("series", game.getSeriesId())
                .addValue("group", game.getGroupId());
    }

    // ---------------------------------------------------------------- what members do

    /**
     * "I'm in": for the group's members, from {@code opensAt} until the game starts. Signing up again changes the
     * position; after "Not this week" it is a new sign-up.
     */
    @Transactional
    public Game signUp(UUID me, UUID gameId, String positionId) {
        Game game = games.lockById(gameId).orElseThrow(RosterService::gameNotFound);
        requireGroupGame(game, me);
        if (me.equals(game.getOrganiserId())) {
            return game; // the organiser has their spot
        }
        if (!groups.isMember(game.getGroupId(), me)) {
            throw notAMember();
        }
        checkOn(game);
        catchUp(game);
        if (game.getSignUpOpenedAt() == null) {
            throw notOpen(game);
        }
        String position = position(game, positionId);
        Instant now = clock.instant();
        boolean decided = game.getSignUpDecidedAt() != null;
        List<FormatPosition> rows = rows(game);
        WhoPlays.Context rule = context(game);
        boolean ruleGives = WhoPlays.givesSpots(rule);
        Membership m = current(game, me).orElse(null);

        if (m != null && m.getStatus() == MembershipStatus.accepted) {
            if (!Objects.equals(position, m.getPositionId())) {
                if (GameSheet.isFull(game, rows, position)) {
                    throw RosterService.full(position);
                }
                m.setPositionId(position);
                games.saveAndFlush(game);
            }
            return game;
        }
        if (m != null && (m.getStatus() == MembershipStatus.signed_up || m.getStatus() == MembershipStatus.reserve)) {
            m.setPositionId(position);
            games.saveAndFlush(game);
            boolean takes = m.getStatus() == MembershipStatus.reserve ? ruleGives : isFirstWaiting(game, m, rule);
            if (replacements.free(game, position) > 0 && takes) {
                give(game, m, decided ? reasonOf(m) : atOnce(rule));
            }
            return game;
        }

        if (m == null) {
            m = game.addMembership(MembershipRole.player, MembershipSource.group_sign_up, MembershipStatus.signed_up);
            m.setUserId(me);
        }
        // A new sign-up: after "Not this week", after leaving, or the first answer.
        m.setStatus(MembershipStatus.signed_up);
        m.setPositionId(position);
        m.setSignedUpAt(now);
        m.setLeftAt(null);
        m.setReserveRank(null);
        m.setSignUpReason(decided ? SignUpReasonDto.SIGNED_UP_AFTER_CLOSE.getValue() : null);
        games.saveAndFlush(game);
        // Saving merges a new membership into a managed copy: carry on with that one.
        m = byId(game, m.getId());
        boolean takes = decided ? ruleGives : isFirstWaiting(game, m, rule);
        if (replacements.free(game, position) > 0 && takes) {
            give(game, m, decided ? SignUpReasonDto.SIGNED_UP_AFTER_CLOSE : atOnce(rule));
        } else if (decided) {
            m.setStatus(MembershipStatus.reserve);
            m.setReserveRank(nextRank(game));
            games.saveAndFlush(game);
        }
        return game;
    }

    /**
     * "Not this week". Before signing up it is only an answer; after signing up, or with a place among the reserves or
     * a spot, it is leaving the game.
     */
    @Transactional
    public Game declineThisWeek(UUID me, UUID gameId) {
        Game game = games.lockById(gameId).orElseThrow(RosterService::gameNotFound);
        requireGroupGame(game, me);
        if (me.equals(game.getOrganiserId())) {
            throw RosterService.conflict(
                    "organiser-cannot-leave", "Organiser cannot leave", "Cancel the game instead.");
        }
        Optional<Membership> mine = current(game, me);
        boolean left = game.getMemberships().stream()
                .anyMatch(m -> me.equals(m.getUserId()) && m.getStatus() == MembershipStatus.left);
        if (mine.isEmpty() && !left && !groups.isMember(game.getGroupId(), me)) {
            throw notAMember();
        }
        checkOn(game);
        catchUp(game);
        if (mine.isEmpty()) {
            if (!left) {
                Membership m = game.addMembership(
                        MembershipRole.player, MembershipSource.group_sign_up, MembershipStatus.declined_week);
                m.setUserId(me);
                games.saveAndFlush(game);
            }
            return game;
        }
        if (mine.get().getStatus() != MembershipStatus.declined_week) {
            leave(game, mine.get());
        }
        return game;
    }

    /** {@code leaveGame} on a game of a group, for a locked game the person can see and does not organise. */
    void leave(Game game, UUID me) {
        catchUp(game);
        Membership m = current(game, me)
                .filter(x -> x.getStatus() != MembershipStatus.declined_week)
                .orElseThrow(() -> RosterService.conflict(
                        "nothing-to-cancel", "Not in this game", "You have no spot or request here."));
        leave(game, m);
    }

    /** The same for an account that is being deleted: nothing is refused. */
    void leaveForGood(Game game, UUID me) {
        current(game, me).ifPresent(m -> leave(game, m));
    }

    private void leave(Game game, Membership m) {
        Instant now = clock.instant();
        switch (m.getStatus()) {
            case requested -> {
                m.setStatus(MembershipStatus.left);
                games.saveAndFlush(game);
                events.publishEvent(new GameEvents.RequestCancelled(game.getId(), m.getId(), m.getUserId()));
            }
            case accepted -> {
                m.setStatus(MembershipStatus.left);
                m.setLeftAt(now);
                m.setReserveRank(null);
                games.saveAndFlush(game);
                attendances.recordLeave(game, m);
                events.publishEvent(new GameEvents.PlayerLeft(game.getId(), m.getId(), m.getUserId()));
                fillBeforeClose(game);
            }
            case signed_up, reserve -> {
                m.setStatus(MembershipStatus.declined_week);
                m.setLeftAt(now);
                m.setReserveRank(null);
                games.saveAndFlush(game);
            }
            default -> {}
        }
    }

    // ---------------------------------------------------------------- moves by the organiser

    /**
     * Organiser only, any time before the game starts: moves a player to playing (into a free spot, of a position with
     * positions on) or to the reserves, where they go first. The move wins over the rule ("Moved by you"). A spot freed
     * before the list is decided goes to whom the rule gives it; after, it waits for a replacement (COURTAL-158).
     */
    @Transactional
    public SignUpListDto move(UUID me, UUID gameId, UUID membershipId, String to, String positionId) {
        Game game = games.lockById(gameId)
                .filter(g -> me.equals(g.getOrganiserId()))
                .orElseThrow(RosterService::gameNotFound);
        if (game.getGroupId() == null) {
            throw notAGroupGame();
        }
        if (!"playing".equals(to) && !"reserves".equals(to)) {
            throw ProblemHandler.fieldProblem("to", "Choose playing or the reserves.");
        }
        Membership m = game.getMemberships().stream()
                .filter(x -> x.getId().equals(membershipId)
                        && x.getRole() == MembershipRole.player
                        && (x.getStatus() == MembershipStatus.accepted
                                || x.getStatus() == MembershipStatus.signed_up
                                || x.getStatus() == MembershipStatus.reserve))
                .findFirst()
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "member-not-found",
                        "Player not found",
                        "This person is not playing or among the reserves."));
        checkOn(game);
        catchUp(game);
        boolean hadSpot = m.getStatus() == MembershipStatus.accepted;
        if ("playing".equals(to)) {
            String wanted = positionId == null || positionId.isBlank() ? m.getPositionId() : positionId;
            String position = game.isPositionsEnabled() ? position(game, wanted) : null;
            if (hadSpot && Objects.equals(position, m.getPositionId())) {
                return listOf(game);
            }
            // Out of the count while the new place is checked.
            MembershipStatus was = m.getStatus();
            m.setStatus(MembershipStatus.signed_up);
            if (GameSheet.isFull(game, rows(game), position)) {
                m.setStatus(was);
                throw RosterService.full(position);
            }
            m.setPositionId(position);
            if (hadSpot) {
                m.setStatus(MembershipStatus.accepted);
                m.setSignUpReason(SignUpReasonDto.MOVED_BY_ORGANISER.getValue());
                games.saveAndFlush(game);
            } else {
                give(game, m, SignUpReasonDto.MOVED_BY_ORGANISER);
                // Before the list is decided the organiser may still change it: then everyone hears the result.
                if (game.getSignUpDecidedAt() != null) {
                    tellTheyAreIn(game, m);
                }
            }
        } else {
            int first = game.getMemberships().stream()
                    .filter(x -> x.getStatus() == MembershipStatus.reserve && x.getReserveRank() != null)
                    .mapToInt(Membership::getReserveRank)
                    .min()
                    .orElse(1);
            m.setStatus(MembershipStatus.reserve);
            m.setReserveRank(first - 1);
            m.setSignUpReason(SignUpReasonDto.MOVED_BY_ORGANISER.getValue());
            games.saveAndFlush(game);
            if (hadSpot) {
                events.publishEvent(new GameEvents.MovedToReserves(game.getId(), m.getId(), m.getUserId()));
                fillBeforeClose(game);
            }
        }
        return listOf(game);
    }

    // ---------------------------------------------------------------- the organiser's list

    /** The organiser's list for a game of their group. To anyone else the game does not exist. */
    @Transactional
    public SignUpListDto list(UUID me, UUID gameId) {
        Game game = games.lockById(gameId)
                .filter(g -> me.equals(g.getOrganiserId()))
                .orElseThrow(RosterService::gameNotFound);
        if (game.getGroupId() == null) {
            throw notAGroupGame();
        }
        catchUp(game);
        return listOf(game);
    }

    SignUpListDto listOf(Game game) {
        UUID groupId = game.getGroupId();
        boolean decided = game.getSignUpDecidedAt() != null;
        List<Membership> all = game.getMemberships();
        List<UUID> people = new ArrayList<>();
        all.stream().map(Membership::getUserId).filter(Objects::nonNull).forEach(people::add);
        List<UUID> members = groups.members(groupId);
        people.addAll(members);
        List<UUID> ids = people.stream().distinct().toList();
        Map<UUID, String> names = firstNames(ids);
        Map<UUID, BigDecimal> levels = stats.surveyLevels(ids, game.getSportId());
        Map<UUID, String> subgroups = groups.subgroups(groupId);
        Person person = new Person(names, levels, subgroups);

        List<Membership> playing = all.stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted)
                .sorted(Comparator.comparing((Membership m) -> m.getRole() != MembershipRole.organiser)
                        .thenComparing(m -> m.getSignedUpAt() == null ? m.getCreatedAt() : m.getSignedUpAt()))
                .toList();
        // Before the list is decided, who waits is shown among the reserves, in the order they would get a spot.
        List<Membership> reserves = new ArrayList<>(reserves(game));
        if (!decided) {
            reserves.addAll(waiting(game));
        }
        List<SignUpEntryDto> playingDtos = new ArrayList<>();
        for (int i = 0; i < playing.size(); i++) {
            playingDtos.add(entry(playing.get(i), i + 1, person));
        }
        List<SignUpEntryDto> reserveDtos = new ArrayList<>();
        for (int i = 0; i < reserves.size(); i++) {
            reserveDtos.add(entry(reserves.get(i), i + 1, person));
        }

        Set<UUID> placed = new HashSet<>();
        all.stream()
                .filter(m ->
                        m.getUserId() != null && (m.isActive() || m.getStatus().isSignUp()))
                .forEach(m -> placed.add(m.getUserId()));
        Set<UUID> late = lateCancels(game.getId());
        List<SignUpLeaverDto> left = new ArrayList<>();
        Set<UUID> listedLeavers = new HashSet<>();
        all.stream()
                .filter(m -> (m.getStatus() == MembershipStatus.declined_week && m.getSignedUpAt() != null)
                        || (m.getStatus() == MembershipStatus.left
                                && m.getLeftAt() != null
                                && m.getUserId() != null
                                && !placed.contains(m.getUserId())))
                .sorted(Comparator.comparing(SignUps::leftAt).reversed())
                .forEach(m -> {
                    if (m.getUserId() != null && !listedLeavers.add(m.getUserId())) {
                        return;
                    }
                    left.add(new SignUpLeaverDto(
                            m.getId(),
                            m.getUserId(),
                            person.name(m),
                            initial(person.name(m)),
                            person.level(m.getUserId()),
                            person.subgroup(m.getUserId()),
                            m.getPositionId(),
                            GameMapper.utc(leftAt(m)),
                            late.contains(m.getId())));
                });
        List<SignUpPersonDto> notThisWeek = all.stream()
                .filter(m -> m.getStatus() == MembershipStatus.declined_week && m.getSignedUpAt() == null)
                .map(m -> new SignUpPersonDto(
                        m.getId(),
                        m.getUserId(),
                        person.name(m),
                        initial(person.name(m)),
                        person.level(m.getUserId()),
                        person.subgroup(m.getUserId())))
                .toList();
        Set<UUID> answered = new HashSet<>(placed);
        answered.addAll(listedLeavers);
        // Members who have not answered have no place in the game yet: their id is their group membership's.
        Map<UUID, UUID> memberIds = groups.memberIds(groupId);
        List<SignUpPersonDto> notAnswered = members.stream()
                .filter(u -> !answered.contains(u) && !u.equals(game.getOrganiserId()))
                .map(u -> new SignUpPersonDto(
                        memberIds.get(u),
                        u,
                        names.getOrDefault(u, "?"),
                        initial(names.getOrDefault(u, "?")),
                        levels.get(u),
                        person.subgroup(u)))
                .toList();

        return new SignUpListDto(
                game.getId(),
                groupId,
                SignUpRuleDto.fromValue(groups.rule(groupId)),
                state(game),
                GameMapper.utc(game.getSignUpOpensAt()),
                GameMapper.utc(game.getSignUpClosesAt()),
                GameMapper.utc(game.getSignUpLateAfter()),
                subgroup(game.getSignUpPriority()),
                playingDtos,
                reserveDtos,
                left,
                notThisWeek,
                notAnswered,
                openPositions(game),
                replacements.list(game.getId()));
    }

    private record Person(Map<UUID, String> names, Map<UUID, BigDecimal> levels, Map<UUID, String> subgroups) {
        String name(Membership m) {
            if (m.getUserId() != null) {
                return names.getOrDefault(m.getUserId(), "?");
            }
            return m.getGuestName() != null ? m.getGuestName() : "?";
        }

        BigDecimal level(UUID userId) {
            return userId == null ? null : levels.get(userId);
        }

        SubgroupDto subgroup(UUID userId) {
            String s = userId == null ? null : subgroups.get(userId);
            return s == null ? null : SubgroupDto.fromValue(s);
        }
    }

    private SignUpEntryDto entry(Membership m, int place, Person person) {
        String name = person.name(m);
        return new SignUpEntryDto(
                m.getId(),
                m.getUserId(),
                name,
                initial(name),
                person.level(m.getUserId()),
                person.subgroup(m.getUserId()),
                m.getPositionId(),
                place,
                reasonOf(m),
                GameMapper.utc(m.getSignedUpAt()));
    }

    /** Free spots per position that no replacement is offering yet (COURTAL-158). */
    private List<OpenPositionDto> openPositions(Game game) {
        List<OpenPositionDto> open = new ArrayList<>();
        if (game.isPositionsEnabled()) {
            for (FormatPosition row : rows(game)) {
                open.add(new OpenPositionDto(row.positionId(), replacements.free(game, row.positionId())));
            }
        } else {
            open.add(new OpenPositionDto(null, replacements.free(game, null)));
        }
        return open;
    }

    private Set<UUID> lateCancels(UUID gameId) {
        return new HashSet<>(jdbc.queryForList(
                "SELECT membership_id FROM attendance_records WHERE game_id = :game AND attendance = 'late_cancel'",
                Map.of("game", gameId),
                UUID.class));
    }

    private Map<UUID, String> firstNames(List<UUID> ids) {
        Map<UUID, String> names = new HashMap<>();
        if (!ids.isEmpty()) {
            jdbc.query("SELECT id, first_name FROM users WHERE id IN (:ids)", Map.of("ids", ids), rs -> {
                names.put(rs.getObject("id", UUID.class), rs.getString("first_name"));
            });
        }
        return names;
    }

    // ---------------------------------------------------------------- what the game sheet shows

    /** My own sign-up on the game sheet, for a game of a group; {@code null} for other games. */
    GameSignUpDto sheet(Game game, UUID viewer) {
        if (game.getGroupId() == null || game.getSignUpOpensAt() == null) {
            return null;
        }
        Membership mine = viewer == null ? null : current(game, viewer).orElse(null);
        boolean placed = mine != null
                && (mine.getStatus() == MembershipStatus.accepted
                        || mine.getStatus() == MembershipStatus.signed_up
                        || mine.getStatus() == MembershipStatus.reserve);
        if (!placed && !isMember(game, viewer) && !Objects.equals(viewer, game.getOrganiserId())) {
            // Someone from outside the group does not sign up: they ask for a spot, as in any other game.
            return null;
        }
        boolean decided = game.getSignUpDecidedAt() != null;
        SignUpReasonDto reason =
                placed && decided && mine.getStatus() != MembershipStatus.signed_up ? reasonOf(mine) : null;
        return new GameSignUpDto(
                state(game),
                GameMapper.utc(game.getSignUpOpensAt()),
                GameMapper.utc(game.getSignUpClosesAt()),
                GameMapper.utc(game.getSignUpLateAfter()),
                subgroup(game.getSignUpPriority()),
                placed ? mine.getPositionId() : null,
                reason,
                // Below the group's minimum: the organiser's only.
                viewer != null
                                && viewer.equals(game.getOrganiserId())
                                && game.getSignUpBelowMinimum() != null
                                // Cancelling answers the question: the game is then cancelled.
                                && game.getStatus() != GameStatus.cancelled
                        ? GameSignUpDto.BelowMinimumEnum.fromValue(game.getSignUpBelowMinimum())
                        : null);
    }

    /** Whether the viewer is a member of the game's group, who sees every position to sign up for. */
    boolean isMember(Game game, UUID viewer) {
        return game.getGroupId() != null && groups.isMember(game.getGroupId(), viewer);
    }

    /** My place among the reserves, from 1, or {@code null} when I am not a reserve. */
    static Integer myReservePlace(Game game, UUID viewer) {
        if (viewer == null) {
            return null;
        }
        return game.getMemberships().stream()
                .filter(m -> viewer.equals(m.getUserId()) && m.getStatus() == MembershipStatus.reserve)
                .findFirst()
                .map(m -> reservePlace(game, m))
                .orElse(null);
    }

    /** A reserve's place among the reserves of their position (of the game, with positions off), from 1. */
    static int reservePlace(Game game, Membership reserve) {
        List<Membership> line = reserves(game).stream()
                .filter(m -> Objects.equals(m.getPositionId(), reserve.getPositionId()))
                .toList();
        for (int i = 0; i < line.size(); i++) {
            if (line.get(i).getId().equals(reserve.getId())) {
                return i + 1;
            }
        }
        return line.size() + 1;
    }

    /** The reserves in order. */
    static List<Membership> reserves(Game game) {
        return game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.reserve)
                .sorted(Comparator.comparing(
                                (Membership m) -> m.getReserveRank() == null ? Integer.MAX_VALUE : m.getReserveRank())
                        .thenComparing(Membership::getCreatedAt))
                .toList();
    }

    private static SubgroupDto subgroup(String subgroup) {
        return subgroup == null ? null : SubgroupDto.fromValue(subgroup);
    }

    static SignUpStateDto state(Game game) {
        if (game.getSignUpDecidedAt() != null) {
            return SignUpStateDto.DECIDED;
        }
        return game.getSignUpOpenedAt() != null ? SignUpStateDto.OPEN : SignUpStateDto.NOT_OPEN;
    }

    /** Why someone has their place: stored for sign-ups, and from how they came in for everyone else. */
    static SignUpReasonDto reasonOf(Membership m) {
        if (m.getRole() == MembershipRole.organiser) {
            return SignUpReasonDto.ORGANISER;
        }
        if (m.getSignUpReason() != null) {
            return SignUpReasonDto.fromValue(m.getSignUpReason());
        }
        return switch (m.getSource()) {
            case invite_link, public_list -> SignUpReasonDto.JOINED_FROM_LINK;
            case added_by_organiser -> SignUpReasonDto.MOVED_BY_ORGANISER;
            default -> SignUpReasonDto.SIGN_UP_ORDER;
        };
    }

    // ---------------------------------------------------------------- helpers

    /** My place in the game now: a spot, a request, a sign-up or an answer. */
    static Optional<Membership> current(Game game, UUID userId) {
        return game.getMemberships().stream()
                .filter(m -> userId.equals(m.getUserId())
                        && (m.isActive() || m.getStatus().isSignUp()))
                .findFirst();
    }

    private static Instant leftAt(Membership m) {
        return m.getLeftAt() != null ? m.getLeftAt() : m.getUpdatedAt();
    }

    static int nextRank(Game game) {
        return game.getMemberships().stream()
                        .map(Membership::getReserveRank)
                        .filter(Objects::nonNull)
                        .max(Integer::compare)
                        .orElse(0)
                + 1;
    }

    private List<FormatPosition> rows(Game game) {
        return reference.formatPositions(game.getSportId(), game.getFormatId());
    }

    /** With positions on, one of the positions the game uses; with positions off, none. */
    private String position(Game game, String positionId) {
        String position = positionId == null || positionId.isBlank() ? null : positionId.trim();
        if (!game.isPositionsEnabled()) {
            if (position != null) {
                throw ProblemHandler.fieldProblem("positionId", "This game has no positions.");
            }
            return null;
        }
        if (position == null) {
            throw ProblemHandler.fieldProblem("positionId", "Pick a position.");
        }
        boolean known = rows(game).stream().anyMatch(r -> r.positionId().equals(position));
        if (!known) {
            throw ProblemHandler.fieldProblem("positionId", "Pick one of the game's positions.");
        }
        return position;
    }

    /** A game that is not a group's answers 409 to the people who can see it, and does not exist to anyone else. */
    private void requireGroupGame(Game game, UUID me) {
        if (game.getGroupId() != null) {
            return;
        }
        boolean sees = me.equals(game.getOrganiserId())
                || game.isOpenToEveryone()
                || game.getMemberships().stream().anyMatch(m -> m.isActive() && me.equals(m.getUserId()));
        if (!sees) {
            throw RosterService.gameNotFound();
        }
        throw notAGroupGame();
    }

    /** How long before sign-up closes the members who have not answered are reminded (D29 Q5). */
    static final Duration REMIND_BEFORE = Duration.ofHours(3);

    /**
     * "Play anyway" (COURTAL-190): the organiser's answer when the game closed below the group's minimum. Answering
     * again changes nothing.
     */
    @Transactional
    public Game playAnyway(UUID me, UUID gameId) {
        Game game = games.lockById(gameId)
                .filter(g -> me.equals(g.getOrganiserId()))
                .orElseThrow(RosterService::gameNotFound);
        checkOn(game);
        if (game.getSignUpBelowMinimum() == null) {
            throw RosterService.conflict(
                    "not-below-minimum", "Not below the minimum", "This game did not close below its minimum.");
        }
        if (!"playing".equals(game.getSignUpBelowMinimum())) {
            game.setSignUpBelowMinimum("playing");
            games.saveAndFlush(game);
        }
        // The game sheet reads the memberships after this transaction: load them now.
        game.getMemberships().size();
        return game;
    }

    /**
     * Sends the one sign-up reminder of each group game that is due: 3 hours before sign-up closes, to the members who
     * have not answered. Skipped when sign-up opens later than that. Returns how many games it reminded about.
     */
    public int remindDue() {
        List<UUID> due = jdbc.queryForList("""
                SELECT id FROM games
                WHERE group_id IS NOT NULL AND status = 'scheduled' AND sign_up_decided_at IS NULL
                  AND sign_up_opened_at IS NOT NULL AND sign_up_reminded_at IS NULL
                  AND sign_up_opens_at <= sign_up_closes_at - interval '3 hours'
                  AND sign_up_closes_at - interval '3 hours' <= :now AND sign_up_closes_at > :now
                """, Map.of("now", Timestamp.from(clock.instant())), UUID.class);
        int reminded = 0;
        for (UUID id : due) {
            try {
                Boolean done =
                        tx.execute(s -> games.lockById(id).map(this::remind).orElse(false));
                if (Boolean.TRUE.equals(done)) {
                    reminded++;
                }
            } catch (RuntimeException e) {
                log.warn("Could not send the sign-up reminder of game {}", id, e);
            }
        }
        return reminded;
    }

    private boolean remind(Game game) {
        Instant now = clock.instant();
        if (game.getSignUpRemindedAt() != null
                || game.getSignUpDecidedAt() != null
                || game.getSignUpOpenedAt() == null
                || game.getStatus() != GameStatus.scheduled) {
            return false;
        }
        Instant from = game.getSignUpClosesAt().minus(REMIND_BEFORE);
        if (now.isBefore(from)
                || !now.isBefore(game.getSignUpClosesAt())
                || game.getSignUpOpensAt().isAfter(from)) {
            return false;
        }
        game.setSignUpRemindedAt(now);
        games.saveAndFlush(game);
        // Answered: signed up (with a spot, waiting or a reserve), or said "Not this week".
        Set<UUID> answered = new HashSet<>();
        game.getMemberships().forEach(m -> answered.add(m.getUserId()));
        List<UUID> told = groups.members(game.getGroupId()).stream()
                .filter(u -> !answered.contains(u) && !u.equals(game.getOrganiserId()))
                .toList();
        if (!told.isEmpty()) {
            events.publishEvent(new GameEvents.SignUpReminder(game.getId(), told));
        }
        return true;
    }

    private void checkOn(Game game) {
        if (game.getStatus() == GameStatus.cancelled) {
            throw RosterService.conflict("game-cancelled", "Game cancelled", "This game was cancelled.");
        }
        if (game.getStatus() == GameStatus.finished
                || game.getStartsAt() == null
                || !game.getStartsAt().isAfter(clock.instant())) {
            throw RosterService.conflict("game-past", "Game over", "This game has already happened.");
        }
    }

    private static ApiException notOpen(Game game) {
        ZonedDateTime opens = game.getSignUpOpensAt().atZone(GameService.CLUJ);
        String day = opens.format(DateTimeFormatter.ofPattern("EEEE", Locale.ENGLISH));
        return RosterService.conflict(
                "sign-up-not-open",
                "Sign-up not open",
                "Sign-up opens on " + day + " at " + opens.format(DateTimeFormatter.ofPattern("HH:mm")) + ".");
    }

    private static ApiException notAGroupGame() {
        return RosterService.conflict("not-a-group-game", "Not a group's game", "This game is not linked to a group.");
    }

    static ApiException notAMember() {
        return new ApiException(
                HttpStatus.FORBIDDEN,
                "not-a-member",
                "Not a member",
                "Only the group's members can sign up for this game.");
    }

    private static String initial(String name) {
        return Initials.of(name);
    }
}
