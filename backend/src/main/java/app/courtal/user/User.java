package app.courtal.user;

import app.courtal.common.text.PublicName;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

/** A Courtal account. Email and last name are the user's own and are never shown to other players. */
@Entity
@Table(name = "users")
public class User {

    /** A new account's city (decision D5 will say which cities are live). */
    public static final String DEFAULT_CITY = "cluj";

    @Id
    private UUID id;

    @Column(nullable = false)
    private String email;

    /** When the person proved they read this address (COURTAL-167); {@code null} until then. */
    @Column(name = "email_confirmed_at")
    private Instant emailConfirmedAt;

    @Column(name = "first_name", nullable = false)
    private String firstName;

    @Column(name = "last_name")
    private String lastName;

    @Column(name = "city_id", nullable = false)
    private String cityId = DEFAULT_CITY;

    /** The town or commune the player set (decision D5); {@code null} until they set one. */
    @Column(name = "place_id")
    private String placeId;

    /** The location the place was found from. The player's own data: never shown to others, never logged. */
    @Column(name = "location_lat")
    private Double locationLat;

    @Column(name = "location_lng")
    private Double locationLng;

    /** {@code null} means "All". */
    @Column(name = "main_sport_id")
    private String mainSportId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Language language;

    /** Whether the person picked the language themselves; until then it follows the browser (COURTAL-200). */
    @Column(name = "language_set_by_hand", nullable = false)
    private boolean languageSetByHand;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "notification_settings", nullable = false)
    private String notificationSettings = "{}";

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    private Set<UserIdentity> identities = new LinkedHashSet<>();

    @OneToMany(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("createdAt ASC")
    private List<SportProfile> sports = new ArrayList<>();

    protected User() {}

    public User(String email, String firstName, Language language) {
        this.id = UUID.randomUUID();
        this.email = normalizeEmail(email);
        this.firstName = firstName;
        this.language = language;
    }

    /** Emails are stored trimmed and lower case, so uniqueness ignores case. */
    public static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    public UserIdentity addIdentity(SignInProvider provider, String subject) {
        UserIdentity identity = new UserIdentity(this, provider, subject);
        identities.add(identity);
        return identity;
    }

    public Optional<UserIdentity> identity(SignInProvider provider) {
        return identities.stream().filter(i -> i.getProvider() == provider).findFirst();
    }

    public SportProfile addSport(String sportId) {
        SportProfile profile = new SportProfile(this, sportId);
        sports.add(profile);
        return profile;
    }

    public void removeSport(String sportId) {
        sports.removeIf(s -> s.getSportId().equals(sportId));
    }

    public UUID getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    /**
     * Makes a new address the account's email (COURTAL-200). The person just proved they read it, so it is confirmed;
     * signing in with email and password uses it from now on.
     */
    public void changeEmail(String email, Instant now) {
        this.email = normalizeEmail(email);
        this.emailConfirmedAt = now;
        identity(SignInProvider.email).ifPresent(i -> i.setSubject(this.email));
    }

    public Instant getEmailConfirmedAt() {
        return emailConfirmedAt;
    }

    public boolean isEmailConfirmed() {
        return emailConfirmedAt != null;
    }

    /** Marks the email as confirmed now; an email confirmed earlier keeps its first time. */
    public void confirmEmail(Instant now) {
        if (emailConfirmedAt == null) {
            emailConfirmedAt = now;
        }
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    /**
     * The name somebody typed for this account. Other players see its first word; the rest becomes the last name, unless
     * there is one (COURTAL-400).
     */
    public void setTypedName(String typed) {
        firstName = PublicName.of(typed);
        if (lastName == null || lastName.isBlank()) {
            lastName = PublicName.rest(typed);
        }
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
    }

    public String getCityId() {
        return cityId;
    }

    public void setCityId(String cityId) {
        this.cityId = cityId;
    }

    public String getPlaceId() {
        return placeId;
    }

    public Double getLocationLat() {
        return locationLat;
    }

    public Double getLocationLng() {
        return locationLng;
    }

    /**
     * Sets the player's place and its city. The location is the one the place was found from, or {@code null} for a
     * place picked from the search, which deletes any saved location.
     */
    public void setPlace(String placeId, String cityId, Double lat, Double lng) {
        if ((lat == null) != (lng == null)) {
            throw new IllegalArgumentException("A location needs both coordinates");
        }
        this.placeId = placeId;
        this.cityId = cityId;
        this.locationLat = lat;
        this.locationLng = lng;
    }

    public String getMainSportId() {
        return mainSportId;
    }

    public void setMainSportId(String mainSportId) {
        this.mainSportId = mainSportId;
    }

    public Language getLanguage() {
        return language;
    }

    public void setLanguage(Language language) {
        this.language = language;
    }

    public boolean isLanguageSetByHand() {
        return languageSetByHand;
    }

    public void setLanguageSetByHand(boolean languageSetByHand) {
        this.languageSetByHand = languageSetByHand;
    }

    public String getNotificationSettings() {
        return notificationSettings;
    }

    public void setNotificationSettings(String notificationSettings) {
        this.notificationSettings = notificationSettings;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public Set<UserIdentity> getIdentities() {
        return Collections.unmodifiableSet(identities);
    }

    public List<SportProfile> getSports() {
        return Collections.unmodifiableList(sports);
    }
}
