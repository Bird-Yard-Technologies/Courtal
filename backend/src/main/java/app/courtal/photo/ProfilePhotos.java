package app.courtal.photo;

import app.courtal.auth.RateLimiter;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.storage.StorageProperties;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;

/**
 * Profile photos (COURTAL-205): stored in our own file storage, and shown only to the people decision D29 (Q3) names.
 * {@link #VISIBLE} is that rule, used both for giving out a photo's address and for serving the photo, so knowing an
 * address is never enough.
 *
 * <p>Files are deleted before the rows that name them, so a photo is never said to be gone while its file is kept. If
 * the storage does not answer, nothing changes and the person can try again.
 */
@Service
public class ProfilePhotos {

    static final long MAX_BYTES = 5L * 1024 * 1024;
    static final int PHOTOS_PER_HOUR = 10;

    private static final Logger log = LoggerFactory.getLogger(ProfilePhotos.class);

    /**
     * Whether {@code :viewer} may see the photo {@code p}: it is theirs, both have a spot in the same game (also once
     * it is over), or its owner is waiting for an answer in a game {@code :viewer} organises.
     */
    private static final String VISIBLE = """
            (p.user_id = :viewer
             OR EXISTS (SELECT 1 FROM memberships mine JOIN memberships theirs ON theirs.game_id = mine.game_id
                        WHERE mine.user_id = :viewer AND mine.status = 'accepted'
                          AND theirs.user_id = p.user_id AND theirs.status = 'accepted')
             OR EXISTS (SELECT 1 FROM games g JOIN memberships asking ON asking.game_id = g.id
                        WHERE g.organiser_id = :viewer AND g.status = 'scheduled'
                          AND asking.user_id = p.user_id AND asking.status = 'requested'))
            """;

    private final NamedParameterJdbcTemplate jdbc;
    private final S3Client s3;
    private final String bucket;
    private final RateLimiter limiter;
    private final Clock clock;
    private final TransactionTemplate tx;

    ProfilePhotos(
            NamedParameterJdbcTemplate jdbc,
            S3Client s3,
            StorageProperties storage,
            RateLimiter limiter,
            Clock clock,
            PlatformTransactionManager transactions) {
        this.jdbc = jdbc;
        this.s3 = s3;
        this.bucket = storage.bucket();
        this.limiter = limiter;
        this.clock = clock;
        this.tx = new TransactionTemplate(transactions);
    }

    // ---------------------------------------------------------------- my photo

    /** Keeps a smaller copy of the uploaded picture, without anything else the file carried, as my photo. */
    public void set(UUID me, MultipartFile upload) {
        if (upload == null || upload.isEmpty()) {
            throw ProblemHandler.fieldProblem("photo", "Choose a photo.");
        }
        if (upload.getSize() > MAX_BYTES) {
            throw tooLarge();
        }
        limiter.hit("photo:" + me, PHOTOS_PER_HOUR, Duration.ofHours(1));
        byte[] photo = PhotoImages.prepare(bytes(upload))
                .orElseThrow(() -> ProblemHandler.fieldProblem("photo", "Choose a JPEG or PNG photo."));

        String version = UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        String key = "profile-photos/" + me + "/" + version + ".jpg";
        put(key, photo);
        try {
            tx.executeWithoutResult(t -> {
                // One change of a person's photo at a time, so no file is left behind.
                jdbc.queryForList("SELECT id FROM users WHERE id = :me FOR UPDATE", Map.of("me", me), UUID.class);
                key(me).ifPresent(this::delete);
                jdbc.update(
                        """
                        INSERT INTO profile_photos (user_id, version, storage_key, created_at)
                        VALUES (:me, :version, :key, :now)
                        ON CONFLICT (user_id) DO UPDATE
                        SET version = :version, storage_key = :key, created_at = :now
                        """,
                        new MapSqlParameterSource()
                                .addValue("me", me)
                                .addValue("version", version)
                                .addValue("key", key)
                                .addValue("now", Timestamp.from(clock.instant())));
            });
        } catch (RuntimeException e) {
            try {
                delete(key);
            } catch (RuntimeException ex) {
                log.error("Could not delete the unused photo {}", key, ex);
            }
            throw e;
        }
    }

    /** Deletes my photo and its file; does nothing when I have none. */
    public void remove(UUID me) {
        tx.executeWithoutResult(t -> {
            jdbc.queryForList("SELECT id FROM users WHERE id = :me FOR UPDATE", Map.of("me", me), UUID.class);
            key(me).ifPresent(this::delete);
            jdbc.update("DELETE FROM profile_photos WHERE user_id = :me", Map.of("me", me));
        });
    }

    /**
     * Before an account is deleted: deletes its photo's file, and the copies kept with reports the person made or that
     * are about them.
     */
    public void deleteFilesOf(UUID userId) {
        key(userId).ifPresent(this::delete);
        jdbc.queryForList(
                        "SELECT photo_key FROM reports WHERE (reporter_id = :id OR reported_id = :id)"
                                + " AND photo_key IS NOT NULL",
                        Map.of("id", userId),
                        String.class)
                .forEach(this::delete);
        jdbc.update("UPDATE reports SET photo_key = NULL WHERE reported_id = :id", Map.of("id", userId));
    }

    // ---------------------------------------------------------------- addresses

    /** The addresses of the photos {@code viewer} may see, by person; people without one are left out. */
    public Map<UUID, String> addresses(UUID viewer, Collection<UUID> people) {
        Map<UUID, String> found = new HashMap<>();
        if (people.isEmpty()) {
            return found;
        }
        jdbc.query(
                "SELECT p.user_id, p.version FROM profile_photos p WHERE p.user_id IN (:people) AND " + VISIBLE,
                new MapSqlParameterSource().addValue("people", people).addValue("viewer", viewer),
                rs -> {
                    UUID userId = rs.getObject("user_id", UUID.class);
                    found.put(userId, address(userId, rs.getString("version")));
                });
        return found;
    }

    /** The address of one person's photo, or {@code null} when {@code viewer} may not see it or there is none. */
    public String address(UUID viewer, UUID person) {
        return addresses(viewer, List.of(person)).get(person);
    }

    /**
     * For a live chat message, which everyone in the game gets: the address of this person's photo while they have a
     * spot in the game themselves, otherwise {@code null}.
     */
    public String addressForGame(UUID gameId, UUID person) {
        return jdbc
                .query(
                        """
                        SELECT p.version FROM profile_photos p WHERE p.user_id = :person
                          AND EXISTS (SELECT 1 FROM memberships m WHERE m.game_id = :game AND m.user_id = :person
                                      AND m.status = 'accepted')
                        """,
                        Map.of("person", person, "game", gameId),
                        (rs, i) -> address(person, rs.getString("version")))
                .stream()
                .findFirst()
                .orElse(null);
    }

    private static String address(UUID userId, String version) {
        return "/api/v1/players/" + userId + "/photo?v=" + version;
    }

    // ---------------------------------------------------------------- the photo itself

    /** The photo at an address; 404 {@code photo-not-found} when it was replaced or {@code viewer} may not see it. */
    public byte[] read(UUID viewer, UUID person, String version) {
        String sql = "SELECT p.storage_key FROM profile_photos p WHERE p.user_id = :person AND " + VISIBLE
                + (version == null ? "" : " AND p.version = :version");
        List<String> keys = jdbc.queryForList(
                sql,
                new MapSqlParameterSource()
                        .addValue("person", person)
                        .addValue("viewer", viewer)
                        .addValue("version", version),
                String.class);
        if (keys.isEmpty()) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND, "photo-not-found", "Photo not found", "There is no photo here.");
        }
        return get(keys.getFirst());
    }

    /** A copy of a reported player's photo, kept with the report and sent to the team. */
    public record Reported(String key, byte[] photo) {}

    /**
     * Keeps a copy of the photo this person has now with a report about them. Empty when they have none, or when the
     * storage does not answer: the report goes out anyway.
     */
    public Optional<Reported> copyForReport(UUID reportId, UUID person) {
        try {
            Optional<String> key = key(person);
            if (key.isEmpty()) {
                return Optional.empty();
            }
            byte[] photo = get(key.get());
            String copy = "reports/" + reportId + ".jpg";
            put(copy, photo);
            return Optional.of(new Reported(copy, photo));
        } catch (RuntimeException e) {
            log.error("Could not keep the photo with report {}", reportId, e);
            return Optional.empty();
        }
    }

    // ---------------------------------------------------------------- helpers

    public static ApiException tooLarge() {
        return ProblemHandler.fieldProblem("photo", "Choose a photo of at most 5 MB.");
    }

    private Optional<String> key(UUID userId) {
        return jdbc
                .queryForList(
                        "SELECT storage_key FROM profile_photos WHERE user_id = :id",
                        Map.of("id", userId),
                        String.class)
                .stream()
                .findFirst();
    }

    private void put(String key, byte[] photo) {
        s3.putObject(b -> b.bucket(bucket).key(key).contentType("image/jpeg"), RequestBody.fromBytes(photo));
    }

    private byte[] get(String key) {
        return s3.getObjectAsBytes(b -> b.bucket(bucket).key(key)).asByteArray();
    }

    private void delete(String key) {
        s3.deleteObject(b -> b.bucket(bucket).key(key));
    }

    private static byte[] bytes(MultipartFile file) {
        try (InputStream in = file.getInputStream()) {
            return in.readNBytes((int) MAX_BYTES + 1);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }
}
