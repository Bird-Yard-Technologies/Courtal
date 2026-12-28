package app.courtal.group;

import app.courtal.api.model.GroupDto;
import app.courtal.api.model.GroupInputDto;
import app.courtal.api.model.GroupJoinRequestDto;
import app.courtal.api.model.GroupJoinResultDto;
import app.courtal.api.model.GroupMemberDto;
import app.courtal.api.model.GroupMembersDto;
import app.courtal.api.model.GroupNextGameDto;
import app.courtal.api.model.GroupSummaryDto;
import app.courtal.api.model.GroupUpdateDto;
import app.courtal.api.model.LinkJoinDto;
import app.courtal.api.model.MyGroupInviteStatusDto;
import app.courtal.api.model.MyGroupRoleDto;
import app.courtal.api.model.PublicGroupInviteDto;
import app.courtal.api.model.SetSubgroupsRequestDto;
import app.courtal.api.model.SubgroupAssignmentDto;
import app.courtal.api.model.SubgroupDto;
import app.courtal.api.model.VenueDto;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.text.ContactDetails;
import app.courtal.common.text.Initials;
import app.courtal.game.InviteCodes;
import app.courtal.game.PlayedWith;
import app.courtal.game.PlayerStats;
import app.courtal.reference.ReferenceData;
import app.courtal.safety.Blocks;
import app.courtal.user.AccountDeleting;
import java.math.BigDecimal;
import java.net.URI;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Time;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Permanent groups (decision D12, F1): the people an organiser plays with every week, the group's link and its sign-up
 * settings.
 *
 * <p>A group is private. Its members, and someone with an invitation not answered yet, see it; to anyone else it does
 * not exist (404). Members see each other by first name, initial and level only. People join through the group's link
 * (straight away or after the organiser accepts, D2, with an account) or accept an invitation from the organiser, who
 * can only invite people they played with. Blocks (D29, Q2) keep the two people apart: the link does not exist for
 * them, and an invitation is refused like one to a stranger.
 */
@Service
public class Groups {

    static final int MAX_NAME = 60;
    static final int MAX_GROUPS = 100;

    /** Where someone stands in a group. A declined request and a removed member are kept, so they cannot ask again. */
    enum Status {
        member,
        requested,
        invited,
        declined,
        removed
    }

    record Group(
            UUID id,
            UUID organiserId,
            String name,
            String sportId,
            String cityId,
            String code,
            String linkJoin,
            SignUpRules.Settings signUp,
            Instant createdAt) {}

    record Member(UUID id, UUID userId, Status status, String subgroup, Instant createdAt, Instant joinedAt) {}

    private final NamedParameterJdbcTemplate jdbc;
    private final ReferenceData reference;
    private final PlayerStats stats;
    private final PlayedWith playedWith;
    private final Blocks blocks;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final String webUrl;

    Groups(
            NamedParameterJdbcTemplate jdbc,
            ReferenceData reference,
            PlayerStats stats,
            PlayedWith playedWith,
            Blocks blocks,
            ApplicationEventPublisher events,
            Clock clock,
            @Value("${courtal.web-url}") String webUrl) {
        this.jdbc = jdbc;
        this.reference = reference;
        this.stats = stats;
        this.playedWith = playedWith;
        this.blocks = blocks;
        this.events = events;
        this.clock = clock;
        this.webUrl = webUrl.replaceAll("/+$", "");
    }

    // ---------------------------------------------------------------- the group

    @Transactional
    public GroupDto create(UUID me, GroupInputDto in) {
        String name = name(in.getName());
        if (!reference.sportExists(in.getSportId())) {
            throw ProblemHandler.fieldProblem("sportId", "Choose a sport from the list.");
        }
        if (!reference.cityExists(in.getCityId())) {
            throw ProblemHandler.fieldProblem("cityId", "Choose a city from the list.");
        }
        String linkJoin =
                in.getLinkJoin() == null ? "approval" : in.getLinkJoin().getValue();
        SignUpRules.Settings signUp = in.getSignUp() == null ? SignUpRules.defaults() : SignUpRules.of(in.getSignUp());
        checkLastWaveGroup(me, in.getSportId(), signUp, null);

        UUID id = UUID.randomUUID();
        String code = InviteCodes.next();
        while (Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM groups WHERE invite_code = :code)",
                Map.of("code", code),
                Boolean.class))) {
            code = InviteCodes.next();
        }
        Timestamp now = now();
        jdbc.update(
                """
                INSERT INTO groups (id, organiser_id, name, sport_id, city_id, invite_code, link_join, sign_up_rule,
                                    last_after_late_cancel, subgroup_count, opens_days_before, opens_time,
                                    closes_days_before, closes_time, late_days_before, late_time, wave_minutes,
                                    last_wave, last_wave_group_id, min_players, created_at, updated_at)
                VALUES (:id, :organiser, :name, :sport, :city, :code, :linkJoin, :rule, :lastAfterLateCancel,
                        :subgroupCount, :opensDays, :opensTime, :closesDays, :closesTime, :lateDays, :lateTime,
                        :waveMinutes, :lastWave, :lastWaveGroup, :minPlayers, :now, :now)
                """,
                signUpParams(signUp)
                        .addValue("id", id)
                        .addValue("organiser", me)
                        .addValue("name", name)
                        .addValue("sport", in.getSportId())
                        .addValue("city", in.getCityId())
                        .addValue("code", code)
                        .addValue("linkJoin", linkJoin)
                        .addValue("now", now));
        jdbc.update(
                """
                INSERT INTO group_members (id, group_id, user_id, role, status, created_at, joined_at, updated_at)
                VALUES (:id, :group, :user, 'organiser', 'member', :now, :now, :now)
                """,
                new MapSqlParameterSource()
                        .addValue("id", UUID.randomUUID())
                        .addValue("group", id)
                        .addValue("user", me)
                        .addValue("now", now));
        return dto(find(id), me);
    }

    @Transactional(readOnly = true)
    public GroupDto get(UUID me, UUID groupId) {
        return dto(visible(me, groupId), me);
    }

    /** Organiser only. Only the fields sent change; {@code signUp} is replaced as a whole. */
    @Transactional
    public GroupDto update(UUID me, UUID groupId, GroupUpdateDto in) {
        Group g = organised(me, groupId);
        String name = in.getName() == null ? g.name() : name(in.getName());
        String city = in.getCityId() == null ? g.cityId() : in.getCityId();
        if (!reference.cityExists(city)) {
            throw ProblemHandler.fieldProblem("cityId", "Choose a city from the list.");
        }
        String linkJoin =
                in.getLinkJoin() == null ? g.linkJoin() : in.getLinkJoin().getValue();
        SignUpRules.Settings signUp = g.signUp();
        if (in.getSignUp() != null) {
            signUp = SignUpRules.of(in.getSignUp());
            checkLastWaveGroup(me, g.sportId(), signUp, g.id());
            List<LocalTime> repeating = jdbc
                    .queryForList(
                            "SELECT start_time FROM game_series WHERE group_id = :id AND status <> 'ended'",
                            Map.of("id", g.id()),
                            Time.class)
                    .stream()
                    .map(Time::toLocalTime)
                    .toList();
            for (LocalTime start : repeating) {
                if (!SignUpRules.lateBeforeStart(signUp.lateAfter(), start)) {
                    throw ProblemHandler.fieldProblem(
                            "signUp.lateAfter", "Late cancelling must start before the group's games do.");
                }
            }
        }
        jdbc.update(
                """
                UPDATE groups SET name = :name, city_id = :city, link_join = :linkJoin, sign_up_rule = :rule,
                                  last_after_late_cancel = :lastAfterLateCancel, subgroup_count = :subgroupCount,
                                  opens_days_before = :opensDays, opens_time = :opensTime,
                                  closes_days_before = :closesDays, closes_time = :closesTime,
                                  late_days_before = :lateDays, late_time = :lateTime, wave_minutes = :waveMinutes,
                                  last_wave = :lastWave, last_wave_group_id = :lastWaveGroup,
                                  min_players = :minPlayers, updated_at = :now
                WHERE id = :id
                """,
                signUpParams(signUp)
                        .addValue("name", name)
                        .addValue("city", city)
                        .addValue("linkJoin", linkJoin)
                        .addValue("now", now())
                        .addValue("id", g.id()));
        if (signUp.rotation()) {
            // Fewer subgroups take members out of the ones that no longer exist.
            jdbc.update(
                    "UPDATE group_members SET subgroup = NULL, updated_at = :now"
                            + " WHERE group_id = :id AND subgroup IS NOT NULL AND subgroup NOT IN (:kept)",
                    new MapSqlParameterSource()
                            .addValue("now", now())
                            .addValue("id", g.id())
                            .addValue("kept", subgroups(signUp.subgroupCount())));
        }
        if (in.getSignUp() != null) {
            events.publishEvent(new GroupEvents.SignUpSettingsChanged(g.id()));
        }
        return dto(find(g.id()), me);
    }

    /**
     * Organiser only. The group's series end and create no more games; games already created stay, as ordinary games
     * of their organiser. Another group that sent its last wave here sends it to nobody. The members are told
     * (COURTAL-417).
     */
    @Transactional
    public void delete(UUID me, UUID groupId) {
        Group g = organised(me, groupId);
        Timestamp now = now();
        events.publishEvent(new GroupEvents.Deleting(g.id(), g.name()));
        List<UUID> members = jdbc.queryForList(
                "SELECT user_id FROM group_members WHERE group_id = :id AND status = 'member' AND user_id <> :me",
                Map.of("id", g.id(), "me", me),
                UUID.class);
        jdbc.update(
                "UPDATE game_series SET status = 'ended', updated_at = :now WHERE group_id = :id AND status <> 'ended'",
                Map.of("id", g.id(), "now", now));
        jdbc.update(
                "UPDATE groups SET last_wave = 'nobody', last_wave_group_id = NULL, updated_at = :now"
                        + " WHERE last_wave_group_id = :id",
                Map.of("id", g.id(), "now", now));
        jdbc.update("DELETE FROM groups WHERE id = :id", Map.of("id", g.id()));
        events.publishEvent(new GroupEvents.Deleted(g.id(), g.name(), members));
    }

    /**
     * An organiser who deletes their account: their groups go as when they delete them by hand (COURTAL-417). After
     * their games, which are cancelled first, so nobody reads twice about the same game.
     */
    @EventListener
    @Order(Ordered.LOWEST_PRECEDENCE)
    public void on(AccountDeleting e) {
        jdbc.queryForList("SELECT id FROM groups WHERE organiser_id = :me", Map.of("me", e.userId()), UUID.class)
                .forEach(group -> delete(e.userId(), group));
    }

    /** "Your groups": the ones I organise first, then by name. Requests and invitations are left out. */
    @Transactional(readOnly = true)
    public List<GroupSummaryDto> mine(UUID me) {
        return jdbc.query("""
                SELECT g.id, g.name, g.sport_id, g.city_id, g.organiser_id = :me AS organiser,
                       (SELECT count(*) FROM group_members c WHERE c.group_id = g.id AND c.status = 'member')
                           AS members,
                       (SELECT count(*) FROM group_members r WHERE r.group_id = g.id AND r.status = 'requested')
                           AS requests
                FROM group_members m
                JOIN groups g ON g.id = m.group_id
                WHERE m.user_id = :me AND m.status = 'member'
                ORDER BY g.organiser_id = :me DESC, lower(g.name), g.created_at, g.id
                LIMIT :limit
                """, Map.of("me", me, "limit", MAX_GROUPS), (rs, i) -> {
            boolean organiser = rs.getBoolean("organiser");
            return new GroupSummaryDto(
                    rs.getObject("id", UUID.class),
                    rs.getString("name"),
                    rs.getString("sport_id"),
                    rs.getString("city_id"),
                    rs.getInt("members"),
                    organiser ? MyGroupRoleDto.ORGANISER : MyGroupRoleDto.MEMBER,
                    organiser ? rs.getInt("requests") : 0);
        });
    }

    // ---------------------------------------------------------------- members

    /** Members only: first name, initial and level, plus the subgroup with the rotation rule. */
    @Transactional(readOnly = true)
    public GroupMembersDto members(UUID me, UUID groupId) {
        Group g = find(groupId);
        Member mine = g == null ? null : membership(g.id(), me);
        if (mine == null || mine.status() != Status.member) {
            throw groupNotFound();
        }
        return members(g, me);
    }

    /** Organiser only. The person keeps their spots in games already decided, and cannot ask to join again. */
    @Transactional
    public void remove(UUID me, UUID groupId, UUID memberId) {
        Group g = organised(me, groupId);
        Member m = memberById(g.id(), memberId);
        if (m == null || m.status() != Status.member) {
            throw memberNotFound();
        }
        if (m.userId().equals(g.organiserId())) {
            throw conflict("organiser-cannot-leave", "Organiser cannot leave", "Delete the group instead.");
        }
        setStatus(m.id(), Status.removed);
    }

    @Transactional
    public GroupMembersDto accept(UUID me, UUID groupId, UUID memberId) {
        Group g = organised(me, groupId);
        Member m = waitingRequest(g, memberId);
        setStatus(m.id(), Status.member);
        events.publishEvent(new GroupEvents.RequestAccepted(g.id(), m.userId(), me));
        return members(g, me);
    }

    /** The person is not notified; the group's link page shows them a plain message. */
    @Transactional
    public GroupMembersDto decline(UUID me, UUID groupId, UUID memberId) {
        Group g = organised(me, groupId);
        Member m = waitingRequest(g, memberId);
        setStatus(m.id(), Status.declined);
        return members(g, me);
    }

    /** Replaces every member's subgroup: members left out have none. Rotation rule only. */
    @Transactional
    public GroupMembersDto setSubgroups(UUID me, UUID groupId, SetSubgroupsRequestDto in) {
        Group g = organised(me, groupId);
        if (!g.signUp().rotation()) {
            throw ProblemHandler.fieldProblem("members", "Subgroups are only for taking turns.");
        }
        List<String> allowed = subgroups(g.signUp().subgroupCount());
        Set<UUID> seen = new HashSet<>();
        List<SubgroupAssignmentDto> assignments = in.getMembers() == null ? List.of() : in.getMembers();
        for (int i = 0; i < assignments.size(); i++) {
            SubgroupAssignmentDto a = assignments.get(i);
            String at = "members[" + i + "]";
            Member m = a.getMemberId() == null ? null : memberById(g.id(), a.getMemberId());
            if (m == null || m.status() != Status.member) {
                throw ProblemHandler.fieldProblem(at + ".memberId", "This person is not in the group.");
            }
            if (!seen.add(m.id())) {
                throw ProblemHandler.fieldProblem(at + ".memberId", "Put each member in one subgroup.");
            }
            if (a.getSubgroup() == null || !allowed.contains(a.getSubgroup().getValue())) {
                throw ProblemHandler.fieldProblem(at + ".subgroup", "Choose one of the group's subgroups.");
            }
        }
        Timestamp now = now();
        jdbc.update(
                "UPDATE group_members SET subgroup = NULL, updated_at = :now WHERE group_id = :id",
                Map.of("id", g.id(), "now", now));
        for (SubgroupAssignmentDto a : assignments) {
            jdbc.update(
                    "UPDATE group_members SET subgroup = :subgroup, updated_at = :now WHERE id = :id",
                    Map.of("subgroup", a.getSubgroup().getValue(), "now", now, "id", a.getMemberId()));
        }
        return members(g, me);
    }

    /** A member leaves, or a request is taken back. Either can ask to join again through the link. */
    @Transactional
    public void leave(UUID me, UUID groupId) {
        Group g = find(groupId);
        if (g == null) {
            throw groupNotFound();
        }
        if (me.equals(g.organiserId())) {
            throw conflict("organiser-cannot-leave", "Organiser cannot leave", "Delete the group instead.");
        }
        Member m = membership(g.id(), me);
        if (m == null || m.status() == Status.declined || m.status() == Status.removed) {
            throw groupNotFound();
        }
        if (m.status() == Status.invited) {
            throw conflict("nothing-to-cancel", "Not in this group", "You are not in this group and have not asked.");
        }
        jdbc.update("DELETE FROM group_members WHERE id = :id", Map.of("id", m.id()));
    }

    /** Blocking an organiser takes back your request to join their group, as it does for their games (COURTAL-384). */
    @EventListener
    @Transactional
    public void on(Blocks.PlayerBlocked e) {
        jdbc.update(
                "DELETE FROM group_members m USING groups g WHERE g.id = m.group_id AND g.organiser_id = :blocked"
                        + " AND m.user_id = :blocker AND m.status = 'requested'",
                Map.of("blocker", e.blocker(), "blocked", e.blocked()));
    }

    // ---------------------------------------------------------------- invitations

    /**
     * "Add from people you played with". Someone the organiser did not play with, and someone blocked either way, get
     * the same validation error, so the organiser cannot tell them apart.
     */
    @Transactional
    public void invite(UUID me, UUID groupId, UUID userId) {
        Group g = organised(me, groupId);
        if (userId == null
                || userId.equals(me)
                || !playedWith.together(me, userId)
                || blocks.has(me, userId)
                || blocks.has(userId, me)) {
            throw ProblemHandler.fieldProblem("userId", "Choose someone you played with.");
        }
        Member existing = membership(g.id(), userId);
        if (existing != null) {
            throw existing.status() == Status.declined || existing.status() == Status.removed
                    ? requestDeclined()
                    : alreadyMember("This person is already in the group, has asked to join or is invited.");
        }
        insertMember(g.id(), userId, Status.invited);
        events.publishEvent(new GroupEvents.Invited(g.id(), userId, me));
    }

    /** The invited person becomes a member, whatever the group's link join choice. */
    @Transactional
    public GroupDto acceptInvitation(UUID me, UUID groupId) {
        Member m = invitation(groupId, me);
        setStatus(m.id(), Status.member);
        return dto(find(groupId), me);
    }

    /** The invitation is gone, and the group no longer exists for me. The organiser is not told. */
    @Transactional
    public void declineInvitation(UUID me, UUID groupId) {
        Member m = invitation(groupId, me);
        jdbc.update("DELETE FROM group_members WHERE id = :id", Map.of("id", m.id()));
    }

    // ---------------------------------------------------------------- the group's link

    /** What anyone with the link may see: never the members, not even how many. */
    @Transactional(readOnly = true)
    public PublicGroupInviteDto invitePage(String code, UUID viewer) {
        Group g = byCode(code, false);
        if (blockedOut(g, viewer)) {
            throw inviteNotFound();
        }
        MyGroupInviteStatusDto mine = null;
        if (viewer != null && viewer.equals(g.organiserId())) {
            mine = MyGroupInviteStatusDto.ORGANISER;
        } else if (viewer != null) {
            Member m = membership(g.id(), viewer);
            if (m != null) {
                mine = switch (m.status()) {
                    case member -> MyGroupInviteStatusDto.MEMBER;
                    case requested -> MyGroupInviteStatusDto.REQUESTED;
                    case invited -> MyGroupInviteStatusDto.INVITED;
                    case declined, removed -> MyGroupInviteStatusDto.DECLINED;
                };
            }
        }
        return new PublicGroupInviteDto(
                g.code(),
                g.id(),
                g.name(),
                g.sportId(),
                g.cityId(),
                firstName(g.organiserId()),
                LinkJoinDto.fromValue(g.linkJoin()),
                mine);
    }

    /**
     * Joining from the link, with an account (D2): a request with {@code approval}, a member at once with
     * {@code instant} or with an invitation waiting.
     */
    @Transactional
    public GroupJoinResultDto join(String code, UUID me) {
        Group g = byCode(code, true);
        if (blockedOut(g, me)) {
            throw inviteNotFound();
        }
        if (me.equals(g.organiserId())) {
            throw alreadyMember("You are already in this group.");
        }
        Member existing = membership(g.id(), me);
        Status status;
        if (existing == null) {
            status = "instant".equals(g.linkJoin()) ? Status.member : Status.requested;
            insertMember(g.id(), me, status);
            if (status == Status.requested) {
                events.publishEvent(new GroupEvents.JoinRequested(g.id(), g.organiserId(), me));
            }
        } else {
            switch (existing.status()) {
                case member, requested -> throw alreadyMember("You are already in this group, or have asked to join.");
                case declined, removed -> throw requestDeclined();
                case invited -> setStatus(existing.id(), Status.member);
            }
            status = Status.member;
        }
        return new GroupJoinResultDto(g.id(), GroupJoinResultDto.StatusEnum.fromValue(status.name()));
    }

    // ---------------------------------------------------------------- views

    private GroupDto dto(Group g, UUID viewer) {
        boolean organiser = viewer.equals(g.organiserId());
        Member mine = organiser ? null : membership(g.id(), viewer);
        MyGroupRoleDto role = organiser
                ? MyGroupRoleDto.ORGANISER
                : mine != null && mine.status() == Status.invited ? MyGroupRoleDto.INVITED : MyGroupRoleDto.MEMBER;
        return new GroupDto(
                g.id(),
                g.name(),
                g.sportId(),
                g.cityId(),
                firstName(g.organiserId()),
                count(g.id(), Status.member),
                role,
                LinkJoinDto.fromValue(g.linkJoin()),
                g.signUp().dto(),
                organiser ? g.code() : null,
                organiser ? URI.create(inviteLink(g)) : null,
                organiser ? count(g.id(), Status.requested) : 0,
                nextGame(g.id()),
                utc(g.createdAt()));
    }

    String inviteLink(Group g) {
        return webUrl + "/j/" + g.code();
    }

    private GroupMembersDto members(Group g, UUID viewer) {
        boolean organiserView = viewer.equals(g.organiserId());
        record Row(Member member, String firstName) {}
        List<Row> rows =
                jdbc.query("""
                SELECT m.id, m.user_id, m.status, m.subgroup, m.created_at, m.joined_at, u.first_name
                FROM group_members m JOIN users u ON u.id = m.user_id
                WHERE m.group_id = :id AND m.status IN ('member', 'requested')
                """, Map.of("id", g.id()), (rs, i) -> new Row(member(rs), rs.getString("first_name")));
        Map<UUID, BigDecimal> levels =
                stats.surveyLevels(rows.stream().map(r -> r.member().userId()).toList(), g.sportId());
        boolean rotation = g.signUp().rotation();

        List<GroupMemberDto> members = rows.stream()
                .filter(r -> r.member().status() == Status.member)
                .sorted(Comparator.comparing((Row r) -> !r.member().userId().equals(g.organiserId()))
                        .thenComparing(r -> r.firstName().toLowerCase(Locale.ROOT))
                        .thenComparing(r -> r.member().joinedAt()))
                .map(r -> new GroupMemberDto(
                        r.member().id(),
                        r.member().userId(),
                        r.firstName(),
                        initial(r.firstName()),
                        levels.get(r.member().userId()),
                        r.member().userId().equals(g.organiserId()),
                        rotation && r.member().subgroup() != null
                                ? SubgroupDto.fromValue(r.member().subgroup())
                                : null,
                        utc(r.member().joinedAt())))
                .toList();
        List<GroupJoinRequestDto> requests = null;
        if (organiserView) {
            requests = rows.stream()
                    .filter(r -> r.member().status() == Status.requested)
                    .sorted(Comparator.comparing((Row r) -> r.member().createdAt()))
                    .map(r -> new GroupJoinRequestDto(
                            r.member().id(),
                            r.member().userId(),
                            r.firstName(),
                            initial(r.firstName()),
                            levels.get(r.member().userId()),
                            utc(r.member().createdAt())))
                    .toList();
        }
        return new GroupMembersDto(members, requests);
    }

    private GroupNextGameDto nextGame(UUID groupId) {
        List<GroupNextGameDto> next = jdbc.query("""
                SELECT id, starts_at, venue_id, custom_venue_name FROM games
                WHERE group_id = :id AND status = 'scheduled' AND starts_at > :now
                ORDER BY starts_at, id LIMIT 1
                """, Map.of("id", groupId, "now", now()), (rs, i) -> {
            String venueId = rs.getString("venue_id");
            VenueDto venue = venueId != null
                    ? new VenueDto(reference.venueName(venueId)).id(venueId)
                    : new VenueDto(rs.getString("custom_venue_name"));
            return new GroupNextGameDto(
                    rs.getObject("id", UUID.class),
                    utc(rs.getTimestamp("starts_at").toInstant()),
                    venue);
        });
        return next.isEmpty() ? null : next.getFirst();
    }

    // ---------------------------------------------------------------- who sees what

    /** A member, the organiser or someone invited; to anyone else the group does not exist. */
    private Group visible(UUID me, UUID groupId) {
        Group g = find(groupId);
        if (g == null) {
            throw groupNotFound();
        }
        Member m = membership(g.id(), me);
        if (m == null || (m.status() != Status.member && m.status() != Status.invited)) {
            throw groupNotFound();
        }
        return g;
    }

    /** Organiser only: 404 to people who cannot see the group, 403 to the ones who can. */
    Group organised(UUID me, UUID groupId) {
        Group g = visible(me, groupId);
        if (!me.equals(g.organiserId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "forbidden", "Forbidden", "Only the organiser can do this.");
        }
        return g;
    }

    /** Someone the organiser blocked, or who blocked the organiser, does not see the group's link at all. */
    private boolean blockedOut(Group g, UUID viewer) {
        return viewer != null
                && !viewer.equals(g.organiserId())
                && (blocks.has(g.organiserId(), viewer) || blocks.has(viewer, g.organiserId()));
    }

    private Member waitingRequest(Group g, UUID memberId) {
        Member m = memberById(g.id(), memberId);
        if (m == null || m.status() == Status.invited) {
            throw memberNotFound();
        }
        if (m.status() != Status.requested) {
            throw conflict("not-a-request", "Not a request", "This person is not waiting for an answer.");
        }
        return m;
    }

    private Member invitation(UUID groupId, UUID me) {
        Member m = membership(groupId, me);
        if (m == null || m.status() != Status.invited) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND,
                    "invitation-not-found",
                    "Invitation not found",
                    "You have no invitation to this group.");
        }
        return m;
    }

    // ---------------------------------------------------------------- rows

    private static final String GROUP_COLUMNS = """
            id, organiser_id, name, sport_id, city_id, invite_code, link_join, sign_up_rule, last_after_late_cancel,
            subgroup_count, opens_days_before, opens_time, closes_days_before, closes_time, late_days_before,
            late_time, wave_minutes, last_wave, last_wave_group_id, min_players, created_at
            """;

    private Group find(UUID groupId) {
        if (groupId == null) {
            return null;
        }
        List<Group> found = jdbc.query(
                "SELECT " + GROUP_COLUMNS + " FROM groups WHERE id = :id", Map.of("id", groupId), Groups::group);
        return found.isEmpty() ? null : found.getFirst();
    }

    /** The group with this link code; locked for joining, so two answers to the same person cannot cross. */
    private Group byCode(String code, boolean lock) {
        String normalized = code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
        List<Group> found = jdbc.query(
                "SELECT " + GROUP_COLUMNS + " FROM groups WHERE invite_code = :code" + (lock ? " FOR UPDATE" : ""),
                Map.of("code", normalized),
                Groups::group);
        if (found.isEmpty()) {
            throw inviteNotFound();
        }
        return found.getFirst();
    }

    private static Group group(ResultSet rs, int i) throws SQLException {
        int count = rs.getInt("subgroup_count");
        Integer subgroups = rs.wasNull() ? null : count;
        SignUpRules.Settings signUp = new SignUpRules.Settings(
                rs.getString("sign_up_rule"),
                rs.getBoolean("last_after_late_cancel"),
                subgroups,
                new SignUpRules.Time(
                        rs.getInt("opens_days_before"), rs.getTime("opens_time").toLocalTime()),
                new SignUpRules.Time(
                        rs.getInt("closes_days_before"),
                        rs.getTime("closes_time").toLocalTime()),
                new SignUpRules.Time(
                        rs.getInt("late_days_before"), rs.getTime("late_time").toLocalTime()),
                rs.getInt("wave_minutes"),
                rs.getString("last_wave"),
                rs.getObject("last_wave_group_id", UUID.class),
                rs.getObject("min_players", Integer.class));
        return new Group(
                rs.getObject("id", UUID.class),
                rs.getObject("organiser_id", UUID.class),
                rs.getString("name"),
                rs.getString("sport_id"),
                rs.getString("city_id"),
                rs.getString("invite_code"),
                rs.getString("link_join"),
                signUp,
                rs.getTimestamp("created_at").toInstant());
    }

    private Member membership(UUID groupId, UUID userId) {
        List<Member> found = jdbc.query(
                "SELECT * FROM group_members WHERE group_id = :group AND user_id = :user",
                Map.of("group", groupId, "user", userId),
                (rs, i) -> member(rs));
        return found.isEmpty() ? null : found.getFirst();
    }

    private Member memberById(UUID groupId, UUID memberId) {
        List<Member> found = jdbc.query(
                "SELECT * FROM group_members WHERE group_id = :group AND id = :id",
                Map.of("group", groupId, "id", memberId),
                (rs, i) -> member(rs));
        return found.isEmpty() ? null : found.getFirst();
    }

    private static Member member(ResultSet rs) throws SQLException {
        Timestamp joined = rs.getTimestamp("joined_at");
        return new Member(
                rs.getObject("id", UUID.class),
                rs.getObject("user_id", UUID.class),
                Status.valueOf(rs.getString("status")),
                rs.getString("subgroup"),
                rs.getTimestamp("created_at").toInstant(),
                joined == null ? null : joined.toInstant());
    }

    private void insertMember(UUID groupId, UUID userId, Status status) {
        Timestamp now = now();
        jdbc.update(
                """
                INSERT INTO group_members (id, group_id, user_id, role, status, created_at, joined_at, updated_at)
                VALUES (:id, :group, :user, 'member', :status, :now, :joined, :now)
                """,
                new MapSqlParameterSource()
                        .addValue("id", UUID.randomUUID())
                        .addValue("group", groupId)
                        .addValue("user", userId)
                        .addValue("status", status.name())
                        .addValue("now", now)
                        .addValue("joined", status == Status.member ? now : null));
    }

    /** Becoming a member sets when they joined; anyone who is no longer a member loses their subgroup. */
    private void setStatus(UUID memberId, Status status) {
        jdbc.update(
                """
                UPDATE group_members
                SET status = :status,
                    joined_at = CASE WHEN :status = 'member' THEN :now ELSE joined_at END,
                    subgroup = CASE WHEN :status = 'member' THEN subgroup END,
                    updated_at = :now
                WHERE id = :id
                """,
                new MapSqlParameterSource()
                        .addValue("status", status.name())
                        .addValue("now", now())
                        .addValue("id", memberId));
    }

    private int count(UUID groupId, Status status) {
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM group_members WHERE group_id = :id AND status = :status",
                Map.of("id", groupId, "status", status.name()),
                Integer.class);
        return n == null ? 0 : n;
    }

    private String firstName(UUID userId) {
        List<String> names =
                jdbc.queryForList("SELECT first_name FROM users WHERE id = :id", Map.of("id", userId), String.class);
        return names.isEmpty() ? "?" : names.getFirst();
    }

    // ---------------------------------------------------------------- rules

    private static String name(String in) {
        String name = in == null ? "" : in.trim();
        if (name.isEmpty()) {
            throw ProblemHandler.fieldProblem("name", "Add a name.");
        }
        if (name.length() > MAX_NAME) {
            throw ProblemHandler.fieldProblem("name", "Use at most " + MAX_NAME + " characters.");
        }
        ContactDetails.refuseInName("name", name);
        return name;
    }

    /** The last wave's other group: another of my groups, of the same sport. */
    private void checkLastWaveGroup(UUID me, String sportId, SignUpRules.Settings signUp, UUID self) {
        UUID other = signUp.lastWaveGroupId();
        if (other == null) {
            return;
        }
        Group g = find(other);
        if (g == null
                || other.equals(self)
                || !me.equals(g.organiserId())
                || !g.sportId().equals(sportId)) {
            throw ProblemHandler.fieldProblem(
                    "signUp.lastWaveGroupId", "Choose another of your groups, of the same sport.");
        }
    }

    /** The subgroups a count allows: a and b for 2, up to d for 4. */
    static List<String> subgroups(int count) {
        List<String> letters = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            letters.add(String.valueOf((char) ('a' + i)));
        }
        return letters;
    }

    private static MapSqlParameterSource signUpParams(SignUpRules.Settings s) {
        return new MapSqlParameterSource()
                .addValue("rule", s.rule())
                .addValue("lastAfterLateCancel", s.lastAfterLateCancel())
                .addValue("subgroupCount", s.subgroupCount())
                .addValue("opensDays", s.opensAt().daysBefore())
                .addValue("opensTime", Time.valueOf(s.opensAt().time()))
                .addValue("closesDays", s.closesAt().daysBefore())
                .addValue("closesTime", Time.valueOf(s.closesAt().time()))
                .addValue("lateDays", s.lateAfter().daysBefore())
                .addValue("lateTime", Time.valueOf(s.lateAfter().time()))
                .addValue("waveMinutes", s.waveMinutes())
                .addValue("lastWave", s.lastWave())
                .addValue("lastWaveGroup", s.lastWaveGroupId())
                .addValue("minPlayers", s.minPlayers());
    }

    // ---------------------------------------------------------------- helpers

    private Timestamp now() {
        return Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MICROS));
    }

    private static OffsetDateTime utc(Instant instant) {
        return instant == null ? null : instant.atOffset(ZoneOffset.UTC);
    }

    private static String initial(String firstName) {
        return Initials.of(firstName);
    }

    static ApiException groupNotFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND,
                "group-not-found",
                "Group not found",
                "This group does not exist or you are not in it.");
    }

    static ApiException inviteNotFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND,
                "group-invite-not-found",
                "Group not found",
                "This link does not lead to a group. Check it with the person who sent it.");
    }

    private static ApiException memberNotFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND, "member-not-found", "Member not found", "This person is not in the group.");
    }

    private static ApiException alreadyMember(String detail) {
        return conflict("already-member", "Already in the group", detail);
    }

    private static ApiException requestDeclined() {
        return conflict("request-declined", "Request declined", "The organiser did not accept you in this group.");
    }

    private static ApiException conflict(String type, String title, String detail) {
        return new ApiException(HttpStatus.CONFLICT, type, title, detail);
    }
}
