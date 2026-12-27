package app.courtal.feed;

import app.courtal.api.model.FeedBadgeDto;
import app.courtal.api.model.FeedItemDto;
import app.courtal.api.model.FeedPageDto;
import app.courtal.api.model.FeedPersonDto;
import app.courtal.common.PageCursor;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.text.Initials;
import app.courtal.game.GameEvents;
import app.courtal.reference.ReferenceData;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The Home feed (decision D10): achievements of mine and of the people I played with, with cheers. An achievement is
 * written when a badge is earned, in the same transaction. Other players appear by first name only.
 */
@Service
public class Feed {

    /**
     * Who is in my feed: me, and people with an account who were accepted in a game with me that has started and was
     * not cancelled, as "Invite people you played with". Needs {@code :me} and {@code :now}.
     */
    static final String PEOPLE = """
            (fi.user_id = :me OR fi.user_id IN (
                SELECT other.user_id
                FROM memberships mine
                JOIN games g ON g.id = mine.game_id
                JOIN memberships other ON other.game_id = g.id
                    AND other.status = 'accepted' AND other.user_id IS NOT NULL
                WHERE mine.user_id = :me AND mine.status = 'accepted'
                  AND g.status <> 'cancelled' AND g.starts_at < :now))
            """;

    private final NamedParameterJdbcTemplate jdbc;
    private final ReferenceData reference;
    private final Clock clock;

    Feed(NamedParameterJdbcTemplate jdbc, ReferenceData reference, Clock clock) {
        this.jdbc = jdbc;
        this.reference = reference;
        this.clock = clock;
    }

    /** A badge was earned: it becomes an achievement, with the sport of the game that earned it. */
    @EventListener
    public void on(GameEvents.BadgeEarned e) {
        jdbc.update(
                """
                INSERT INTO feed_items (id, kind, user_id, badge_id, game_id, sport_id, created_at)
                VALUES (:id, 'achievement', :user, :badge, :game,
                        (SELECT sport_id FROM games WHERE id = :game), :at)
                ON CONFLICT (user_id, badge_id) DO NOTHING
                """,
                new MapSqlParameterSource()
                        .addValue("id", UUID.randomUUID())
                        .addValue("user", e.userId())
                        .addValue("badge", e.badgeId())
                        .addValue("game", e.gameId())
                        .addValue("at", Timestamp.from(e.earnedAt())));
    }

    @Transactional(readOnly = true)
    public FeedPageDto list(UUID me, String sportId, String cursor, int limit) {
        boolean allSports = sportId == null || sportId.isBlank() || sportId.equals("all");
        if (!allSports && !reference.sportExists(sportId)) {
            throw ProblemHandler.fieldProblem("sportId", "Choose a sport from the list.");
        }
        PageCursor after = PageCursor.decode(cursor);
        boolean ro = language(me) == Language.ro;
        MapSqlParameterSource p = params(me).addValue("sport", sportId).addValue("limit", limit + 1);
        StringBuilder sql = new StringBuilder(select(ro)).append(" WHERE ").append(PEOPLE);
        if (!allSports) {
            sql.append(" AND (fi.sport_id = :sport OR fi.sport_id IS NULL)");
        }
        if (after != null) {
            sql.append(" AND (fi.created_at, fi.id) < (:afterAt, :afterId)");
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        sql.append(" ORDER BY fi.created_at DESC, fi.id DESC LIMIT :limit");
        List<FeedItemDto> rows = jdbc.query(sql.toString(), p, (rs, i) -> item(rs, me, ro));
        boolean more = rows.size() > limit;
        List<FeedItemDto> page = more ? rows.subList(0, limit) : rows;
        String next = more
                ? new PageCursor(
                                page.getLast().getAt().toInstant(),
                                page.getLast().getId())
                        .encode()
                : null;
        return new FeedPageDto(page, next);
    }

    /** Cheers an item in my feed; cheering twice counts once. */
    @Transactional
    public FeedItemDto cheer(UUID me, UUID itemId) {
        visible(me, itemId);
        jdbc.update(
                "INSERT INTO feed_cheers (item_id, user_id, created_at) VALUES (:item, :me, :now)"
                        + " ON CONFLICT (item_id, user_id) DO NOTHING",
                params(me).addValue("item", itemId));
        return item(me, itemId);
    }

    /** Takes my cheer back; without one, nothing changes. */
    @Transactional
    public FeedItemDto uncheer(UUID me, UUID itemId) {
        visible(me, itemId);
        jdbc.update(
                "DELETE FROM feed_cheers WHERE item_id = :item AND user_id = :me", Map.of("item", itemId, "me", me));
        return item(me, itemId);
    }

    private void visible(UUID me, UUID itemId) {
        Boolean found = jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM feed_items fi WHERE fi.id = :item AND " + PEOPLE + ")",
                params(me).addValue("item", itemId),
                Boolean.class);
        if (!Boolean.TRUE.equals(found)) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND,
                    "feed-item-not-found",
                    "Feed item not found",
                    "This item is not in your feed.");
        }
    }

    private FeedItemDto item(UUID me, UUID itemId) {
        boolean ro = language(me) == Language.ro;
        return jdbc.queryForObject(
                select(ro) + " WHERE fi.id = :item", params(me).addValue("item", itemId), (rs, i) -> item(rs, me, ro));
    }

    private MapSqlParameterSource params(UUID me) {
        return new MapSqlParameterSource()
                .addValue("me", me)
                .addValue("now", Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MICROS)));
    }

    private static String select(boolean ro) {
        String lang = ro ? "ro" : "en";
        return "SELECT fi.id, fi.created_at, fi.sport_id, fi.user_id, u.first_name, fi.badge_id,"
                + " b.title_" + lang + " AS badge_title, b.icon_path,"
                + " f.title_" + lang + " AS format_title, coalesce(v.name, g.custom_venue_name) AS venue_name,"
                + " (SELECT count(*) FROM feed_cheers c WHERE c.item_id = fi.id) AS cheers,"
                + " EXISTS (SELECT 1 FROM feed_cheers c WHERE c.item_id = fi.id AND c.user_id = :me) AS cheered"
                + " FROM feed_items fi"
                + " JOIN users u ON u.id = fi.user_id"
                + " JOIN badges b ON b.id = fi.badge_id"
                + " LEFT JOIN games g ON g.id = fi.game_id"
                + " LEFT JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                + " LEFT JOIN venues v ON v.id = g.venue_id";
    }

    private static FeedItemDto item(ResultSet rs, UUID me, boolean ro) throws SQLException {
        UUID person = rs.getObject("user_id", UUID.class);
        boolean mine = person.equals(me);
        String firstName = rs.getString("first_name");
        String badge = rs.getString("badge_title");
        String title = mine
                ? (ro ? "Ai obținut " : "You earned ") + badge
                : firstName + (ro ? " a obținut " : " earned ") + badge;
        String format = rs.getString("format_title");
        String venue = rs.getString("venue_name");
        String subtitle = format == null ? null : venue == null ? format : format + (ro ? " la " : " at ") + venue;
        return new FeedItemDto(
                rs.getObject("id", UUID.class),
                FeedItemDto.KindEnum.ACHIEVEMENT,
                rs.getTimestamp("created_at").toInstant().atOffset(ZoneOffset.UTC),
                rs.getString("sport_id"),
                new FeedPersonDto(person, firstName, Initials.of(firstName), mine),
                new FeedBadgeDto(rs.getString("badge_id"), badge, rs.getString("icon_path")),
                title,
                subtitle,
                rs.getInt("cheers"),
                rs.getBoolean("cheered"));
    }

    /** The screen's language, or else the account's. */
    private Language language(UUID userId) {
        return RequestLanguage.or(() -> {
            List<String> found =
                    jdbc.queryForList("SELECT language FROM users WHERE id = :id", Map.of("id", userId), String.class);
            return found.isEmpty() ? Language.en : Language.valueOf(found.getFirst());
        });
    }
}
