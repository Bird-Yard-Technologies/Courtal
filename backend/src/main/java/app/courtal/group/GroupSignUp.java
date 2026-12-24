package app.courtal.group;

import java.time.Instant;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/** What sign-up for a group's games needs to know about the group (COURTAL-156): its members, rule and times. */
@Component
public class GroupSignUp {

    private final NamedParameterJdbcTemplate jdbc;

    GroupSignUp(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** The sign-up times of a game of this group, or empty when the group no longer exists. */
    public Optional<SignUpTimes> times(UUID groupId, Instant startsAt, Instant createdAt) {
        if (groupId == null || startsAt == null) {
            return Optional.empty();
        }
        return settings(groupId).map(s -> SignUpTimes.of(s, startsAt, createdAt));
    }

    /** The group's rule for who plays ({@code SignUpRule}), or {@code first_come} when the group is gone. */
    public String rule(UUID groupId) {
        return rules(groupId).rule();
    }

    /** What the rule for who plays needs from the group's settings (COURTAL-157). */
    public record Rules(String rule, boolean lastAfterLateCancel, Integer subgroupCount) {}

    /** How a free spot is offered (COURTAL-158): minutes between waves, and who the last wave reaches. */
    public record Waves(int waveMinutes, String lastWave, UUID lastWaveGroupId) {}

    public Waves waves(UUID groupId) {
        return settings(groupId)
                .map(s -> new Waves(s.waveMinutes(), s.lastWave(), s.lastWaveGroupId()))
                .orElse(new Waves(60, "nobody", null));
    }

    /** The group's minimum to play (COURTAL-190), or {@code null} when it has none or is gone. */
    public Integer minPlayers(UUID groupId) {
        return settings(groupId).map(SignUpRules.Settings::minPlayers).orElse(null);
    }

    public Rules rules(UUID groupId) {
        return settings(groupId)
                .map(s -> new Rules(s.rule(), s.lastAfterLateCancel(), s.subgroupCount()))
                .orElse(new Rules("first_come", false, null));
    }

    /** Whether this person is a member of the group now; the organiser is one too. */
    public boolean isMember(UUID groupId, UUID userId) {
        if (groupId == null || userId == null) {
            return false;
        }
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM group_members WHERE group_id = :group AND user_id = :user AND status = 'member'",
                Map.of("group", groupId, "user", userId),
                Integer.class);
        return n != null && n > 0;
    }

    /** The members who sign up for the group's games: everyone in it but the organiser, oldest member first. */
    public List<UUID> members(UUID groupId) {
        return jdbc.queryForList(
                "SELECT user_id FROM group_members WHERE group_id = :group AND status = 'member' AND role = 'member'"
                        + " ORDER BY joined_at, id",
                Map.of("group", groupId),
                UUID.class);
    }

    /** The group membership id of each member, by user. */
    public Map<UUID, UUID> memberIds(UUID groupId) {
        Map<UUID, UUID> found = new HashMap<>();
        jdbc.query(
                "SELECT user_id, id FROM group_members WHERE group_id = :group AND status = 'member'",
                Map.of("group", groupId),
                rs -> {
                    found.put(rs.getObject("user_id", UUID.class), rs.getObject("id", UUID.class));
                });
        return found;
    }

    /** Each member's priority subgroup ({@code a} to {@code d}), for the members who have one. */
    public Map<UUID, String> subgroups(UUID groupId) {
        Map<UUID, String> found = new HashMap<>();
        jdbc.query(
                "SELECT user_id, subgroup FROM group_members WHERE group_id = :group AND subgroup IS NOT NULL",
                Map.of("group", groupId),
                rs -> {
                    found.put(rs.getObject("user_id", UUID.class), rs.getString("subgroup"));
                });
        return found;
    }

    private Optional<SignUpRules.Settings> settings(UUID groupId) {
        List<SignUpRules.Settings> found = jdbc.query("""
                SELECT sign_up_rule, last_after_late_cancel, subgroup_count, opens_days_before, opens_time,
                       closes_days_before, closes_time, late_days_before, late_time, wave_minutes, last_wave,
                       last_wave_group_id, min_players
                FROM groups WHERE id = :id
                """, Map.of("id", groupId), (rs, i) -> {
            int count = rs.getInt("subgroup_count");
            Integer subgroups = rs.wasNull() ? null : count;
            return new SignUpRules.Settings(
                    rs.getString("sign_up_rule"),
                    rs.getBoolean("last_after_late_cancel"),
                    subgroups,
                    time(
                            rs.getInt("opens_days_before"),
                            rs.getTime("opens_time").toLocalTime()),
                    time(
                            rs.getInt("closes_days_before"),
                            rs.getTime("closes_time").toLocalTime()),
                    time(rs.getInt("late_days_before"), rs.getTime("late_time").toLocalTime()),
                    rs.getInt("wave_minutes"),
                    rs.getString("last_wave"),
                    rs.getObject("last_wave_group_id", UUID.class),
                    rs.getObject("min_players", Integer.class));
        });
        return found.stream().findFirst();
    }

    private static SignUpRules.Time time(int daysBefore, LocalTime time) {
        return new SignUpRules.Time(daysBefore, time);
    }
}
