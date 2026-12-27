package app.courtal.management;

import app.courtal.management.CalendarStore.Court;
import java.nio.charset.StandardCharsets;
import java.sql.Array;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.OptionalInt;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * What a booking costs (COURTAL-269): a venue's prices by hour, day and season, with an extra such as floodlights. A
 * booking across two prices adds up the parts. The price is worked out once, when the booking is made or moved, and
 * kept with it.
 */
@Component
public class CourtPrices {

    /**
     * One price or extra: on these weekdays (1 Monday to 7 Sunday), between these minutes of the day in Romania, from
     * the first to the last day, both included. No courts means every court; a null day means no limit.
     */
    public record Rule(
            boolean extra,
            List<UUID> courtIds,
            List<Integer> weekdays,
            int fromMinute,
            int toMinute,
            LocalDate firstDay,
            LocalDate lastDay,
            int perHourRon,
            Integer memberPerHourRon) {

        boolean covers(UUID courtId, LocalDate day, int minute) {
            return (courtIds.isEmpty() || courtIds.contains(courtId))
                    && weekdays.contains(day.getDayOfWeek().getValue())
                    && fromMinute <= minute
                    && minute < toMinute
                    && (firstDay == null || !day.isBefore(firstDay))
                    && (lastDay == null || !day.isAfter(lastDay));
        }
    }

    /** Rules, opening hours and bookings by players are all on the half hour; an admin's booking may not be. */
    private static final int STEP = 5;

    private static final int HALF_HOUR = 30;

    private final JdbcTemplate jdbc;

    CourtPrices(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** What a booking of this court costs, in whole RON, rounded up. */
    public int price(Court court, Instant startsAt, int lengthMinutes, boolean member) {
        return price(rules(court.venueId()), court, startsAt, lengthMinutes, member);
    }

    static int price(List<Rule> rules, Court court, Instant startsAt, int lengthMinutes, boolean member) {
        // In sixtieths of a leu, so that parts of an hour add up exactly.
        long total = 0;
        for (int done = 0; done < lengthMinutes; done += STEP) {
            LocalDateTime at = LocalDateTime.ofInstant(startsAt.plusSeconds(done * 60L), Availability.ZONE);
            int perHour = perHour(rules, court, at.toLocalDate(), at.getHour() * 60 + at.getMinute(), member);
            total += (long) perHour * Math.min(STEP, lengthMinutes - done);
        }
        return (int) ((total + 59) / 60);
    }

    /** What an hour costs at that minute of the day, extras included. */
    private static int perHour(List<Rule> rules, Court court, LocalDate day, int minute, boolean member) {
        int perHour = court.pricePerHourRon();
        for (Rule r : rules) {
            if (!r.extra() && r.covers(court.id(), day, minute)) {
                perHour = member && r.memberPerHourRon() != null ? r.memberPerHourRon() : r.perHourRon();
                break;
            }
        }
        for (Rule r : rules) {
            if (r.extra() && r.covers(court.id(), day, minute)) {
                perHour += r.perHourRon();
                break;
            }
        }
        return perHour;
    }

    /** What an hour costs between two minutes of a day, extras included. */
    public record DayPrice(int fromMinute, int toMinute, int perHourRon, int memberPerHourRon) {}

    /** What an hour of a court costs through a day, for the hours it is open. */
    public List<DayPrice> onDay(Court court, LocalDate day, List<Availability.Interval> open) {
        List<Rule> rules = rules(court.venueId());
        List<DayPrice> out = new ArrayList<>();
        for (Availability.Interval hours : open) {
            for (int minute = hours.opens(); minute < hours.closes(); minute += STEP) {
                int full = perHour(rules, court, day, minute, false);
                int member = perHour(rules, court, day, minute, true);
                DayPrice last = out.isEmpty() ? null : out.getLast();
                int to = Math.min(minute + STEP, hours.closes());
                if (last != null
                        && last.toMinute() == minute
                        && last.perHourRon() == full
                        && last.memberPerHourRon() == member) {
                    out.set(out.size() - 1, new DayPrice(last.fromMinute(), to, full, member));
                } else {
                    out.add(new DayPrice(minute, to, full, member));
                }
            }
        }
        return out;
    }

    /** The least an hour costs without a membership in the days from {@code first}, while the courts are open. */
    public OptionalInt lowest(
            UUID venueId,
            Map<Court, Map<Integer, List<Availability.Interval>>> hoursByCourt,
            LocalDate first,
            int days) {
        List<Rule> rules = rules(venueId);
        return hoursByCourt.entrySet().stream()
                .flatMapToInt(court -> first.datesUntil(first.plusDays(days))
                        .flatMapToInt(day ->
                                court.getValue().getOrDefault(day.getDayOfWeek().getValue(), List.of()).stream()
                                        .flatMapToInt(open -> IntStream.iterate(
                                                        open.opens(), m -> m < open.closes(), m -> m + HALF_HOUR)
                                                .map(m -> perHour(rules, court.getKey(), day, m, false)))))
                .min();
    }

    /** The venue's prices and extras, in its order. */
    public List<Rule> rules(UUID venueId) {
        return jdbc.query(
                "SELECT * FROM court_price_rules WHERE venue_id = ? ORDER BY position", CourtPrices::rule, venueId);
    }

    /** The same for the same prices in the same order, and another when anything about them changed (COURTAL-357). */
    static String version(List<Rule> rules) {
        return UUID.nameUUIDFromBytes(rules.toString().getBytes(StandardCharsets.UTF_8))
                .toString();
    }

    /** Replaces the prices, whatever they are now. */
    @Transactional
    public void replace(UUID venueId, List<Rule> rules) {
        replace(venueId, rules, null);
    }

    /**
     * Replaces the prices, if they are still the ones with {@code version}; {@code null} replaces whatever is there.
     *
     * @return false when someone else changed them in the meantime, and nothing was saved
     */
    @Transactional
    public boolean replace(UUID venueId, List<Rule> rules, String version) {
        // One at a time for each venue, so the second to save sees what the first did.
        jdbc.queryForList("SELECT id FROM managed_venues WHERE id = ? FOR UPDATE", UUID.class, venueId);
        if (version != null && !version.equals(version(rules(venueId)))) {
            return false;
        }
        jdbc.update("DELETE FROM court_price_rules WHERE venue_id = ?", venueId);
        for (int i = 0; i < rules.size(); i++) {
            Rule r = rules.get(i);
            int position = i + 1;
            jdbc.update("""
                    INSERT INTO court_price_rules (venue_id, kind, position, court_ids, weekdays, from_minute, to_minute,
                                                   first_day, last_day, per_hour_ron, member_per_hour_ron)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, ps -> {
                ps.setObject(1, venueId);
                ps.setString(2, r.extra() ? "extra" : "price");
                ps.setInt(3, position);
                ps.setArray(
                        4, ps.getConnection().createArrayOf("uuid", r.courtIds().toArray()));
                ps.setArray(
                        5,
                        ps.getConnection().createArrayOf("integer", r.weekdays().toArray()));
                ps.setInt(6, r.fromMinute());
                ps.setInt(7, r.toMinute());
                ps.setObject(8, r.firstDay());
                ps.setObject(9, r.lastDay());
                ps.setInt(10, r.perHourRon());
                ps.setObject(11, r.memberPerHourRon());
            });
        }
        return true;
    }

    private static Rule rule(ResultSet rs, int row) throws SQLException {
        Date first = rs.getDate("first_day");
        Date last = rs.getDate("last_day");
        Array courts = rs.getArray("court_ids");
        Array weekdays = rs.getArray("weekdays");
        return new Rule(
                "extra".equals(rs.getString("kind")),
                Arrays.asList((UUID[]) courts.getArray()),
                Arrays.asList((Integer[]) weekdays.getArray()),
                rs.getInt("from_minute"),
                rs.getInt("to_minute"),
                first == null ? null : first.toLocalDate(),
                last == null ? null : last.toLocalDate(),
                rs.getInt("per_hour_ron"),
                (Integer) rs.getObject("member_per_hour_ron"));
    }
}
