package app.courtal.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.CreationTimestamp;

/**
 * One way a user signs in. For {@code email} the subject is the lower-case email and there is a password hash; for
 * Google and Apple the subject is the provider's stable user id.
 */
@Entity
@Table(name = "user_identities")
public class UserIdentity {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private SignInProvider provider;

    @Column(nullable = false)
    private String subject;

    @Column(name = "password_hash")
    private String passwordHash;

    @Column(name = "provider_email")
    private String providerEmail;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "last_used_at")
    private Instant lastUsedAt;

    protected UserIdentity() {}

    UserIdentity(User user, SignInProvider provider, String subject) {
        this.id = UUID.randomUUID();
        this.user = user;
        this.provider = provider;
        this.subject = subject;
    }

    public UUID getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public SignInProvider getProvider() {
        return provider;
    }

    public String getSubject() {
        return subject;
    }

    /** Email only: the account's new email. Google's and Apple's ids never change. */
    void setSubject(String subject) {
        this.subject = subject;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public String getProviderEmail() {
        return providerEmail;
    }

    public void setProviderEmail(String providerEmail) {
        this.providerEmail = providerEmail;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getLastUsedAt() {
        return lastUsedAt;
    }

    public void setLastUsedAt(Instant lastUsedAt) {
        this.lastUsedAt = lastUsedAt;
    }
}
