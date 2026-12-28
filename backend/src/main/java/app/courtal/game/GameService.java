package app.courtal.game;

import app.courtal.api.model.GameCourtInputDto;
import app.courtal.api.model.GameInputDto;
import app.courtal.api.model.NamedSpotDto;
import app.courtal.api.model.TimeWindowIdDto;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.text.ContactDetails;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import app.courtal.safety.Blocks;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Organising, editing and cancelling games, with the rules from the spec, so every client gets them for free. Only
 * the organiser can change a game; to anyone else it does not exist.
 */
@Service
public class GameService {

    public static final ZoneId CLUJ = ZoneId.of("Europe/Bucharest");
    static final LocalTime FIRST_START = LocalTime.of(6, 0);
    static final LocalTime LAST_START = LocalTime.of(23, 30);
    static final int DAYS_AHEAD = 7;
    static final int MAX_NAME = 60;

    private final GameRepository games;
    private final ReferenceData reference;
    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final GameSeries series;
    private final CostSplits costs;
    private final GameCourts courts;
    private final PlayedWith playedWith;
    private final Blocks blocks;
    private final GameFields fields;

    GameService(
            GameRepository games,
            ReferenceData reference,
            JdbcTemplate jdbc,
            JsonMapper json,
            ApplicationEventPublisher events,
            Clock clock,
            GameSeries series,
            CostSplits costs,
            GameCourts courts,
            PlayedWith playedWith,
            Blocks blocks,
            GameFields fields) {
        this.games = games;
        this.reference = reference;
        this.jdbc = jdbc;
        this.json = json;
        this.events = events;
        this.clock = clock;
        this.series = series;
        this.costs = costs;
        this.courts = courts;
        this.playedWith = playedWith;
        this.blocks = blocks;
        this.fields = fields;
    }

    /**
     * Makes the game, with its court when the organiser asked for one: a court that cannot be had leaves no game. The
     * same court request sent again gives the game already made, and so does the same request key (COURTAL-420).
     */
    @Transactional
    public Game create(UUID organiserId, GameInputDto input) {
        UUID key = input.getRequestKey();
        if (key != null) {
            // Two of the same request at once: the second waits, then finds the game of the first.
            jdbc.queryForList("SELECT pg_advisory_xact_lock(hashtext(?))", "game " + organiserId + key);
            Optional<UUID> made = jdbc
                    .queryForList(
                            "SELECT id FROM games WHERE organiser_id = ? AND request_key = ?",
                            UUID.class,
                            organiserId,
                            key)
                    .stream()
                    .findFirst();
            if (made.isPresent()) {
                return owned(organiserId, made.get());
            }
        }
        if (input.getCourtBooking() != null) {
            Optional<UUID> made = courts.madeWith(organiserId, input.getCourtBooking());
            if (made.isPresent()) {
                return owned(organiserId, made.get());
            }
            onlyWhenNew(input.getCourtBooking());
        }
        Plan plan = validate(input, organiserId, Set.of(), null);
        String code = InviteCodes.next();
        while (games.existsByInviteCode(code)) {
            code = InviteCodes.next();
        }
        Game game =
                new Game(organiserId, code, LinkJoin.valueOf(input.getLinkJoin().getValue()));
        apply(game, input, plan);
        Membership organiser =
                game.addMembership(MembershipRole.organiser, MembershipSource.organiser, MembershipStatus.accepted);
        organiser.setUserId(organiserId);
        organiser.setPositionId(plan.organiserPositionId);
        addNamed(game, plan.named);
        Game saved = games.saveAndFlush(game);
        if (key != null) {
            jdbc.update("UPDATE games SET request_key = ? WHERE id = ?", key, saved.getId());
        }
        if (saved.getRepeat() != Repeat.once) {
            series.start(saved);
            saved = games.saveAndFlush(saved);
        }
        // Last, so other players wait for this court only a moment.
        if (input.getCourtBooking() != null) {
            courts.set(organiserId, saved, input.getCourtBooking(), null);
            saved = games.saveAndFlush(saved);
        }
        events.publishEvent(new GameEvents.GameCreated(saved.getId(), organiserId));
        for (UUID added : accounts(plan)) {
            events.publishEvent(new GameEvents.PlayerAdded(saved.getId(), added, organiserId));
        }
        return saved;
    }

    /** Whether a new game could be made of this, without making it; its court is not looked at. */
    @Transactional(readOnly = true)
    public void check(UUID organiserId, GameInputDto input) {
        validate(input, organiserId, Set.of(), null);
    }

    @Transactional(readOnly = true)
    public Game get(UUID organiserId, UUID gameId) {
        return owned(organiserId, gameId);
    }

    /** Only this game, or this game and the next games of its series (E10). */
    public enum Scope {
        this_game,
        following
    }

    /** Same fields and rules as creating. Players who joined themselves keep their spots, or the edit is refused. */
    @Transactional
    public Game update(UUID organiserId, UUID gameId, GameInputDto input) {
        return update(organiserId, gameId, input, Scope.this_game);
    }

    @Transactional
    public Game update(UUID organiserId, UUID gameId, GameInputDto input, Scope scope) {
        // One edit at a time, so that two sent together cannot both be the first.
        games.lockById(gameId);
        Game game = owned(organiserId, gameId);
        if (game.getStatus() == GameStatus.finished) {
            throw new ApiException(
                    HttpStatus.CONFLICT, "game-past", "Game over", "This game already happened and cannot be edited.");
        }
        if (game.getStatus() != GameStatus.scheduled) {
            throw new ApiException(
                    HttpStatus.CONFLICT, "game-cancelled", "Game cancelled", "A cancelled game cannot be edited.");
        }
        if (input.getBasedOn() != null && !input.getBasedOn().equals(fields.revision(game))) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "game-changed",
                    "Game changed meanwhile",
                    "The game was changed after this form was opened. Load it again.");
        }
        List<Membership> namedBefore = game.getMemberships().stream()
                .filter(m ->
                        m.isActive() && m.getSource() == MembershipSource.added_by_organiser && m.getUserId() != null)
                .toList();
        Set<UUID> alreadyIn = namedBefore.stream().map(Membership::getUserId).collect(Collectors.toSet());
        Plan plan = validate(input, organiserId, alreadyIn, game.getStartsAt());
        Repeat wanted = Repeat.valueOf(input.getRepeat().getValue());
        if (game.getSeriesId() != null && scope == Scope.this_game && wanted != series.repeatOf(game.getSeriesId())) {
            throw field("repeat", "To change how it repeats, edit this game and the next ones.");
        }
        Map<String, Object> before = snapshot(game);
        GameCourts.Place place = GameCourts.Place.of(game);

        // Spots the organiser filled are replaced by the new list; everyone else keeps theirs.
        List<Membership> keep = game.getMemberships().stream()
                .filter(m -> m.isActive()
                        && m.getRole() == MembershipRole.player
                        && m.getSource() != MembershipSource.added_by_organiser)
                .toList();
        Map<String, Integer> used = new HashMap<>();
        used.merge(key(plan.organiserPositionId), 1, Integer::sum);
        plan.named.forEach(n -> used.merge(key(n.positionId()), 1, Integer::sum));
        for (Membership m : keep) {
            String position = input.getPositionsEnabled() ? m.getPositionId() : null;
            if (input.getPositionsEnabled() && (position == null || !plan.capacity.containsKey(position))) {
                throw spotTaken("Someone already joined without that position. Keep their position in the game.");
            }
            used.merge(key(position), 1, Integer::sum);
        }
        for (Map.Entry<String, Integer> e : used.entrySet()) {
            int capacity = plan.capacity.getOrDefault(e.getKey(), 0);
            if (e.getValue() > capacity) {
                throw spotTaken("More people are in than this would leave room for. Keep at least " + e.getValue()
                        + " spots" + (e.getKey().isEmpty() ? "" : " for " + e.getKey()) + ".");
            }
        }

        apply(game, input, plan);
        game.setLinkJoin(LinkJoin.valueOf(input.getLinkJoin().getValue()));
        for (Membership m : game.getMemberships()) {
            if (m.getRole() == MembershipRole.organiser) {
                m.setPositionId(plan.organiserPositionId);
            } else if (m.getSource() == MembershipSource.added_by_organiser && m.isActive()) {
                m.setStatus(MembershipStatus.removed);
            } else if (!input.getPositionsEnabled()) {
                m.setPositionId(null);
            }
        }
        // Write the removals first: the same person may be named again, and holds one active spot at a time.
        games.saveAndFlush(game);
        addNamed(game, plan.named);
        games.saveAndFlush(game);

        if (game.getSeriesId() == null && game.getRepeat() != Repeat.once) {
            series.start(game);
            games.saveAndFlush(game);
        } else if (game.getSeriesId() != null && scope == Scope.following) {
            series.follow(game);
        }
        courts.set(organiserId, game, input.getCourtBooking(), place);
        games.saveAndFlush(game);
        costs.takeOver(game.getId());

        List<UUID> named = accounts(plan);
        List<UUID> added = named.stream().filter(id -> !alreadyIn.contains(id)).toList();
        Map<String, Map<String, Object>> changes = diff(before, snapshot(game));
        if (!changes.isEmpty()) {
            record(game.getId(), organiserId, "edited", changes);
            events.publishEvent(new GameEvents.GameEdited(game.getId(), organiserId, changes, added));
        }
        for (UUID userId : added) {
            events.publishEvent(new GameEvents.PlayerAdded(game.getId(), userId, organiserId));
        }
        events.publishEvent(new GameEvents.PlayersSaved(game.getId()));
        for (Membership m : namedBefore) {
            if (!named.contains(m.getUserId())) {
                events.publishEvent(new GameEvents.PlayerRemoved(game.getId(), m.getId(), m.getUserId(), organiserId));
            }
        }
        return game;
    }

    /** The court it may have booked stays the organiser's. */
    @Transactional
    public Game cancel(UUID organiserId, UUID gameId) {
        return cancel(organiserId, gameId, false, false);
    }

    /**
     * The game leaves every list and its link says it is cancelled. Cancelling twice changes nothing. Its court is
     * cancelled too with {@code cancelCourt}, or stays the organiser's booking. With {@code endSeries} no more games of
     * its series are added; without it the series goes on.
     */
    @Transactional
    public Game cancel(UUID organiserId, UUID gameId, boolean cancelCourt, boolean endSeries) {
        Game game = owned(organiserId, gameId);
        if (game.getStatus() == GameStatus.scheduled) {
            courts.gameCancelled(game, cancelCourt);
            game.cancel(clock.instant());
            games.saveAndFlush(game);
            record(game.getId(), organiserId, "cancelled", Map.of());
            events.publishEvent(new GameEvents.GameCancelled(game.getId(), organiserId));
        }
        if (endSeries && game.getSeriesId() != null) {
            series.end(game.getSeriesId());
        }
        return game;
    }

    /** A new game has no court to move, leave or cancel. */
    private static void onlyWhenNew(GameCourtInputDto in) {
        if (in.getAction() != GameCourtInputDto.ActionEnum.BOOK && in.getAction() != GameCourtInputDto.ActionEnum.USE) {
            throw field("courtBooking.action", "A new game can only book a court or use a booking.");
        }
    }

    // ---------------------------------------------------------------- rules

    private record Named(String positionId, String name, UUID userId) {}

    /** What validation worked out: spots per position, the organiser's position, the people to add, the start. */
    private record Plan(
            Map<String, Integer> capacity,
            String organiserPositionId,
            List<Named> named,
            Instant startsAt,
            UUID groupId) {}

    /**
     * {@code alreadyIn}: the people the organiser put into this game before, who may stay whatever happened since.
     * {@code startBefore}: when the changed game starts, which may stay also once it has started (COURTAL-419).
     */
    private Plan validate(GameInputDto in, UUID organiserId, Set<UUID> alreadyIn, Instant startBefore) {
        String sport = in.getSportId();
        if (!reference.sportExists(sport)) {
            throw field("sportId", "Choose a sport from the list.");
        }
        if (!reference.formatExists(sport, in.getFormatId())) {
            throw field("formatId", "Choose a format this sport has.");
        }
        if (!reference.cityExists(in.getCityId())) {
            throw field("cityId", "Choose a city from the list.");
        }

        // Where: a venue that hosts the sport, or a typed name. One of them, or none yet for "Find one later".
        String venue = blankToNull(in.getVenueId());
        String typed = blankToNull(in.getCustomVenueName());
        boolean later = "find_later".equals(in.getCourt().getValue());
        if (venue != null && typed != null || venue == null && typed == null && !later) {
            throw field("venueId", "Choose a venue or type where you play.");
        }
        if (typed != null) {
            ContactDetails.refuseInName("customVenueName", typed);
        }
        if (venue != null && !reference.venueHostsSport(venue, sport)) {
            throw field("venueId", "This venue does not host this sport. Choose another one.");
        }

        // When.
        LocalDate today = LocalDate.now(clock.withZone(CLUJ));
        Instant startsAt = null;
        if ("have".equals(in.getCourt().getValue())) {
            if (in.getDay() == null) {
                throw field("day", "Choose a day.");
            }
            if (in.getStartTime() == null) {
                throw field("startTime", "Choose a start time.");
            }
            LocalTime time = LocalTime.parse(in.getStartTime());
            if (time.isBefore(FIRST_START) || time.isAfter(LAST_START) || time.getMinute() % 30 != 0) {
                throw field("startTime", "Start between 06:00 and 23:30, on the hour or half hour.");
            }
            startsAt = in.getDay().atTime(time).atZone(CLUJ).toInstant();
            if (!startsAt.equals(startBefore)) {
                checkDay("day", in.getDay(), today);
                if (!startsAt.isAfter(clock.instant())) {
                    throw field("startTime", "This time has already passed. Choose a later one.");
                }
            }
            if (!in.getCandidateDays().isEmpty() || !in.getTimeWindowIds().isEmpty()) {
                throw field("candidateDays", "Days and time windows are only for \"Find one later\".");
            }
        } else {
            if (in.getDay() != null || in.getStartTime() != null) {
                throw field("day", "With \"Find one later\", choose days and time windows instead.");
            }
            if (in.getCandidateDays().isEmpty()) {
                throw field("candidateDays", "Choose at least one day.");
            }
            if (new HashSet<>(in.getCandidateDays()).size()
                    != in.getCandidateDays().size()) {
                throw field("candidateDays", "Each day can be chosen once.");
            }
            for (LocalDate d : in.getCandidateDays()) {
                checkDay("candidateDays", d, today);
            }
            if (in.getTimeWindowIds().isEmpty()) {
                throw field("timeWindowIds", "Choose at least one time of day.");
            }
            if (new HashSet<>(in.getTimeWindowIds()).size()
                    != in.getTimeWindowIds().size()) {
                throw field("timeWindowIds", "Each time of day can be chosen once.");
            }
        }

        // Positions and spots.
        List<FormatPosition> rows = reference.formatPositions(sport, in.getFormatId());
        boolean hasPositions = rows.size() > 1 || !rows.getFirst().positionId().equals("player");
        boolean positions = Boolean.TRUE.equals(in.getPositionsEnabled());
        if (positions && !hasPositions) {
            throw field("positionsEnabled", "This format has no positions.");
        }
        Map<String, Integer> capacity = new LinkedHashMap<>();
        if (positions) {
            rows.forEach(r -> capacity.put(r.positionId(), r.spots()));
        } else {
            capacity.put("", rows.stream().mapToInt(FormatPosition::spots).sum());
        }

        String organiserPosition = blankToNull(in.getOrganiserPositionId());
        if (positions) {
            if (organiserPosition == null) {
                organiserPosition = rows.getFirst().positionId();
            } else if (!capacity.containsKey(organiserPosition)) {
                throw field("organiserPositionId", "Choose a position this format has.");
            }
        } else if (organiserPosition != null) {
            throw field("organiserPositionId", "Positions are off, so leave your position empty.");
        }

        Map<String, Integer> used = new HashMap<>();
        used.merge(key(organiserPosition), 1, Integer::sum);
        List<Named> named = new ArrayList<>();
        Set<UUID> people = new HashSet<>();
        people.add(organiserId);
        for (int i = 0; i < in.getNamedPlayers().size(); i++) {
            NamedSpotDto spot = in.getNamedPlayers().get(i);
            String at = "namedPlayers[" + i + "]";
            String name = blankToNull(spot.getName());
            if ((name == null) == (spot.getUserId() == null)) {
                throw field(at + ".name", "Add a name, or pick someone you played with.");
            }
            if (name != null && name.length() > MAX_NAME) {
                throw field(at + ".name", "Use at most " + MAX_NAME + " characters.");
            }
            if (name != null && ContactDetails.in(name)) {
                throw field(at + ".name", "Leave out phone numbers, email addresses and links.");
            }
            if (spot.getUserId() != null
                    && (!(alreadyIn.contains(spot.getUserId()) || mayAdd(organiserId, spot.getUserId()))
                            || !people.add(spot.getUserId()))) {
                throw field(at + ".userId", "This person cannot be added.");
            }
            String position = blankToNull(spot.getPositionId());
            if (positions && (position == null || !capacity.containsKey(position))) {
                throw field(at + ".positionId", "Choose a position this format has.");
            }
            if (!positions && position != null) {
                throw field(at + ".positionId", "Positions are off, so leave the position empty.");
            }
            if (used.merge(key(position), 1, Integer::sum) > capacity.get(key(position))) {
                throw field(at + ".positionId", "This position is already full.");
            }
            named.add(new Named(position, name, spot.getUserId()));
        }

        // A series needs a day and time to repeat on.
        if (!"once".equals(in.getRepeat().getValue())
                && !"have".equals(in.getCourt().getValue())) {
            throw field("repeat", "Only a game with a set day and time can repeat.");
        }

        // Who can join from the public list.
        if (Boolean.TRUE.equals(in.getOpenToEveryone())) {
            for (String p : in.getPublicPositionIds()) {
                if (!positions || !capacity.containsKey(p)) {
                    throw field("publicPositionIds", "Choose positions this game has.");
                }
            }
            if (positions && in.getPublicPositionIds().isEmpty()) {
                throw field("publicPositionIds", "Choose at least one position strangers can ask for.");
            }
        } else if (!in.getPublicPositionIds().isEmpty()) {
            throw field("publicPositionIds", "Turn on \"Open to everyone\" to choose public positions.");
        }

        UUID groupId = in.getGroupId();
        if (groupId != null) {
            checkGroup(groupId, organiserId, sport, in.getDay(), startsAt);
        }

        // A late time of its own only outside a group, for a game with a day and time; a group uses its lateAfter.
        if (in.getLateCancelHours() != null) {
            if (groupId != null) {
                throw field("lateCancelHours", "A group's game uses the group's late cancelling time.");
            }
            if (startsAt == null) {
                throw field("lateCancelHours", "Only a game with a day and time can have a late cancelling time.");
            }
        }

        String notes = Notes.clean(in.getNotes());
        if (notes != null && ContactDetails.in(notes)) {
            throw field("notes", "Leave out phone numbers, email addresses and links.");
        }

        return new Plan(capacity, organiserPosition, named, startsAt, groupId);
    }

    private record GroupFacts(UUID organiserId, String sportId, int lateDaysBefore, LocalTime lateTime) {}

    /**
     * "For a group": one of the organiser's own groups, of the game's sport, for a game with a day and time (D22) that
     * starts after cancelling becomes late in that group.
     */
    private void checkGroup(UUID groupId, UUID organiserId, String sport, LocalDate day, Instant startsAt) {
        List<GroupFacts> found = jdbc.query(
                "SELECT organiser_id, sport_id, late_days_before, late_time FROM groups WHERE id = ?",
                (rs, i) -> new GroupFacts(
                        rs.getObject("organiser_id", UUID.class),
                        rs.getString("sport_id"),
                        rs.getInt("late_days_before"),
                        rs.getTime("late_time").toLocalTime()),
                groupId);
        if (found.isEmpty() || !organiserId.equals(found.getFirst().organiserId())) {
            throw field("groupId", "Choose one of your groups.");
        }
        GroupFacts group = found.getFirst();
        if (!group.sportId().equals(sport)) {
            throw field("groupId", "Choose a group of this sport.");
        }
        if (startsAt == null) {
            throw field("groupId", "A group's game needs a day and a time.");
        }
        Instant late = day.minusDays(group.lateDaysBefore())
                .atTime(group.lateTime())
                .atZone(CLUJ)
                .toInstant();
        if (!late.isBefore(startsAt)) {
            throw field("groupId", "In this group, cancelling becomes late after this start. Choose a later time.");
        }
    }

    private void checkDay(String field, LocalDate day, LocalDate today) {
        if (day.isBefore(today) || !day.isBefore(today.plusDays(DAYS_AHEAD))) {
            throw field(field, "Choose today or one of the next 6 days.");
        }
    }

    private void apply(Game game, GameInputDto in, Plan plan) {
        game.setSportId(in.getSportId());
        game.setFormatId(in.getFormatId());
        game.setPositionsEnabled(Boolean.TRUE.equals(in.getPositionsEnabled()));
        if (!reference.levelExists(in.getLevelId().getValue())) {
            throw ProblemHandler.fieldProblem("levelId", "Choose a level from the list.");
        }
        game.setLevelId(in.getLevelId().getValue());
        game.setCityId(in.getCityId());
        game.setVenue(
                blankToNull(in.getVenueId()),
                blankToNull(in.getCustomVenueName()) == null
                        ? null
                        : in.getCustomVenueName().trim());
        game.setCourt(Court.valueOf(in.getCourt().getValue()));
        game.setStartsAt(plan.startsAt());
        game.setCandidateDays(in.getCandidateDays().stream().sorted().toList());
        game.setTimeWindowIds(
                in.getTimeWindowIds().stream().map(TimeWindowIdDto::getValue).toList());
        game.setLengthMinutes(in.getLengthMinutes().getValue());
        game.setRepeat(Repeat.valueOf(in.getRepeat().getValue()));
        game.setGroupId(plan.groupId());
        game.setOpenToEveryone(Boolean.TRUE.equals(in.getOpenToEveryone()));
        game.setPublicPositionIds(in.getPublicPositionIds());
        game.setLateCancelHours(
                in.getLateCancelHours() == null ? null : in.getLateCancelHours().getValue());
        game.setNotes(Notes.clean(in.getNotes()));
    }

    /**
     * Only someone they played with, and nobody blocked either way. The answer is the same for an account that does not
     * exist, so ids cannot be tried out (COURTAL-366).
     */
    private boolean mayAdd(UUID organiserId, UUID userId) {
        return playedWith.together(organiserId, userId)
                && !blocks.has(organiserId, userId)
                && !blocks.has(userId, organiserId);
    }

    private static void addNamed(Game game, List<Named> named) {
        for (Named n : named) {
            Membership m = game.addMembership(
                    MembershipRole.player, MembershipSource.added_by_organiser, MembershipStatus.accepted);
            m.setPositionId(n.positionId());
            m.setGuestName(n.name() == null ? null : n.name().trim());
            m.setUserId(n.userId());
        }
    }

    private static List<UUID> accounts(Plan plan) {
        return plan.named.stream().map(Named::userId).filter(Objects::nonNull).toList();
    }

    private Game owned(UUID organiserId, UUID gameId) {
        return games.findWithMembershipsById(gameId)
                .filter(g -> organiserId.equals(g.getOrganiserId()))
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "game-not-found",
                        "Game not found",
                        "This game does not exist or is not yours."));
    }

    // ---------------------------------------------------------------- change log

    private static Map<String, Object> snapshot(Game g) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("format", g.getSportId() + "/" + g.getFormatId());
        s.put("positionsEnabled", g.isPositionsEnabled());
        s.put("level", g.getLevelId());
        s.put("city", g.getCityId());
        s.put("venue", g.getVenueId() != null ? g.getVenueId() : g.getCustomVenueName());
        s.put("court", g.getCourt().name());
        s.put("startsAt", g.getStartsAt() == null ? null : g.getStartsAt().toString());
        s.put(
                "candidateDays",
                g.getCandidateDays().stream().map(LocalDate::toString).toList());
        s.put("timeWindows", List.copyOf(g.getTimeWindowIds()));
        s.put("lengthMinutes", g.getLengthMinutes());
        s.put("repeat", g.getRepeat().name());
        s.put("openToEveryone", g.isOpenToEveryone());
        s.put("publicPositions", List.copyOf(g.getPublicPositionIds()));
        s.put("linkJoin", g.getLinkJoin().name());
        s.put("lateCancelHours", g.getLateCancelHours());
        s.put("notes", g.getNotes());
        return s;
    }

    private static Map<String, Map<String, Object>> diff(Map<String, Object> before, Map<String, Object> after) {
        Map<String, Map<String, Object>> changes = new LinkedHashMap<>();
        for (String k : before.keySet()) {
            if (!Objects.equals(before.get(k), after.get(k))) {
                Map<String, Object> change = new LinkedHashMap<>();
                change.put("from", before.get(k));
                change.put("to", after.get(k));
                changes.put(k, change);
            }
        }
        return changes;
    }

    private void record(UUID gameId, UUID by, String kind, Map<String, Map<String, Object>> changes) {
        jdbc.update(
                "INSERT INTO game_changes (id, game_id, changed_by, changed_at, kind, changes)"
                        + " VALUES (?, ?, ?, ?, ?, ?::jsonb)",
                UUID.randomUUID(),
                gameId,
                by,
                Timestamp.from(clock.instant()),
                kind,
                json.writeValueAsString(changes));
    }

    // ---------------------------------------------------------------- helpers

    private static String key(String positionId) {
        return positionId == null ? "" : positionId;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static ApiException field(String field, String message) {
        return ProblemHandler.fieldProblem(field, message);
    }

    private static ApiException spotTaken(String detail) {
        return new ApiException(HttpStatus.CONFLICT, "spot-taken", "Spot taken", detail);
    }
}
