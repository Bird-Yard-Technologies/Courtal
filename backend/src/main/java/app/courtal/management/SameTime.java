package app.courtal.management;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * What a player already has at a time: games they are in and courts they booked (COURTAL-421). Only told, never a
 * reason to refuse: somebody may book two courts for eight friends.
 */
@Service
public class SameTime {

    /** A game, or a court when {@code titleRo} and {@code titleEn} are null. */
    public record Plan(String titleRo, String titleEn, String venueName, Instant startsAt, Instant endsAt) {

        public boolean game() {
            return titleRo != null;
        }
    }

    private static final int MOST = 5;

    private final NamedParameterJdbcTemplate jdbc;
    private final LinkedPhones phones;

    SameTime(NamedParameterJdbcTemplate jdbc, LinkedPhones phones) {
        this.jdbc = jdbc;
        this.phones = phones;
    }

    /**
     * Soonest first. A game with its court is one thing. {@code exceptGame} and {@code exceptBooking} are the ones being
     * changed, or {@code null}.
     */
    @Transactional(readOnly = true)
    public List<Plan> of(UUID userId, Instant from, Instant to, UUID exceptGame, UUID exceptBooking) {
        return find(userId, phones.numberOf(userId).orElse(null), from, to, exceptGame, exceptBooking);
    }

    /** For a WhatsApp number, in E.164, and the account linked to it, if there is one. */
    @Transactional(readOnly = true)
    public List<Plan> ofPhone(String phone, Instant from, Instant to) {
        UUID userId = jdbc
                .queryForList(
                        "SELECT user_id FROM whatsapp_links WHERE '+' || phone = :phone",
                        new MapSqlParameterSource("phone", phone),
                        UUID.class)
                .stream()
                .findFirst()
                .orElse(null);
        return find(userId, phone, from, to, null, null);
    }

    private List<Plan> find(UUID me, String phone, Instant from, Instant to, UUID exceptGame, UUID exceptBooking) {
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("me", me)
                .addValue("phone", phone)
                .addValue("from", Timestamp.from(from))
                .addValue("to", Timestamp.from(to))
                .addValue("game", exceptGame)
                .addValue("booking", exceptBooking)
                .addValue("most", MOST);
        return jdbc.query(
                """
                WITH mine AS (
                    SELECT g.id, g.court_booking_id, f.title_ro, f.title_en,
                           coalesce(v.name, g.custom_venue_name) AS venue, g.starts_at,
                           g.starts_at + g.length_minutes * interval '1 minute' AS ends_at
                    FROM games g
                    JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id
                    LEFT JOIN venues v ON v.id = g.venue_id
                    WHERE g.status = 'scheduled' AND g.starts_at < :to
                      AND g.starts_at + g.length_minutes * interval '1 minute' > :from
                      AND (g.organiser_id = :me::uuid OR EXISTS (SELECT 1 FROM memberships m
                          WHERE m.game_id = g.id AND m.user_id = :me::uuid AND m.status IN ('accepted', 'signed_up')))
                )
                SELECT title_ro, title_en, venue, starts_at, ends_at FROM mine
                WHERE id IS DISTINCT FROM :game::uuid
                  AND (court_booking_id IS NULL OR court_booking_id IS DISTINCT FROM :booking::uuid)
                UNION ALL
                SELECT NULL, NULL, mv.name, b.starts_at, b.ends_at
                FROM court_bookings b JOIN managed_venues mv ON mv.id = b.venue_id
                WHERE b.kind = 'booking' AND b.status = 'confirmed' AND b.starts_at < :to AND b.ends_at > :from
                  AND (b.user_id = :me::uuid OR (b.user_id IS NULL AND b.customer_phone = :phone::text))
                  AND b.id IS DISTINCT FROM :booking::uuid
                  AND b.id NOT IN (SELECT court_booking_id FROM mine WHERE court_booking_id IS NOT NULL)
                ORDER BY 4, 5 LIMIT :most
                """,
                p,
                (rs, i) -> new Plan(
                        rs.getString("title_ro"),
                        rs.getString("title_en"),
                        rs.getString("venue"),
                        rs.getTimestamp("starts_at").toInstant(),
                        rs.getTimestamp("ends_at").toInstant()));
    }
}
