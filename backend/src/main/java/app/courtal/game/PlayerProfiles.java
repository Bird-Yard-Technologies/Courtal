package app.courtal.game;

import app.courtal.api.model.LevelIdDto;
import app.courtal.api.model.PlayerProfileDto;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.text.Initials;
import app.courtal.level.Levels;
import app.courtal.photo.ProfilePhotos;
import app.courtal.reference.ReferenceData;
import app.courtal.safety.Blocks;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The sheet that opens when you tap a player: first name, initial, level in the sport, games played and preferred
 * position, whether I blocked them, and their photo when I may see it. Never the last name, email or phone number, and never whether they blocked me.
 */
@Service
public class PlayerProfiles {

    private final NamedParameterJdbcTemplate jdbc;
    private final ReferenceData reference;
    private final PlayerStats stats;
    private final Levels levels;
    private final Blocks blocks;
    private final ProfilePhotos photos;

    PlayerProfiles(
            NamedParameterJdbcTemplate jdbc,
            ReferenceData reference,
            PlayerStats stats,
            Levels levels,
            Blocks blocks,
            ProfilePhotos photos) {
        this.levels = levels;
        this.blocks = blocks;
        this.photos = photos;
        this.jdbc = jdbc;
        this.reference = reference;
        this.stats = stats;
    }

    @Transactional(readOnly = true)
    public PlayerProfileDto of(UUID viewer, UUID userId, String sportId) {
        if (!reference.sportExists(sportId)) {
            throw ProblemHandler.fieldProblem("sportId", "Choose a sport from the list.");
        }
        List<String> names =
                jdbc.queryForList("SELECT first_name FROM users WHERE id = :id", Map.of("id", userId), String.class);
        if (names.isEmpty()) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND, "player-not-found", "Player not found", "This player does not exist.");
        }
        String firstName = names.getFirst();
        List<String> preferred = jdbc.queryForList(
                "SELECT preferred_position_id FROM sport_profiles WHERE user_id = :id AND sport_id = :sport",
                Map.of("id", userId, "sport", sportId),
                String.class);
        String level = stats.levels(List.of(userId), sportId).get(userId);
        return new PlayerProfileDto(
                        userId,
                        firstName,
                        Initials.of(firstName),
                        photos.address(viewer, userId),
                        sportId,
                        level == null ? null : LevelIdDto.fromValue(level),
                        stats.gamesPlayed(List.of(userId), sportId).getOrDefault(userId, 0),
                        preferred.isEmpty() ? null : preferred.getFirst(),
                        blocks.has(viewer, userId))
                .level(levels.of(userId).get(sportId));
    }
}
