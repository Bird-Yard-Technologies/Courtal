package app.courtal.game;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

/** A game someone organised. Rules (venue hosts the sport, times, positions) are enforced by the game service. */
@Entity
@Table(name = "games")
public class Game {

    @Id
    private UUID id;

    /** {@code null} once the organiser deleted their account. */
    @Column(name = "organiser_id")
    private UUID organiserId;

    @Column(name = "sport_id", nullable = false)
    private String sportId;

    @Column(name = "format_id", nullable = false)
    private String formatId;

    @Column(name = "positions_enabled", nullable = false)
    private boolean positionsEnabled;

    @Column(name = "level_id", nullable = false)
    private String levelId;

    @Column(name = "city_id", nullable = false)
    private String cityId;

    @Column(name = "venue_id")
    private String venueId;

    @Column(name = "custom_venue_name")
    private String customVenueName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Court court;

    @Column(name = "starts_at")
    private Instant startsAt;

    @Column(name = "length_minutes", nullable = false)
    private short lengthMinutes;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "candidate_days", nullable = false)
    private List<LocalDate> candidateDays = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "time_window_ids", nullable = false)
    private List<String> timeWindowIds = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Repeat repeat = Repeat.once;

    @Column(name = "series_id")
    private UUID seriesId;

    /** The group the game belongs to ("For a group"), or {@code null}. Same sport and organiser as the game. */
    @Column(name = "group_id")
    private UUID groupId;

    /** Stored as {@code visibility}: "open" or "private". */
    @Convert(converter = OpenToEveryoneConverter.class)
    @Column(name = "visibility", nullable = false)
    private boolean openToEveryone;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "public_position_ids", nullable = false)
    private List<String> publicPositionIds = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    @Column(name = "link_join", nullable = false)
    private LinkJoin linkJoin;

    @Column(name = "invite_code", nullable = false, updatable = false)
    private String inviteCode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private GameStatus status = GameStatus.scheduled;

    @Column(name = "price_bani")
    private Integer priceBani;

    @Column(name = "payment_method")
    private String paymentMethod;

    /** A group's game: sign-up opens, closes and cancelling becomes late (COURTAL-156). */
    @Column(name = "sign_up_opens_at")
    private Instant signUpOpensAt;

    @Column(name = "sign_up_closes_at")
    private Instant signUpClosesAt;

    @Column(name = "sign_up_late_after")
    private Instant signUpLateAfter;

    /** Closed below the group's minimum: {@code waiting} for the organiser's answer, or {@code playing} (COURTAL-190). */
    @Column(name = "sign_up_below_minimum")
    private String signUpBelowMinimum;

    /** When the members who had not answered were reminded, 3 hours before sign-up closes (COURTAL-190). */
    @Column(name = "sign_up_reminded_at")
    private Instant signUpRemindedAt;

    /** A game outside a group: leaving less than this many hours before the start is late (COURTAL-189). */
    @Column(name = "late_cancel_hours")
    private Integer lateCancelHours;

    /** Notes for players, in the organiser's words (COURTAL-213); {@code null} when there are none. */
    @Column
    private String notes;

    /** The court booked for this game in a venue's calendar (COURTAL-275), or {@code null}. */
    @Column(name = "court_booking_id")
    private UUID courtBookingId;

    /** When the members were told sign-up is open, and when the list was decided. */
    @Column(name = "sign_up_opened_at")
    private Instant signUpOpenedAt;

    @Column(name = "sign_up_decided_at")
    private Instant signUpDecidedAt;

    /** With the rotation rule, the subgroup with priority in this game (COURTAL-157). */
    @Column(name = "sign_up_priority")
    private String signUpPriority;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @OneToMany(mappedBy = "game", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("createdAt ASC")
    private List<Membership> memberships = new ArrayList<>();

    protected Game() {}

    public Game(UUID organiserId, String inviteCode, LinkJoin linkJoin) {
        this.id = UUID.randomUUID();
        this.organiserId = organiserId;
        this.inviteCode = inviteCode;
        this.linkJoin = linkJoin;
    }

    public Membership addMembership(MembershipRole role, MembershipSource source, MembershipStatus status) {
        Membership m = new Membership(this, role, source, status);
        memberships.add(m);
        return m;
    }

    /**
     * Whether this person's last time in the game ended with the organiser's no: a refused request, or taken out of
     * it. Only the last one counts, as an edit takes the people the organiser added out and puts them in again.
     */
    public boolean turnedDown(UUID userId) {
        return memberships.stream()
                .filter(m -> userId.equals(m.getUserId()))
                .reduce((first, second) -> second)
                .filter(m -> m.getStatus() == MembershipStatus.declined || m.getStatus() == MembershipStatus.removed)
                .isPresent();
    }

    public void cancel(Instant now) {
        this.status = GameStatus.cancelled;
        this.cancelledAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getOrganiserId() {
        return organiserId;
    }

    public String getSportId() {
        return sportId;
    }

    public void setSportId(String sportId) {
        this.sportId = sportId;
    }

    public String getFormatId() {
        return formatId;
    }

    public void setFormatId(String formatId) {
        this.formatId = formatId;
    }

    public boolean isPositionsEnabled() {
        return positionsEnabled;
    }

    public void setPositionsEnabled(boolean positionsEnabled) {
        this.positionsEnabled = positionsEnabled;
    }

    public String getLevelId() {
        return levelId;
    }

    public void setLevelId(String levelId) {
        this.levelId = levelId;
    }

    public String getCityId() {
        return cityId;
    }

    public void setCityId(String cityId) {
        this.cityId = cityId;
    }

    public String getVenueId() {
        return venueId;
    }

    /** The place the organiser typed, or "" for a game that has no court yet ("Find one later"), as the API gives it. */
    public String typedVenue() {
        return customVenueName == null ? "" : customVenueName;
    }

    public String getCustomVenueName() {
        return customVenueName;
    }

    /** A venue from the reference data, or a place the organiser typed; never both. */
    public void setVenue(String venueId, String customVenueName) {
        this.venueId = venueId;
        this.customVenueName = customVenueName;
    }

    public Court getCourt() {
        return court;
    }

    public void setCourt(Court court) {
        this.court = court;
    }

    public Instant getStartsAt() {
        return startsAt;
    }

    public void setStartsAt(Instant startsAt) {
        this.startsAt = startsAt;
    }

    public int getLengthMinutes() {
        return lengthMinutes;
    }

    public void setLengthMinutes(int lengthMinutes) {
        this.lengthMinutes = (short) lengthMinutes;
    }

    public Instant getEndsAt() {
        return startsAt == null ? null : startsAt.plusSeconds(60L * lengthMinutes);
    }

    public List<LocalDate> getCandidateDays() {
        return candidateDays;
    }

    public void setCandidateDays(List<LocalDate> days) {
        this.candidateDays = new ArrayList<>(days);
    }

    public List<String> getTimeWindowIds() {
        return timeWindowIds;
    }

    public void setTimeWindowIds(List<String> ids) {
        this.timeWindowIds = new ArrayList<>(ids);
    }

    public Repeat getRepeat() {
        return repeat;
    }

    public void setRepeat(Repeat repeat) {
        this.repeat = repeat;
    }

    public UUID getSeriesId() {
        return seriesId;
    }

    public void setSeriesId(UUID seriesId) {
        this.seriesId = seriesId;
    }

    public UUID getGroupId() {
        return groupId;
    }

    public void setGroupId(UUID groupId) {
        this.groupId = groupId;
    }

    public boolean isOpenToEveryone() {
        return openToEveryone;
    }

    public void setOpenToEveryone(boolean openToEveryone) {
        this.openToEveryone = openToEveryone;
    }

    public List<String> getPublicPositionIds() {
        return publicPositionIds;
    }

    public void setPublicPositionIds(List<String> ids) {
        this.publicPositionIds = new ArrayList<>(ids);
    }

    public LinkJoin getLinkJoin() {
        return linkJoin;
    }

    public void setLinkJoin(LinkJoin linkJoin) {
        this.linkJoin = linkJoin;
    }

    public String getInviteCode() {
        return inviteCode;
    }

    public GameStatus getStatus() {
        return status;
    }

    public void setStatus(GameStatus status) {
        this.status = status;
    }

    public Integer getPriceBani() {
        return priceBani;
    }

    public void setPriceBani(Integer priceBani) {
        this.priceBani = priceBani;
    }

    public String getPaymentMethod() {
        return paymentMethod;
    }

    public void setPaymentMethod(String paymentMethod) {
        this.paymentMethod = paymentMethod;
    }

    public Instant getSignUpOpensAt() {
        return signUpOpensAt;
    }

    public Instant getSignUpClosesAt() {
        return signUpClosesAt;
    }

    public Instant getSignUpLateAfter() {
        return signUpLateAfter;
    }

    public String getSignUpBelowMinimum() {
        return signUpBelowMinimum;
    }

    public void setSignUpBelowMinimum(String value) {
        this.signUpBelowMinimum = value;
    }

    public Instant getSignUpRemindedAt() {
        return signUpRemindedAt;
    }

    public void setSignUpRemindedAt(Instant at) {
        this.signUpRemindedAt = at;
    }

    public UUID getCourtBookingId() {
        return courtBookingId;
    }

    public void setCourtBookingId(UUID courtBookingId) {
        this.courtBookingId = courtBookingId;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public Integer getLateCancelHours() {
        return lateCancelHours;
    }

    public void setLateCancelHours(Integer hours) {
        this.lateCancelHours = hours;
    }

    /** When leaving starts to be late in a game outside a group, or {@code null} when it never is. */
    public Instant lateCancelFrom() {
        return lateCancelHours == null || startsAt == null
                ? null
                : startsAt.minus(java.time.Duration.ofHours(lateCancelHours));
    }

    /** The three times of sign-up, from the group's settings. */
    public void setSignUpTimes(Instant opensAt, Instant closesAt, Instant lateAfter) {
        this.signUpOpensAt = opensAt;
        this.signUpClosesAt = closesAt;
        this.signUpLateAfter = lateAfter;
    }

    public Instant getSignUpOpenedAt() {
        return signUpOpenedAt;
    }

    public void setSignUpOpenedAt(Instant signUpOpenedAt) {
        this.signUpOpenedAt = signUpOpenedAt;
    }

    public String getSignUpPriority() {
        return signUpPriority;
    }

    public void setSignUpPriority(String signUpPriority) {
        this.signUpPriority = signUpPriority;
    }

    public Instant getSignUpDecidedAt() {
        return signUpDecidedAt;
    }

    public void setSignUpDecidedAt(Instant signUpDecidedAt) {
        this.signUpDecidedAt = signUpDecidedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public Instant getCancelledAt() {
        return cancelledAt;
    }

    public List<Membership> getMemberships() {
        return Collections.unmodifiableList(memberships);
    }
}
