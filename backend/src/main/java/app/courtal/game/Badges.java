package app.courtal.game;

import app.courtal.api.model.BadgeDto;
import app.courtal.api.model.BadgesListDto;
import app.courtal.user.Language;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Badges: progress and the date earned, per person. Checked when a game finishes ({@link GameEvents.GameFinished}),
 * for everyone who played in it, never on a page load. Earning one publishes {@link GameEvents.BadgeEarned}, for the
 * Home feed (E10) and a notification. Progress never goes back and an earned badge stays earned.
 */
@Service
public class Badges {

    private static final Logger log = LoggerFactory.getLogger(Badges.class);

    /** My finished games. Aliases: {@code g} game, {@code m} my membership. */
    private static final String FINISHED = "FROM memberships m JOIN games g ON g.id = m.game_id"
            + " WHERE m.user_id = :me AND m.status = 'accepted' AND g.status = 'finished' AND" + PlayerStats.CAME;

    private final NamedParameterJdbcTemplate jdbc;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    Badges(NamedParameterJdbcTemplate jdbc, ApplicationEventPublisher events, Clock clock) {
        this.jdbc = jdbc;
        this.events = events;
        this.clock = clock;
    }

    @TransactionalEventListener(fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(GameEvents.GameFinished e) {
        List<UUID> players = jdbc.queryForList(
                "SELECT DISTINCT user_id FROM memberships WHERE game_id = :game AND status = 'accepted'"
                        + " AND user_id IS NOT NULL",
                Map.of("game", e.gameId()),
                UUID.class);
        for (UUID player : players) {
            try {
                check(player, e.gameId());
            } catch (RuntimeException ex) {
                log.error("Could not check the badges of {} after game {}", player, e.gameId(), ex);
            }
        }
    }

    /** Recomputes one person's badges from their finished games and stores what changed. */
    @Transactional
    public void check(UUID me) {
        check(me, null);
    }

    /** As {@link #check(UUID)}, after {@code gameId} finished: the badges it earns are credited to that game. */
    @Transactional
    public void check(UUID me, UUID gameId) {
        Map<String, Integer> raw = BadgeRules.progress(facts(me));
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        record Row(String id, int target, int progress, boolean earned) {}
        List<Row> rows = jdbc.query(
                "SELECT b.id, b.target, coalesce(ub.progress, 0) AS progress, ub.earned_at IS NOT NULL AS earned"
                        + " FROM badges b LEFT JOIN user_badges ub ON ub.badge_id = b.id AND ub.user_id = :me",
                Map.of("me", me),
                (rs, i) -> new Row(
                        rs.getString("id"), rs.getInt("target"), rs.getInt("progress"), rs.getBoolean("earned")));
        for (Row row : rows) {
            if (!raw.containsKey(row.id())) {
                log.warn("No rule for badge {} from the seed", row.id());
                continue;
            }
            int progress = Math.max(row.progress(), Math.min(raw.get(row.id()), row.target()));
            boolean earnedNow = !row.earned() && progress >= row.target();
            if (progress == row.progress() && !earnedNow) {
                continue;
            }
            jdbc.update(
                    """
                    INSERT INTO user_badges (user_id, badge_id, progress, earned_at, updated_at)
                    VALUES (:me, :badge, :progress, :earned, :now)
                    ON CONFLICT (user_id, badge_id) DO UPDATE
                    SET progress = greatest(user_badges.progress, excluded.progress),
                        earned_at = coalesce(user_badges.earned_at, excluded.earned_at),
                        updated_at = excluded.updated_at
                    """,
                    new MapSqlParameterSource()
                            .addValue("me", me)
                            .addValue("badge", row.id())
                            .addValue("progress", progress)
                            .addValue("earned", earnedNow ? Timestamp.from(now) : null)
                            .addValue("now", Timestamp.from(now)));
            if (earnedNow) {
                events.publishEvent(new GameEvents.BadgeEarned(me, row.id(), gameId, now));
            }
        }
    }

    /** Every badge in the seed's order, with my progress and when I earned it. */
    @Transactional(readOnly = true)
    public BadgesListDto list(UUID me) {
        List<String> lang =
                jdbc.queryForList("SELECT language FROM users WHERE id = :id", Map.of("id", me), String.class);
        boolean ro = !lang.isEmpty() && Language.valueOf(lang.getFirst()) == Language.ro;
        List<BadgeDto> items = jdbc.query(
                "SELECT b.id, b.title_en, b.title_ro, b.target, b.icon_path, coalesce(ub.progress, 0) AS progress,"
                        + " ub.earned_at FROM badges b"
                        + " LEFT JOIN user_badges ub ON ub.badge_id = b.id AND ub.user_id = :me"
                        + " ORDER BY b.sort_order, b.id",
                Map.of("me", me),
                (rs, i) -> {
                    Timestamp earned = rs.getTimestamp("earned_at");
                    return new BadgeDto(
                            rs.getString("id"),
                            ro ? rs.getString("title_ro") : rs.getString("title_en"),
                            rs.getString("icon_path"),
                            rs.getInt("target"),
                            rs.getInt("progress"),
                            earned == null ? null : earned.toInstant().atOffset(ZoneOffset.UTC));
                });
        return new BadgesListDto(items);
    }

    private BadgeRules.Facts facts(UUID me) {
        MapSqlParameterSource p =
                new MapSqlParameterSource().addValue("me", me).addValue("now", Timestamp.from(clock.instant()));
        Map<String, Integer> n = new HashMap<>();
        jdbc.query(
                "SELECT count(DISTINCT g.id) AS played,"
                        + " count(DISTINCT g.id) FILTER (WHERE g.organiser_id = :me) AS organised,"
                        + " count(DISTINCT g.id) FILTER (WHERE g.organiser_id = :me AND"
                        + "   (SELECT count(*) FROM memberships c WHERE c.game_id = g.id AND c.status = 'accepted')"
                        + "   >= (SELECT f.total_players FROM formats f"
                        + "       WHERE f.sport_id = g.sport_id AND f.id = g.format_id)) AS full_squads,"
                        + " count(DISTINCT g.sport_id) AS sports,"
                        + " count(DISTINCT g.id) FILTER (WHERE " + PlayerHistory.NEW_TO_ME + " > 0) AS with_new "
                        + FINISHED,
                p,
                rs -> {
                    n.put("played", rs.getInt("played"));
                    n.put("organised", rs.getInt("organised"));
                    n.put("full", rs.getInt("full_squads"));
                    n.put("sports", rs.getInt("sports"));
                    n.put("new", rs.getInt("with_new"));
                });
        List<Instant> playedAt = jdbc.query(
                "SELECT DISTINCT g.id, g.starts_at " + FINISHED,
                p,
                (rs, i) -> rs.getTimestamp("starts_at").toInstant());
        return new BadgeRules.Facts(
                n.getOrDefault("played", 0),
                n.getOrDefault("organised", 0),
                n.getOrDefault("full", 0),
                n.getOrDefault("sports", 0),
                n.getOrDefault("new", 0),
                playedAt);
    }
}
