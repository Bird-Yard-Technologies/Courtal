package app.courtal.user;

import app.courtal.api.model.MySportDto;
import app.courtal.api.model.UpdateMeRequestDto;
import app.courtal.auth.RefreshTokenService;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.text.ContactDetails;
import app.courtal.management.PlayerBookings;
import app.courtal.photo.ProfilePhotos;
import app.courtal.place.Places;
import app.courtal.reference.ReferenceData;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The signed-in user's own profile: name, city, main sport, language, sports. */
@Service
public class ProfileService {

    private final UserRepository users;
    private final ReferenceData reference;
    private final RefreshTokenService refreshTokens;
    private final JdbcTemplate jdbc;
    private final Places places;
    private final ProfilePhotos photos;
    private final PlayerBookings bookings;
    private final ApplicationEventPublisher events;

    ProfileService(
            UserRepository users,
            ReferenceData reference,
            RefreshTokenService refreshTokens,
            JdbcTemplate jdbc,
            Places places,
            ProfilePhotos photos,
            PlayerBookings bookings,
            ApplicationEventPublisher events) {
        this.users = users;
        this.reference = reference;
        this.refreshTokens = refreshTokens;
        this.jdbc = jdbc;
        this.places = places;
        this.photos = photos;
        this.bookings = bookings;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public User get(UUID userId) {
        return loaded(userId);
    }

    /** Changes only the fields sent. An empty last name clears it; the name can always change (D3). */
    @Transactional
    public User update(UUID userId, UpdateMeRequestDto change) {
        User user = loaded(userId);
        if (change.getFirstName() != null) {
            String name = change.getFirstName().trim();
            if (name.isEmpty()) {
                throw ProblemHandler.fieldProblem("firstName", "Enter a name.");
            }
            ContactDetails.refuseInName("firstName", name);
            user.setTypedName(name);
        }
        if (change.getLastName() != null) {
            String last = change.getLastName().trim();
            ContactDetails.refuseInName("lastName", last);
            user.setLastName(last.isEmpty() ? null : last);
        }
        if (change.getCityId() != null) {
            String city = change.getCityId();
            if (!reference.cityExists(city)) {
                throw ProblemHandler.fieldProblem("cityId", "Choose a city from the list.");
            }
            // Deprecated (COURTAL-140): the place becomes the city itself, and any saved location is deleted.
            String place = places.find(city, user.getLanguage()).isPresent() ? city : null;
            user.setPlace(place, city, null, null);
        }
        if (change.getMainSport() != null) {
            String sport = change.getMainSport();
            if (MeMapper.ALL_SPORTS.equals(sport)) {
                user.setMainSportId(null);
            } else if (reference.sportExists(sport)) {
                user.setMainSportId(sport);
            } else {
                throw ProblemHandler.fieldProblem("mainSport", "Choose a sport from the list, or all.");
            }
        }
        if (change.getLanguage() != null) {
            user.setLanguage(Language.valueOf(change.getLanguage().getValue()));
        }
        if (change.getLanguageSetByHand() != null) {
            user.setLanguageSetByHand(change.getLanguageSetByHand());
        }
        return user;
    }

    /**
     * Sets my place (decision D5): {@code location} is where the place was found from, or {@code null} for a place
     * picked from the search, which deletes any saved location. My city becomes the place's city.
     */
    @Transactional
    public User setPlace(UUID userId, Places.Entry place, Double lat, Double lng) {
        User user = loaded(userId);
        user.setPlace(place.id(), place.cityId(), lat, lng);
        users.flush();
        return user;
    }

    /** Replaces the list of sports. Level and position are optional (D3) but must fit the reference data. */
    @Transactional
    public User setSports(UUID userId, List<MySportDto> sports) {
        User user = loaded(userId);
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < sports.size(); i++) {
            MySportDto s = sports.get(i);
            String at = "sports[" + i + "]";
            if (!reference.sportExists(s.getSportId())) {
                throw ProblemHandler.fieldProblem(at + ".sportId", "Choose a sport from the list.");
            }
            if (!seen.add(s.getSportId())) {
                throw ProblemHandler.fieldProblem(at + ".sportId", "Each sport can be added once.");
            }
            if (s.getPreferredPositionId() != null
                    && !reference.positionBelongsToSport(s.getPreferredPositionId(), s.getSportId())) {
                throw ProblemHandler.fieldProblem(at + ".preferredPositionId", "Choose a position this sport has.");
            }
        }
        for (String existing :
                user.getSports().stream().map(SportProfile::getSportId).toList()) {
            if (!seen.contains(existing)) {
                user.removeSport(existing);
            }
        }
        users.flush(); // removed rows go before new ones, so a sport can be removed and added back
        for (MySportDto s : sports) {
            SportProfile profile = user.getSports().stream()
                    .filter(p -> p.getSportId().equals(s.getSportId()))
                    .findFirst()
                    .orElseGet(() -> user.addSport(s.getSportId()));
            profile.setLevelId(s.getLevelId() == null ? null : s.getLevelId().getValue());
            profile.setPreferredPositionId(s.getPreferredPositionId());
        }
        users.flush();
        return user;
    }

    /**
     * Deletes the account: the user row, their sign-in methods, sports, sessions and reset links, their blocks both
     * ways and the reports they made (the foreign keys cascade, V25). Reports about them stay, without the link to the
     * account, until E11-S6's retention rules say how long. Their spots in games that have started stay, marked as a former player and
     * shown as "Former player" (decision D15 settles the details); their attendance records go with the account (V29).
     * Their photo's file goes too, with the copies kept in reports. Courts they booked in the app and have not played on
     * yet are cancelled, and the venue keeps neither their name nor their number (COURTAL-274). The coming games they
     * organise are cancelled and the players are told (COURTAL-363); the others' they leave (COURTAL-415).
     */
    @Transactional
    public void delete(UUID userId) {
        User user = users.findById(userId).orElseThrow(ProfileService::gone);
        refreshTokens.revokeAll(userId);
        events.publishEvent(new AccountDeleting(userId));
        jdbc.update("UPDATE memberships SET former_player = true WHERE user_id = ?", userId);
        photos.deleteFilesOf(userId);
        bookings.forget(userId);
        users.delete(user);
    }

    private User loaded(UUID userId) {
        User user = users.findWithDetailsById(userId).orElseThrow(ProfileService::gone);
        user.getIdentities().size();
        return user;
    }

    /** A valid token for an account that no longer exists. */
    private static ApiException gone() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "unauthorized", "Unauthorized", "Sign in to continue.");
    }
}
