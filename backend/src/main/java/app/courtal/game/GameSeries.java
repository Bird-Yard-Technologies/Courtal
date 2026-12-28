package app.courtal.game;

import app.courtal.api.model.SeriesDto;
import app.courtal.api.model.SeriesStatusDto;
import app.courtal.api.model.SeriesUpdateDto;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.reference.ReferenceData;
import app.courtal.reference.ReferenceData.FormatPosition;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Time;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Repeating games (E10, decision D8). A series creates each next game {@value #CREATE_DAYS_BEFORE} days before its day,
 * on the same weekday and local time in Cluj, with the settings saved in the series. Last time's players keep their
 * spots in the new game and each confirms for that week; leaving frees the spot.
 *
 * <p>The settings are a copy, not a link to a game: editing "only this game" never changes the next ones, while
 * "this and the next ones" saves the edited game's settings as the new copy.
 */
@Service
public class GameSeries {

    /** D8: the next game and its invite go out 3 days before the game. */
    static final int CREATE_DAYS_BEFORE = 3;

    enum Status {
        active,
        paused,
        ended
    }

    /** What every next game gets. */
    record Template(
            String sportId,
            String formatId,
            boolean positionsEnabled,
            String levelId,
            String cityId,
            String venueId,
            String customVenueName,
            int lengthMinutes,
            boolean openToEveryone,
            List<String> publicPositionIds,
            String linkJoin,
            String organiserPositionId,
            Integer priceBani,
            String paymentMethod,
            String paymentDetails,
            Integer lateCancelHours,
            String notes) {}

    record Row(
            UUID id,
            UUID organiserId,
            Repeat repeat,
            Status status,
            LocalTime startTime,
            LocalDate nextDay,
            LocalDate endsOn,
            Template template,
            UUID groupId) {

        int interval() {
            return repeat == Repeat.biweekly ? 14 : 7;
        }
    }

    private final NamedParameterJdbcTemplate jdbc;
    private final GameRepository games;
    private final ReferenceData reference;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final JsonMapper json;

    GameSeries(
            NamedParameterJdbcTemplate jdbc,
            GameRepository games,
            ReferenceData reference,
            ApplicationEventPublisher events,
            Clock clock,
            JsonMapper json) {
        this.jdbc = jdbc;
        this.games = games;
        this.reference = reference;
        this.events = events;
        this.clock = clock;
        this.json = json;
    }

    private Template templateOf(Game game) {
        String organiserPosition = game.getMemberships().stream()
                .filter(m -> m.getRole() == MembershipRole.organiser)
                .findFirst()
                // An organiser without a position (positions off, or none picked) has a null one; findFirst() on a
                // mapped null would throw.
                .map(Membership::getPositionId)
                .orElse(null);
        List<String> details = jdbc.queryForList(
                "SELECT payment_details FROM games WHERE id = :id", Map.of("id", game.getId()), String.class);
        return new Template(
                game.getSportId(),
                game.getFormatId(),
                game.isPositionsEnabled(),
                game.getLevelId(),
                game.getCityId(),
                game.getVenueId(),
                game.getCustomVenueName(),
                game.getLengthMinutes(),
                game.isOpenToEveryone(),
                List.copyOf(game.getPublicPositionIds()),
                game.getLinkJoin().name(),
                organiserPosition,
                game.getPriceBani(),
                game.getPaymentMethod(),
                details.isEmpty() ? null : details.getFirst(),
                game.getLateCancelHours(),
                game.getNotes());
    }

    // ---------------------------------------------------------------- starting and following edits

    /** Makes a new repeating game the first of a series. */
    void start(Game game) {
        UUID id = UUID.randomUUID();
        ZonedDateTime start = game.getStartsAt().atZone(GameService.CLUJ);
        Timestamp now = Timestamp.from(clock.instant());
        jdbc.update(
                """
                INSERT INTO game_series (id, organiser_id, repeat, start_time, next_day, template, group_id, created_at,
                                         updated_at)
                VALUES (:id, :organiser, :repeat, :time, :next, CAST(:template AS jsonb), :group, :now, :now)
                """,
                new MapSqlParameterSource()
                        .addValue("id", id)
                        .addValue("organiser", game.getOrganiserId())
                        .addValue("repeat", game.getRepeat().name())
                        .addValue("time", Time.valueOf(start.toLocalTime()))
                        .addValue("next", Date.valueOf(start.toLocalDate().plusDays(interval(game.getRepeat()))))
                        .addValue("template", json.writeValueAsString(templateOf(game)))
                        .addValue("group", game.getGroupId())
                        .addValue("now", now));
        game.setSeriesId(id);
    }

    /**
     * An edit of "this and the next games": the next games copy this game, its weekday and time. {@code repeat: once}
     * ends the series.
     */
    void follow(Game game) {
        Row s = row(game.getSeriesId());
        if (s == null || s.status() == Status.ended) {
            return;
        }
        if (game.getRepeat() == Repeat.once) {
            setStatus(s.id(), Status.ended);
            return;
        }
        ZonedDateTime start = game.getStartsAt().atZone(GameService.CLUJ);
        jdbc.update(
                """
                UPDATE game_series SET repeat = :repeat, start_time = :time, next_day = :next,
                                       template = CAST(:template AS jsonb), group_id = :group, updated_at = :now
                WHERE id = :id
                """,
                new MapSqlParameterSource()
                        .addValue("repeat", game.getRepeat().name())
                        .addValue("time", Time.valueOf(start.toLocalTime()))
                        .addValue("next", Date.valueOf(start.toLocalDate().plusDays(interval(game.getRepeat()))))
                        .addValue("template", json.writeValueAsString(templateOf(game)))
                        .addValue("group", game.getGroupId())
                        .addValue("now", Timestamp.from(clock.instant()))
                        .addValue("id", s.id()));
    }

    Repeat repeatOf(UUID seriesId) {
        Row s = row(seriesId);
        return s == null || s.status() == Status.ended ? Repeat.once : s.repeat();
    }

    // ---------------------------------------------------------------- organiser controls

    @Transactional(readOnly = true)
    public SeriesDto get(UUID organiserId, UUID seriesId) {
        return dto(owned(organiserId, seriesId));
    }

    @Transactional
    public SeriesDto update(UUID organiserId, UUID seriesId, SeriesUpdateDto in) {
        Row s = owned(organiserId, seriesId);
        if (s.status() == Status.ended) {
            throw new ApiException(
                    HttpStatus.CONFLICT, "series-ended", "Series ended", "This series was ended and cannot change.");
        }
        Status wanted = Status.valueOf(in.getStatus().getValue());
        LocalDate today = LocalDate.now(clock.withZone(GameService.CLUJ));
        if (in.getEndsOn() != null && in.getEndsOn().isBefore(today)) {
            throw ProblemHandler.fieldProblem("endsOn", "Choose today or a later day.");
        }
        LocalDate next = s.nextDay();
        if (s.status() == Status.paused && wanted == Status.active) {
            // Resume on the series' weekday, at least a day away.
            while (!next.isAfter(today)) {
                next = next.plusDays(s.interval());
            }
        }
        jdbc.update(
                "UPDATE game_series SET status = :status, ends_on = :ends, next_day = :next, updated_at = :now WHERE id = :id",
                new MapSqlParameterSource()
                        .addValue("status", wanted.name())
                        .addValue("ends", in.getEndsOn() == null ? null : Date.valueOf(in.getEndsOn()))
                        .addValue("next", Date.valueOf(next))
                        .addValue("now", Timestamp.from(clock.instant()))
                        .addValue("id", s.id()));
        return dto(row(s.id()));
    }

    /** No more games are added. The ones already created stay. */
    void end(UUID seriesId) {
        jdbc.update(
                "UPDATE game_series SET status = 'ended', updated_at = :now WHERE id = :id AND status <> 'ended'",
                Map.of("now", Timestamp.from(clock.instant()), "id", seriesId));
    }

    SeriesDto dto(UUID seriesId) {
        Row s = seriesId == null ? null : row(seriesId);
        return s == null ? null : dto(s);
    }

    private SeriesDto dto(Row s) {
        List<UUID> latest = jdbc.queryForList(
                "SELECT id FROM games WHERE series_id = :id ORDER BY starts_at DESC NULLS LAST LIMIT 1",
                Map.of("id", s.id()),
                UUID.class);
        return new SeriesDto(
                s.id(),
                SeriesDto.RepeatEnum.fromValue(s.repeat().name()),
                SeriesStatusDto.fromValue(s.status().name()),
                InviteMessages.weekdayId(s.nextDay().getDayOfWeek()),
                s.startTime().format(DateTimeFormatter.ofPattern("HH:mm")),
                s.endsOn(),
                s.status() == Status.ended ? null : s.nextDay(),
                latest.isEmpty() ? null : latest.getFirst(),
                s.groupId());
    }

    private Row owned(UUID organiserId, UUID seriesId) {
        Row s = row(seriesId);
        if (s == null || !organiserId.equals(s.organiserId())) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND,
                    "series-not-found",
                    "Series not found",
                    "This series does not exist or is not yours.");
        }
        return s;
    }

    // ---------------------------------------------------------------- creating the next games

    /**
     * Creates every game that is due by {@code today} (Cluj date), as the scheduled job does. Returns how many games it
     * created. A day missed while the server was down is skipped, never created in the past. A series whose organiser
     * is suspended waits, creating nothing (decision D29, Q2); after reinstatement it goes on from the next day due.
     */
    @Transactional
    public int createDue(LocalDate today) {
        List<Row> due = jdbc.query(
                "SELECT * FROM game_series s WHERE status = 'active' AND next_day <= :limit"
                        + " AND NOT EXISTS (SELECT 1 FROM suspensions su WHERE su.user_id = s.organiser_id)"
                        + " ORDER BY next_day FOR UPDATE OF s SKIP LOCKED",
                Map.of("limit", Date.valueOf(today.plusDays(CREATE_DAYS_BEFORE))),
                (rs, i) -> map(rs));
        int created = 0;
        for (Row s : due) {
            LocalDate next = s.nextDay();
            Status status = Status.active;
            while (!next.isAfter(today.plusDays(CREATE_DAYS_BEFORE))) {
                if (s.endsOn() != null && next.isAfter(s.endsOn())) {
                    status = Status.ended;
                    break;
                }
                if (next.isBefore(today)) {
                    next = next.plusDays(s.interval());
                    continue;
                }
                if (s.organiserId() == null) {
                    status = Status.ended;
                    break;
                }
                createOccurrence(s, next);
                created++;
                next = next.plusDays(s.interval());
            }
            if (status == Status.active && s.endsOn() != null && next.isAfter(s.endsOn())) {
                status = Status.ended;
            }
            jdbc.update(
                    "UPDATE game_series SET next_day = :next, status = :status, updated_at = :now WHERE id = :id",
                    new MapSqlParameterSource()
                            .addValue("next", Date.valueOf(next))
                            .addValue("status", status.name())
                            .addValue("now", Timestamp.from(clock.instant()))
                            .addValue("id", s.id()));
        }
        return created;
    }

    private void createOccurrence(Row s, LocalDate day) {
        Template template = s.template();
        String code = InviteCodes.next();
        while (games.existsByInviteCode(code)) {
            code = InviteCodes.next();
        }
        Game game = new Game(s.organiserId(), code, LinkJoin.valueOf(template.linkJoin()));
        game.setSportId(template.sportId());
        game.setFormatId(template.formatId());
        game.setPositionsEnabled(template.positionsEnabled());
        game.setLevelId(template.levelId());
        game.setCityId(template.cityId());
        game.setVenue(template.venueId(), template.customVenueName());
        game.setCourt(Court.have);
        game.setStartsAt(day.atTime(s.startTime()).atZone(GameService.CLUJ).toInstant());
        game.setLengthMinutes(template.lengthMinutes());
        game.setRepeat(s.repeat());
        game.setSeriesId(s.id());
        game.setGroupId(s.groupId());
        game.setOpenToEveryone(template.openToEveryone());
        game.setPublicPositionIds(List.copyOf(template.publicPositionIds()));
        game.setLateCancelHours(s.groupId() == null ? template.lateCancelHours() : null);
        game.setNotes(template.notes());
        game.setPriceBani(template.priceBani());
        game.setPaymentMethod(template.paymentMethod());

        // Spots per position, as the template's format has them.
        Map<String, Integer> room = new HashMap<>();
        for (FormatPosition p : reference.formatPositions(template.sportId(), template.formatId())) {
            room.merge(template.positionsEnabled() ? p.positionId() : "", p.spots(), Integer::sum);
        }
        String organiserPosition = template.organiserPositionId();
        Membership organiser =
                game.addMembership(MembershipRole.organiser, MembershipSource.organiser, MembershipStatus.accepted);
        organiser.setUserId(s.organiserId());
        organiser.setPositionId(template.positionsEnabled() ? organiserPosition : null);
        room.merge(template.positionsEnabled() ? key(organiserPosition) : "", -1, Integer::sum);

        // D8: last time's players keep their spots and confirm for this week. Friends added by name need no
        // confirmation; the organiser answers for them. A series linked to a group carries nobody over: its members
        // sign up for each game (D29 Q25, COURTAL-156).
        List<UUID> toConfirm = new ArrayList<>();
        for (Membership m : s.groupId() != null ? List.<Membership>of() : previousRoster(s.id())) {
            if (m.getRole() != MembershipRole.player
                    || m.getStatus() != MembershipStatus.accepted
                    || (m.getUserId() == null && m.getGuestName() == null)
                    || s.organiserId().equals(m.getUserId())) {
                continue;
            }
            String position = template.positionsEnabled() ? m.getPositionId() : null;
            String slot = key(position);
            if (room.getOrDefault(slot, 0) <= 0) {
                continue;
            }
            room.merge(slot, -1, Integer::sum);
            Membership copy = game.addMembership(MembershipRole.player, m.getSource(), MembershipStatus.accepted);
            copy.setUserId(m.getUserId());
            copy.setGuestName(m.getGuestName());
            copy.setPositionId(position);
            copy.setConfirmed(m.getUserId() == null);
            if (m.getUserId() != null) {
                toConfirm.add(m.getUserId());
            }
        }
        Game saved = games.saveAndFlush(game);
        if (template.paymentDetails() != null) {
            jdbc.update(
                    "UPDATE games SET payment_details = :details WHERE id = :id",
                    Map.of("details", template.paymentDetails(), "id", saved.getId()));
        }
        events.publishEvent(new GameEvents.GameCreated(saved.getId(), s.organiserId()));
        events.publishEvent(new GameEvents.NextGameCreated(saved.getId(), s.id(), List.copyOf(toConfirm)));
    }

    /** The roster of the newest game of the series so far, whatever happened to it. */
    private List<Membership> previousRoster(UUID seriesId) {
        List<UUID> latest = jdbc.queryForList(
                "SELECT id FROM games WHERE series_id = :id ORDER BY starts_at DESC NULLS LAST LIMIT 1",
                Map.of("id", seriesId),
                UUID.class);
        if (latest.isEmpty()) {
            return List.of();
        }
        return games.findWithMembershipsById(latest.getFirst())
                .map(g -> g.getMemberships().stream()
                        .sorted((a, b) -> a.getCreatedAt().compareTo(b.getCreatedAt()))
                        .toList())
                .orElse(List.of());
    }

    // ---------------------------------------------------------------- helpers

    private Row row(UUID id) {
        List<Row> found = jdbc.query("SELECT * FROM game_series WHERE id = :id", Map.of("id", id), (rs, i) -> map(rs));
        return found.isEmpty() ? null : found.getFirst();
    }

    private void setStatus(UUID id, Status status) {
        jdbc.update(
                "UPDATE game_series SET status = :status, updated_at = :now WHERE id = :id",
                new MapSqlParameterSource()
                        .addValue("status", status.name())
                        .addValue("now", Timestamp.from(clock.instant()))
                        .addValue("id", id));
    }

    private Row map(ResultSet rs) throws SQLException {
        Date ends = rs.getDate("ends_on");
        return new Row(
                rs.getObject("id", UUID.class),
                rs.getObject("organiser_id", UUID.class),
                Repeat.valueOf(rs.getString("repeat")),
                Status.valueOf(rs.getString("status")),
                rs.getTime("start_time").toLocalTime(),
                rs.getDate("next_day").toLocalDate(),
                ends == null ? null : ends.toLocalDate(),
                json.readValue(rs.getString("template"), Template.class),
                rs.getObject("group_id", UUID.class));
    }

    private static int interval(Repeat repeat) {
        return repeat == Repeat.biweekly ? 14 : 7;
    }

    private static String key(String positionId) {
        return positionId == null ? "" : positionId;
    }
}
