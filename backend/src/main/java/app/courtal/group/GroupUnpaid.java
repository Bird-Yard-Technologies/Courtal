package app.courtal.group;

import app.courtal.api.model.GroupUnpaidDto;
import app.courtal.api.model.UnpaidGameDto;
import app.courtal.api.model.UnpaidMemberDto;
import app.courtal.common.text.Initials;
import app.courtal.reference.ReferenceData;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Not paid yet" on the group sheet (F5, COURTAL-155): for each member, the group's games with a payment request they
 * have not paid. Organiser only. The organiser marks Paid with {@code setPlayerPaid}; no money moves (D9).
 */
@Service
class GroupUnpaid {

    static final int MAX_MEMBERS = 100;

    private final Groups groups;
    private final ReferenceData reference;
    private final NamedParameterJdbcTemplate jdbc;

    GroupUnpaid(Groups groups, ReferenceData reference, NamedParameterJdbcTemplate jdbc) {
        this.groups = groups;
        this.reference = reference;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public GroupUnpaidDto of(UUID me, UUID groupId) {
        Groups.Group group = groups.organised(me, groupId);
        boolean ro = "ro"
                .equals(
                        jdbc
                                .queryForList(
                                        "SELECT language FROM users WHERE id = :id", Map.of("id", me), String.class)
                                .stream()
                                .findFirst()
                                .orElse("en"));

        record Row(UUID memberId, UUID userId, String firstName, UnpaidGameDto game) {}
        // A request counts while its player is on the game's cost split list: with a spot, or a late leaver.
        List<Row> rows = jdbc.query(
                """
                SELECT gm.id AS member_id, gm.user_id, u.first_name, g.id AS game_id, g.sport_id, g.format_id,
                       coalesce(g.starts_at, r.requested_at) AS starts_at, r.membership_id, r.amount_ron,
                       r.requested_at
                FROM group_members gm
                JOIN users u ON u.id = gm.user_id
                JOIN payment_requests r ON r.user_id = gm.user_id
                JOIN games g ON g.id = r.game_id
                JOIN memberships m ON m.id = r.membership_id
                WHERE gm.group_id = :group AND gm.status = 'member' AND g.group_id = :group AND NOT m.paid
                  AND m.role = 'player'
                  AND (m.status = 'accepted' OR (m.status = 'left'
                       AND EXISTS (SELECT 1 FROM attendance_records a WHERE a.membership_id = m.id)))
                ORDER BY coalesce(g.starts_at, r.requested_at), g.id
                """,
                Map.of("group", group.id()),
                (rs, i) -> new Row(
                        rs.getObject("member_id", UUID.class),
                        rs.getObject("user_id", UUID.class),
                        rs.getString("first_name"),
                        new UnpaidGameDto(
                                rs.getObject("game_id", UUID.class),
                                rs.getObject("membership_id", UUID.class),
                                reference.formatTitle(rs.getString("sport_id"), rs.getString("format_id"), ro),
                                rs.getTimestamp("starts_at").toInstant().atOffset(ZoneOffset.UTC),
                                rs.getInt("amount_ron"),
                                rs.getTimestamp("requested_at").toInstant().atOffset(ZoneOffset.UTC))));

        Map<UUID, UnpaidMemberDto> byMember = new LinkedHashMap<>();
        int total = 0;
        for (Row row : rows) {
            UnpaidMemberDto member = byMember.computeIfAbsent(
                    row.memberId(),
                    id -> new UnpaidMemberDto(
                            id,
                            row.userId(),
                            row.firstName(),
                            Initials.of(row.firstName()),
                            0,
                            new ArrayList<>()));
            member.getGames().add(row.game());
            member.setTotalRon(member.getTotalRon() + row.game().getAmountRon());
            total += row.game().getAmountRon();
        }
        List<UnpaidMemberDto> members = byMember.values().stream()
                .sorted(Comparator.comparing(UnpaidMemberDto::getTotalRon)
                        .reversed()
                        .thenComparing(m -> m.getFirstName().toLowerCase(Locale.ROOT))
                        .thenComparing(UnpaidMemberDto::getMemberId))
                .limit(MAX_MEMBERS)
                .toList();
        return new GroupUnpaidDto(total, members);
    }
}
