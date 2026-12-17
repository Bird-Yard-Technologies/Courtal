package app.courtal.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

/** A sport a user plays. Level and position stay empty until the player sets them in Profile (decision D3). */
@Entity
@Table(name = "sport_profiles")
public class SportProfile {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "sport_id", nullable = false)
    private String sportId;

    @Column(name = "level_id")
    private String levelId;

    @Column(name = "preferred_position_id")
    private String preferredPositionId;

    /** True while the position is the one a level survey answer set; a level survey may then replace it (COURTAL-180). */
    @Column(name = "position_from_survey", nullable = false)
    private boolean positionFromSurvey;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SportProfile() {}

    SportProfile(User user, String sportId) {
        this.id = UUID.randomUUID();
        this.user = user;
        this.sportId = sportId;
    }

    public UUID getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public String getSportId() {
        return sportId;
    }

    public String getLevelId() {
        return levelId;
    }

    public void setLevelId(String levelId) {
        this.levelId = levelId;
    }

    public String getPreferredPositionId() {
        return preferredPositionId;
    }

    /** Sets the position by hand: a level survey no longer replaces it. Unchanged, it keeps where it came from. */
    public void setPreferredPositionId(String preferredPositionId) {
        if (!java.util.Objects.equals(this.preferredPositionId, preferredPositionId)) {
            this.positionFromSurvey = false;
        }
        this.preferredPositionId = preferredPositionId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
