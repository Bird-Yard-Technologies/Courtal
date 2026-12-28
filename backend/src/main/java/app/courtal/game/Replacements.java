package app.courtal.game;

import app.courtal.api.model.ReplacementDto;
import app.courtal.api.model.ReplacementStatusDto;
import app.courtal.api.model.SignUpReasonDto;
import app.courtal.api.model.SpotOfferDto;
import app.courtal.api.model.VenueDto;
import app.courtal.common.error.ApiException;
import app.courtal.group.GroupSignUp;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import app.courtal.user.Language;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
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
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Replacements in waves for a free spot in a group's game (P12-S6, F4). A spot that opens after the list is decided,
 * or one the organiser starts a replacement for, is offered first to the game's reserves; after the group's {@code
 * waveMinutes} with no taker, to the group's members who did not say "Not this week"; after another {@code
 * waveMinutes}, to the group's {@code lastWave}: nobody (the organiser is told), the members of another of the
 * organiser's groups, or the public list for that position. When fewer than two waves of time are left before the
 * game, the remaining waves go out together. Earlier waves keep the offer; the first to take it gets the spot.
 *
 * <p>Every change locks the game's row first, so two people taking the same spot at once cannot both win.
 */
@Service
public class Replacements {

    private static final Logger log = LoggerFactory.getLogger(Replacements.class);

    static final int LAST_WAVE = 3;

    private final GameRepository games;
    private final GroupSignUp groups;
    private final ReferenceData reference;
    private final ApplicationEventPublisher events;
    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;
    private final TransactionTemplate tx;

    Replacements(
            GameRepository games,
            GroupSignUp groups,
            ReferenceData reference,
            ApplicationEventPublisher events,
            NamedParameterJdbcTemplate jdbc,
            Clock clock,
            PlatformTransactionManager transactions) {
        this.games = games;
        this.groups = groups;
        this.reference = reference;
        this.events = events;
        this.jdbc = jdbc;
        this.clock = clock;
        this.tx = new TransactionTemplate(transactions);
    }

    /** One replacement as stored. */
    record Row(
            UUID id, UUID gameId, String positionId, String status, int wave, Instant startedAt, Instant nextWaveAt) {}

    // ---------------------------------------------------------------- free spots

    /** Replacements still running in this game, per position ({@code ""} with positions off). */
    Map<String, Integer> running(UUID gameId) {
        Map<String, Integer> found = new HashMap<>();
        jdbc.query(
                "SELECT coalesce(position_id, '') AS p, count(*) AS n FROM replacements"
                        + " WHERE game_id = :game AND status = 'running' GROUP BY coalesce(position_id, '')",
                Map.of("game", gameId),
                rs -> {
                    found.put(rs.getString("p"), rs.getInt("n"));
                });
        return found;
    }

    /** Free spots in a position (in the game, with positions off), before counting replacements. */
    static int rawFree(Game game, List<FormatPosition> rows, String positionId) {
        int capacity = positionId == null
                ? rows.stream().mapToInt(FormatPosition::spots).sum()
                : rows.stream()
                        .filter(r -> r.positionId().equals(positionId))
                        .mapToInt(FormatPosition::spots)
                        .findFirst()
                        .orElse(0);
        long taken = game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted
                        && (positionId == null || positionId.equals(m.getPositionId())))
                .count();
        return (int) Math.max(0, capacity - taken);
    }

    /** Free spots no replacement is offering: the ones someone may take straight away. */
    int free(Game game, String positionId) {
        List<FormatPosition> rows = rows(game);
        String key = game.isPositionsEnabled() ? positionId : null;
        int running = running(game.getId()).getOrDefault(key == null ? "" : key, 0);
        return Math.max(0, rawFree(game, rows, key) - running);
    }

    // ---------------------------------------------------------------- starting

    /**
     * Organiser only: starts the waves for one free spot of this position ({@code null} with positions off). 409
     * {@code no-free-spot} when every free spot of it is already offered.
     */
    @Transactional
    public Game start(UUID me, UUID gameId, String positionId) {
        Game game = games.lockById(gameId)
                .filter(g -> me.equals(g.getOrganiserId()))
                .orElseThrow(RosterService::gameNotFound);
        if (game.getGroupId() == null) {
            throw RosterService.conflict(
                    "not-a-group-game", "Not a group's game", "This game is not linked to a group.");
        }
        checkOn(game);
        String position = position(game, positionId);
        if (free(game, position) <= 0) {
            throw RosterService.conflict(
                    "no-free-spot", "No free spot", "There is no free spot to find a replacement for.");
        }
        begin(game, position);
        return game;
    }

    /**
     * A spot opened in a game whose list is decided: a player left, was removed or was moved to the reserves. Starts
     * the waves for it, inside the transaction that freed it.
     */
    void spotOpened(Game game, String positionId) {
        if ((game.getGroupId() != null && game.getSignUpDecidedAt() == null)
                || game.getStatus() != GameStatus.scheduled
                || game.getStartsAt() == null
                || !game.getStartsAt().isAfter(clock.instant())) {
            return;
        }
        String position = game.isPositionsEnabled() ? positionId : null;
        if (free(game, position) > 0
                && (game.getGroupId() != null || !waitingFor(game, position).isEmpty())) {
            begin(game, position);
        }
    }

    /** A game outside a group has other spots than before: each free one is offered to those waiting for it. */
    void moreRoom(Game game) {
        List<String> positions = game.isPositionsEnabled()
                ? rows(game).stream().map(FormatPosition::positionId).toList()
                : java.util.Collections.singletonList(null);
        for (String position : positions) {
            for (int i = Math.min(
                            free(game, position), waitingFor(game, position).size());
                    i > 0;
                    i--) {
                spotOpened(game, position);
            }
        }
        reconcile(game);
    }

    /**
     * Who waits for a spot of this position in a game outside a group (COURTAL-424). Somebody whose position the game
     * no longer has, because the organiser changed the format, takes any.
     */
    private List<UUID> waitingFor(Game game, String position) {
        List<String> has = rows(game).stream().map(FormatPosition::positionId).toList();
        return reserves(game).stream()
                .filter(m -> position == null || position.equals(m.getPositionId()) || !has.contains(m.getPositionId()))
                .map(Membership::getUserId)
                .toList();
    }

    /** Everyone waiting is offered it at once, and the offer stays until somebody takes it or the game starts. */
    private void offerToTheLine(Game game, Row r, Instant now) {
        List<UUID> waiting = waitingFor(game, r.positionId());
        // Several spots opening together are one message: whoever is offered one of them already knows (COURTAL-430).
        List<UUID> told = waiting.stream()
                .filter(u -> jdbc.queryForList(
                                "SELECT 1 FROM spot_offer_recipients s JOIN replacements o ON o.id = s.replacement_id"
                                        + " WHERE o.game_id = :game AND o.id <> :r AND o.status = 'running'"
                                        + " AND s.user_id = :u",
                                Map.of("game", game.getId(), "r", r.id(), "u", u),
                                Integer.class)
                        .isEmpty())
                .toList();
        for (UUID u : waiting) {
            jdbc.update(
                    "INSERT INTO spot_offer_recipients (replacement_id, user_id, wave, offered_at)"
                            + " VALUES (:r, :u, 1, :now) ON CONFLICT DO NOTHING",
                    new MapSqlParameterSource()
                            .addValue("r", r.id())
                            .addValue("u", u)
                            .addValue("now", Timestamp.from(now)));
        }
        events.publishEvent(new GameEvents.SpotOffered(game.getId(), r.id(), r.positionId(), told));
    }

    private void begin(Game game, String position) {
        UUID id = UUID.randomUUID();
        Instant now = clock.instant();
        jdbc.update(
                "INSERT INTO replacements (id, game_id, position_id, status, wave, started_at, next_wave_at)"
                        + " VALUES (:id, :game, :position, 'running', 1, :now, NULL)",
                new MapSqlParameterSource()
                        .addValue("id", id)
                        .addValue("game", game.getId())
                        .addValue("position", position)
                        .addValue("now", Timestamp.from(now)));
        if (game.getGroupId() == null) {
            offerToTheLine(game, row(id), now);
        } else {
            offer(game, row(id), 1, now);
        }
    }

    // ---------------------------------------------------------------- spots opening and filling

    /** A player left a group's game: after the list is decided, their spot is offered in waves. */
    @EventListener
    public void on(GameEvents.PlayerLeft e) {
        opened(e.gameId(), e.membershipId());
    }

    @EventListener
    public void on(GameEvents.PlayerRemoved e) {
        opened(e.gameId(), e.membershipId());
    }

    @EventListener
    public void on(GameEvents.MovedToReserves e) {
        opened(e.gameId(), e.membershipId());
    }

    /** A spot was taken: replacements left without a free spot end. */
    @EventListener
    public void on(GameEvents.SpotGiven e) {
        games.findById(e.gameId()).ifPresent(this::reconcile);
    }

    @EventListener
    public void on(GameEvents.PlayerJoined e) {
        games.findById(e.gameId()).ifPresent(this::reconcile);
    }

    @EventListener
    public void on(GameEvents.RequestAccepted e) {
        games.findById(e.gameId()).ifPresent(this::reconcile);
    }

    /** The organiser added or took out somebody by name: a spot is gone, or free for who waits (COURTAL-428). */
    @EventListener
    public void on(GameEvents.PlayersSaved e) {
        games.findById(e.gameId()).filter(game -> game.getGroupId() == null).ifPresent(this::moreRoom);
    }

    private void opened(UUID gameId, UUID membershipId) {
        games.findById(gameId)
                .ifPresent(game -> game.getMemberships().stream()
                        .filter(m -> m.getId().equals(membershipId))
                        .findFirst()
                        .ifPresent(m -> spotOpened(game, m.getPositionId())));
    }

    // ---------------------------------------------------------------- the waves

    /** Moves every replacement whose next wave is due on, as the job does each minute. Returns how many moved. */
    public int advanceDue() {
        List<UUID> due = jdbc.queryForList(
                "SELECT r.game_id FROM replacements r JOIN games g ON g.id = r.game_id WHERE r.status = 'running'"
                        + " AND r.next_wave_at <= :now AND g.status = 'scheduled' GROUP BY r.game_id",
                Map.of("now", Timestamp.from(clock.instant())),
                UUID.class);
        int moved = 0;
        for (UUID gameId : due) {
            try {
                Integer n = tx.execute(
                        s -> games.lockById(gameId).map(this::advance).orElse(0));
                moved += n == null ? 0 : n;
            } catch (RuntimeException e) {
                log.warn("Could not move the replacements of game {} on", gameId, e);
            }
        }
        return moved;
    }

    /** The due waves of one locked game. */
    private int advance(Game game) {
        Instant now = clock.instant();
        if (game.getStartsAt() == null || !game.getStartsAt().isAfter(now)) {
            return 0;
        }
        int moved = 0;
        for (Row r : rows(game.getId())) {
            if ("running".equals(r.status())
                    && r.nextWaveAt() != null
                    && !r.nextWaveAt().isAfter(now)) {
                offer(game, r, r.wave() + 1, now);
                moved++;
            }
        }
        return moved;
    }

    /**
     * Sends wave {@code wave} of a replacement, or every wave left when fewer than two waves of time remain before the
     * game. A wave nobody is in passes at once.
     */
    private void offer(Game game, Row r, int wave, Instant now) {
        GroupSignUp.Waves settings = groups.waves(game.getGroupId());
        Duration step = Duration.ofMinutes(settings.waveMinutes());
        boolean together = Duration.between(now, game.getStartsAt()).compareTo(step.multipliedBy(2)) < 0;
        Set<UUID> offered = new LinkedHashSet<>(recipients(r.id()));
        int last = wave;
        List<UUID> told = new ArrayList<>();
        boolean noTaker = false;
        for (int w = wave; w <= LAST_WAVE; w++) {
            last = w;
            List<UUID> people = wave(game, r, w, settings, offered);
            for (UUID u : people) {
                if (offered.add(u)) {
                    told.add(u);
                    jdbc.update(
                            "INSERT INTO spot_offer_recipients (replacement_id, user_id, wave, offered_at)"
                                    + " VALUES (:r, :u, :w, :now) ON CONFLICT DO NOTHING",
                            new MapSqlParameterSource()
                                    .addValue("r", r.id())
                                    .addValue("u", u)
                                    .addValue("w", w)
                                    .addValue("now", Timestamp.from(now)));
                }
            }
            if (w == LAST_WAVE) {
                if ("everyone".equals(settings.lastWave())) {
                    openToEveryone(game, r);
                } else {
                    // Nobody left to ask: every wave passed without a taker. Waves sent together near the start
                    // keep running while anyone has the offer.
                    noTaker = people.isEmpty() && (!together || offered.isEmpty());
                }
                break;
            }
            if (!together && !people.isEmpty()) {
                break; // this wave waits for its taker
            }
        }
        Instant next = last < LAST_WAVE ? now.plus(step) : null;
        jdbc.update(
                "UPDATE replacements SET wave = :wave, next_wave_at = :next, status = :status WHERE id = :id",
                new MapSqlParameterSource()
                        .addValue("wave", last)
                        .addValue("next", next == null ? null : Timestamp.from(next))
                        .addValue("status", noTaker ? "no_taker" : "running")
                        .addValue("id", r.id()));
        if (!told.isEmpty()) {
            events.publishEvent(new GameEvents.SpotOffered(game.getId(), r.id(), r.positionId(), List.copyOf(told)));
        }
        if (noTaker && game.getOrganiserId() != null) {
            events.publishEvent(new GameEvents.SpotNotFilled(game.getId(), r.id(), game.getOrganiserId()));
        }
    }

    /**
     * The last wave with {@code everyone}: the position opens to the public list, where strangers ask to join and the
     * organiser approves (D2). The replacement keeps running until someone gets the spot or the game starts.
     */
    private void openToEveryone(Game game, Row r) {
        game.setOpenToEveryone(true);
        if (game.isPositionsEnabled() && r.positionId() != null) {
            List<String> open = new ArrayList<>(game.getPublicPositionIds());
            if (!open.contains(r.positionId())) {
                open.add(r.positionId());
                game.setPublicPositionIds(open);
            }
        }
        games.saveAndFlush(game);
    }

    /** Who wave {@code w} offers the spot to, leaving out who already has it. */
    private List<UUID> wave(Game game, Row r, int w, GroupSignUp.Waves settings, Set<UUID> offered) {
        Set<UUID> inGame = new java.util.HashSet<>();
        Set<UUID> saidNo = new java.util.HashSet<>();
        for (Membership m : game.getMemberships()) {
            if (m.getUserId() == null) {
                continue;
            }
            if (m.getStatus() == MembershipStatus.accepted || m.getStatus() == MembershipStatus.requested) {
                inGame.add(m.getUserId());
            }
            if (m.getStatus() == MembershipStatus.declined_week || m.getStatus() == MembershipStatus.left) {
                saidNo.add(m.getUserId());
            }
        }
        List<UUID> people = new ArrayList<>();
        switch (w) {
            case 1 -> // the game's reserves for this position
                reserves(game).stream()
                        .filter(m -> r.positionId() == null || r.positionId().equals(m.getPositionId()))
                        .map(Membership::getUserId)
                        .forEach(people::add);
            case 2 -> {
                // reserves who signed up for another position, then the group's members who did not say no
                reserves(game).stream().map(Membership::getUserId).forEach(people::add);
                groups.members(game.getGroupId()).stream()
                        .filter(u -> !saidNo.contains(u))
                        .forEach(people::add);
            }
            default -> {
                if ("other_group".equals(settings.lastWave()) && settings.lastWaveGroupId() != null) {
                    groups.members(settings.lastWaveGroupId()).stream()
                            .filter(u -> !saidNo.contains(u))
                            .forEach(people::add);
                }
            }
        }
        return people.stream()
                .filter(Objects::nonNull)
                .filter(u -> !u.equals(game.getOrganiserId()) && !inGame.contains(u) && !offered.contains(u))
                .distinct()
                .toList();
    }

    private static List<Membership> reserves(Game game) {
        return game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.reserve && m.getUserId() != null)
                .sorted(java.util.Comparator.comparing(
                                (Membership m) -> m.getReserveRank() == null ? Integer.MAX_VALUE : m.getReserveRank())
                        .thenComparing(Membership::getCreatedAt))
                .toList();
    }

    // ---------------------------------------------------------------- taking a spot

    /**
     * "Take the spot": the first to take it gets it and joins the game's chat; everyone else offered it gets {@code
     * spot_filled}, and so does the organiser.
     */
    @Transactional
    public Game take(UUID me, UUID gameId, UUID offerId) {
        Game game = games.lockById(gameId).orElseThrow(Replacements::offerNotFound);
        Row r = row(offerId);
        if (r == null || !r.gameId().equals(gameId) || !recipients(offerId).contains(me)) {
            throw offerNotFound();
        }
        if (game.getStatus() == GameStatus.cancelled) {
            throw RosterService.conflict("game-cancelled", "Game cancelled", "This game was cancelled.");
        }
        Instant now = clock.instant();
        if (game.getStatus() == GameStatus.finished
                || game.getStartsAt() == null
                || !game.getStartsAt().isAfter(now)) {
            throw RosterService.conflict("offer-expired", "Offer ended", "The game has started.");
        }
        boolean alreadyIn = game.getMemberships().stream()
                .anyMatch(m -> me.equals(m.getUserId()) && m.getStatus() == MembershipStatus.accepted);
        if (!offered(r)) { // an offer lasts until the game starts, also after every wave passed
            if (alreadyIn && filledBy(offerId, me)) {
                return game; // the answer was lost on the way, and they took it again (COURTAL-428)
            }
            // Somebody was faster, but another spot of the same kind is still offered to them.
            r = rows(gameId).stream()
                    .filter(other -> offered(other)
                            && Objects.equals(other.positionId(), row(offerId).positionId())
                            && recipients(other.id()).contains(me))
                    .findFirst()
                    .orElseThrow(Replacements::taken);
        }
        if (alreadyIn || rawFree(game, rows(game), r.positionId()) <= 0) {
            throw taken();
        }

        Membership m = SignUps.current(game, me).orElse(null);
        if (game.getGroupId() == null) {
            if (m == null) {
                throw offerNotFound(); // they stopped waiting
            }
            if (InviteService.linkJoin(game) == LinkJoin.approval || m.getSource() == MembershipSource.public_list) {
                return asked(game, m, r.positionId());
            }
        }
        if (m == null) {
            m = game.addMembership(MembershipRole.player, MembershipSource.group_sign_up, MembershipStatus.accepted);
            m.setUserId(me);
        }
        m.setStatus(MembershipStatus.accepted);
        m.setPositionId(r.positionId());
        m.setReserveRank(null);
        m.setLeftAt(null);
        if (game.getGroupId() != null) {
            m.setSignUpReason(SignUpReasonDto.TOOK_OFFERED_SPOT.getValue());
            if (m.getSignedUpAt() == null) {
                m.setSignedUpAt(now);
            }
        }
        games.saveAndFlush(game);
        UUID membershipId = game.getMemberships().stream()
                .filter(x -> me.equals(x.getUserId()) && x.getStatus() == MembershipStatus.accepted)
                .findFirst()
                .orElseThrow()
                .getId();
        jdbc.update(
                "UPDATE replacements SET status = 'filled', filled_by = :me, next_wave_at = NULL WHERE id = :id",
                Map.of("me", me, "id", r.id()));
        events.publishEvent(new GameEvents.SpotGiven(game.getId(), membershipId, me));
        List<UUID> others =
                missed(game, r).stream().filter(u -> !u.equals(me)).toList();
        events.publishEvent(new GameEvents.SpotFilled(game.getId(), r.id(), me, others, game.getOrganiserId()));
        return game;
    }

    private static boolean offered(Row r) {
        return "running".equals(r.status()) || "no_taker".equals(r.status());
    }

    private boolean filledBy(UUID replacementId, UUID userId) {
        return !jdbc.queryForList(
                        "SELECT 1 FROM replacements WHERE id = :id AND filled_by = :me",
                        Map.of("id", replacementId, "me", userId),
                        Integer.class)
                .isEmpty();
    }

    /** The organiser accepts each player: the offer stays open for the others until somebody is in. */
    private Game asked(Game game, Membership m, String positionId) {
        if (m.getStatus() == MembershipStatus.requested) {
            return game;
        }
        m.setStatus(MembershipStatus.requested);
        m.setPositionId(positionId);
        m.setReserveRank(null);
        games.saveAndFlush(game);
        events.publishEvent(new GameEvents.JoinRequested(game.getId(), m.getId(), m.getUserId(), m.getSource()));
        return game;
    }

    /**
     * A spot was taken another way (the organiser moved someone in, someone joined from the link): replacements that
     * no longer have a free spot end, newest first, and the people offered them hear the spot is gone.
     */
    void reconcile(Game game) {
        List<FormatPosition> rows = rows(game);
        Map<String, List<Row>> open = new HashMap<>();
        for (Row r : rows(game.getId())) { // newest first
            if ("running".equals(r.status()) || "no_taker".equals(r.status())) {
                open.computeIfAbsent(r.positionId() == null ? "" : r.positionId(), k -> new ArrayList<>())
                        .add(r);
            }
        }
        for (List<Row> same : open.values()) {
            int free = rawFree(game, rows, same.getFirst().positionId());
            for (int i = 0; i < same.size() - free; i++) {
                Row r = same.get(i);
                jdbc.update(
                        "UPDATE replacements SET status = 'filled', next_wave_at = NULL WHERE id = :id",
                        Map.of("id", r.id()));
                events.publishEvent(new GameEvents.SpotFilled(game.getId(), r.id(), null, missed(game, r), null));
            }
        }
    }

    // ---------------------------------------------------------------- what people see

    /** The replacements for the organiser's list: running or without a taker, newest first. */
    List<ReplacementDto> list(UUID gameId) {
        return rows(gameId).stream()
                .filter(r -> "running".equals(r.status()) || "no_taker".equals(r.status()))
                .map(r -> new ReplacementDto(
                        r.id(),
                        r.positionId(),
                        ReplacementStatusDto.fromValue(r.status()),
                        r.wave(),
                        GameMapper.utc(r.startedAt()),
                        GameMapper.utc(r.nextWaveAt())))
                .toList();
    }

    /** The spots offered to me now, soonest game first; for one game when {@code gameId} is set. */
    @Transactional(readOnly = true)
    public List<SpotOfferDto> mine(UUID me, UUID gameId, Language language) {
        boolean ro = language == Language.ro;
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("me", me)
                .addValue("now", Timestamp.from(clock.instant()))
                .addValue("game", gameId);
        return jdbc.query(
                "SELECT r.id, r.game_id, r.position_id, r.next_wave_at, o.wave, g.sport_id, g.starts_at, g.venue_id,"
                        + " coalesce(v.name, g.custom_venue_name, '') AS venue_name, f."
                        + (ro ? "title_ro" : "title_en")
                        + " AS title, (g.group_id IS NULL AND (g.link_join = 'approval' OR EXISTS (SELECT 1"
                        + " FROM memberships w WHERE w.game_id = g.id AND w.user_id = :me AND w.status = 'reserve'"
                        + " AND w.source = 'public_list'))) AS asks FROM spot_offer_recipients o JOIN replacements r ON r.id = o.replacement_id"
                        + " JOIN games g ON g.id = r.game_id"
                        + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                        + " LEFT JOIN venues v ON v.id = g.venue_id"
                        + " WHERE o.user_id = :me AND r.status IN ('running', 'no_taker') AND g.status = 'scheduled'"
                        + " AND g.starts_at > :now"
                        + (gameId == null ? "" : " AND g.id = :game")
                        + " AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.game_id = g.id AND m.user_id = :me"
                        + " AND (m.status = 'accepted' OR (g.group_id IS NULL AND m.status <> 'reserve')))"
                        + " ORDER BY g.starts_at, r.started_at LIMIT 50",
                p,
                (rs, i) -> offer(rs));
    }

    private static SpotOfferDto offer(ResultSet rs) throws SQLException {
        VenueDto venue = new VenueDto(rs.getString("venue_name"));
        if (rs.getString("venue_id") != null) {
            venue.id(rs.getString("venue_id"));
        }
        Timestamp next = rs.getTimestamp("next_wave_at");
        Instant starts = rs.getTimestamp("starts_at").toInstant();
        SpotOfferDto offer = new SpotOfferDto(
                rs.getObject("id", UUID.class),
                rs.getObject("game_id", UUID.class),
                rs.getString("title"),
                rs.getString("sport_id"),
                venue,
                GameMapper.utc(starts),
                rs.getString("position_id"),
                rs.getInt("wave"),
                next == null ? null : GameMapper.utc(next.toInstant()),
                GameMapper.utc(starts));
        return offer.asksOrganiser(rs.getBoolean("asks"));
    }

    /** Whether this person has an open offer for the game: then they may open its sheet. */
    boolean offeredTo(UUID gameId, UUID userId) {
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM spot_offer_recipients o JOIN replacements r ON r.id = o.replacement_id"
                        + " WHERE r.game_id = :game AND o.user_id = :user AND r.status IN ('running', 'no_taker')",
                Map.of("game", gameId, "user", userId),
                Integer.class);
        return n != null && n > 0;
    }

    // ---------------------------------------------------------------- helpers

    private Row row(UUID id) {
        List<Row> found = jdbc.query("SELECT * FROM replacements WHERE id = :id", Map.of("id", id), (rs, i) -> map(rs));
        return found.isEmpty() ? null : found.getFirst();
    }

    /** The game's replacements, newest first. */
    private List<Row> rows(UUID gameId) {
        return jdbc.query(
                "SELECT * FROM replacements WHERE game_id = :game ORDER BY started_at DESC, id DESC",
                Map.of("game", gameId),
                (rs, i) -> map(rs));
    }

    /**
     * Who was offered this spot and has none now that it is filled: not those who are in, as when the organiser moved
     * them, nor those offered another free spot of the same position (COURTAL-430).
     */
    private List<UUID> missed(Game game, Row r) {
        Set<UUID> notMissed = new java.util.HashSet<>(jdbc.queryForList(
                "SELECT s.user_id FROM spot_offer_recipients s JOIN replacements o ON o.id = s.replacement_id"
                        + " WHERE o.game_id = :game AND o.id <> :r AND o.status IN ('running', 'no_taker')"
                        + " AND coalesce(o.position_id, '') = :position",
                Map.of("game", game.getId(), "r", r.id(), "position", r.positionId() == null ? "" : r.positionId()),
                UUID.class));
        game.getMemberships().stream()
                .filter(m -> m.getUserId() != null && m.getStatus() == MembershipStatus.accepted)
                .forEach(m -> notMissed.add(m.getUserId()));
        return recipients(r.id()).stream().filter(u -> !notMissed.contains(u)).toList();
    }

    private List<UUID> recipients(UUID replacementId) {
        return jdbc.queryForList(
                "SELECT user_id FROM spot_offer_recipients WHERE replacement_id = :r ORDER BY offered_at, user_id",
                Map.of("r", replacementId),
                UUID.class);
    }

    private static Row map(ResultSet rs) throws SQLException {
        Timestamp next = rs.getTimestamp("next_wave_at");
        return new Row(
                rs.getObject("id", UUID.class),
                rs.getObject("game_id", UUID.class),
                rs.getString("position_id"),
                rs.getString("status"),
                rs.getInt("wave"),
                rs.getTimestamp("started_at").toInstant(),
                next == null ? null : next.toInstant());
    }

    private List<FormatPosition> rows(Game game) {
        return reference.formatPositions(game.getSportId(), game.getFormatId());
    }

    private String position(Game game, String positionId) {
        String position = positionId == null || positionId.isBlank() ? null : positionId.trim();
        if (!game.isPositionsEnabled()) {
            if (position != null) {
                throw app.courtal.common.error.ProblemHandler.fieldProblem("positionId", "This game has no positions.");
            }
            return null;
        }
        if (position == null
                || rows(game).stream().noneMatch(r -> r.positionId().equals(position))) {
            throw app.courtal.common.error.ProblemHandler.fieldProblem(
                    "positionId", "Pick one of the game's positions.");
        }
        return position;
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

    private static ApiException offerNotFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND, "offer-not-found", "Offer not found", "This spot was not offered to you.");
    }

    private static ApiException taken() {
        return RosterService.conflict("offer-taken", "Spot taken", "Someone took this spot first.");
    }
}
