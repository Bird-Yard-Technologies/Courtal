package app.courtal.game;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

/** One spot in a game, taken or asked for: by a user, or by a friend the organiser added by name. */
@Entity
@Table(name = "memberships")
public class Membership {

    /** When a "Find one later" player can play. */
    @Embeddable
    public record Availability(
            @Column(name = "day", nullable = false) LocalDate day,

            @Column(name = "time_window_id", nullable = false)
            String timeWindowId) {}

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_id", nullable = false)
    private Game game;

    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "guest_name")
    private String guestName;

    @Column(name = "former_player", nullable = false)
    private boolean formerPlayer;

    @Column(name = "position_id")
    private String positionId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MembershipRole role;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MembershipStatus status;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private MembershipSource source;

    @Column(nullable = false)
    private boolean paid;

    @Column(name = "paid_at")
    private Instant paidAt;

    /** {@code false} while a player carried over to the next game of a series has not confirmed that week (D8). */
    @Column(nullable = false)
    private boolean confirmed = true;

    /** When a member of the game's group signed up for it; {@code null} for "Not this week" without signing up. */
    @Column(name = "signed_up_at")
    private Instant signedUpAt;

    /** Why the member has their place in a game of a group ({@code SignUpReason} in the contract). */
    @Column(name = "sign_up_reason")
    private String signUpReason;

    /** The order among the reserves: smaller goes first. */
    @Column(name = "reserve_rank")
    private Integer reserveRank;

    /** When the member left or said no after signing up. */
    @Column(name = "left_at")
    private Instant leftAt;

    @ElementCollection
    @CollectionTable(name = "membership_availability", joinColumns = @JoinColumn(name = "membership_id"))
    private Set<Availability> availability = new LinkedHashSet<>();

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Membership() {}

    Membership(Game game, MembershipRole role, MembershipSource source, MembershipStatus status) {
        this.id = UUID.randomUUID();
        this.game = game;
        this.role = role;
        this.source = source;
        this.status = status;
    }

    /** Holds or asks for a spot: counts against the roster or the request list. */
    public boolean isConfirmed() {
        return confirmed;
    }

    public void setConfirmed(boolean confirmed) {
        this.confirmed = confirmed;
    }

    public boolean isActive() {
        return status == MembershipStatus.accepted || status == MembershipStatus.requested;
    }

    public UUID getId() {
        return id;
    }

    public Game getGame() {
        return game;
    }

    public UUID getUserId() {
        return userId;
    }

    public void setUserId(UUID userId) {
        this.userId = userId;
    }

    public String getGuestName() {
        return guestName;
    }

    public void setGuestName(String guestName) {
        this.guestName = guestName;
    }

    public boolean isFormerPlayer() {
        return formerPlayer;
    }

    public String getPositionId() {
        return positionId;
    }

    public void setPositionId(String positionId) {
        this.positionId = positionId;
    }

    public MembershipRole getRole() {
        return role;
    }

    public MembershipStatus getStatus() {
        return status;
    }

    public void setStatus(MembershipStatus status) {
        this.status = status;
    }

    public MembershipSource getSource() {
        return source;
    }

    public boolean isPaid() {
        return paid;
    }

    public Instant getPaidAt() {
        return paidAt;
    }

    public Set<Availability> getAvailability() {
        return availability;
    }

    public Instant getSignedUpAt() {
        return signedUpAt;
    }

    public void setSignedUpAt(Instant signedUpAt) {
        this.signedUpAt = signedUpAt;
    }

    public String getSignUpReason() {
        return signUpReason;
    }

    public void setSignUpReason(String signUpReason) {
        this.signUpReason = signUpReason;
    }

    public Integer getReserveRank() {
        return reserveRank;
    }

    public void setReserveRank(Integer reserveRank) {
        this.reserveRank = reserveRank;
    }

    public Instant getLeftAt() {
        return leftAt;
    }

    public void setLeftAt(Instant leftAt) {
        this.leftAt = leftAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
