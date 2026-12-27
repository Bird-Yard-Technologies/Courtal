package app.courtal.bugreport;

import app.courtal.api.model.BugAreaDto;
import app.courtal.api.model.BugReportDto;
import app.courtal.api.model.BugReportReceiptDto;
import app.courtal.api.model.BugReportsPageDto;
import app.courtal.api.model.BugSeverityDto;
import app.courtal.api.model.ChatPersonDto;
import app.courtal.auth.RateLimiter;
import app.courtal.common.PageCursor;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.mail.Email;
import app.courtal.common.mail.EmailSender;
import app.courtal.common.storage.StorageProperties;
import app.courtal.common.text.Initials;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;

/**
 * Bug reports: anyone signed in can send one, with an optional screenshot kept in object storage; the team (the
 * {@code TEAM_EMAILS} setting) lists them and gets an email for each "Blocks me" report.
 */
@Service
public class BugReports {

    static final long MAX_SCREENSHOT_BYTES = 5L * 1024 * 1024;
    static final int REPORTS_PER_HOUR = 10;

    private static final Logger log = LoggerFactory.getLogger(BugReports.class);

    /** What a stored image is, judged by its first bytes, never by its name or declared type. */
    enum ImageType {
        PNG("image/png", "png"),
        JPEG("image/jpeg", "jpg"),
        WEBP("image/webp", "webp");

        final String mediaType;
        final String extension;

        ImageType(String mediaType, String extension) {
            this.mediaType = mediaType;
            this.extension = extension;
        }

        static ImageType of(byte[] b) {
            if (b.length >= 8
                    && (b[0] & 0xFF) == 0x89
                    && b[1] == 'P'
                    && b[2] == 'N'
                    && b[3] == 'G'
                    && b[4] == 0x0D
                    && b[5] == 0x0A
                    && b[6] == 0x1A
                    && b[7] == 0x0A) {
                return PNG;
            }
            if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
                return JPEG;
            }
            if (b.length >= 12
                    && b[0] == 'R'
                    && b[1] == 'I'
                    && b[2] == 'F'
                    && b[3] == 'F'
                    && b[8] == 'W'
                    && b[9] == 'E'
                    && b[10] == 'B'
                    && b[11] == 'P') {
                return WEBP;
            }
            return null;
        }
    }

    /** One report's form fields, as sent. */
    public record Form(
            BugAreaDto area,
            String text,
            BugSeverityDto severity,
            String screen,
            String device,
            String os,
            String browser,
            String appVersion) {}

    private final NamedParameterJdbcTemplate jdbc;
    private final S3Client s3;
    private final String bucket;
    private final EmailSender mail;
    private final RateLimiter limiter;
    private final Clock clock;
    private final Set<String> team;

    BugReports(
            NamedParameterJdbcTemplate jdbc,
            S3Client s3,
            StorageProperties storage,
            EmailSender mail,
            RateLimiter limiter,
            Clock clock,
            @Value("${courtal.team.emails:}") String teamEmails) {
        this.jdbc = jdbc;
        this.s3 = s3;
        this.bucket = storage.bucket();
        this.mail = mail;
        this.limiter = limiter;
        this.clock = clock;
        this.team = Arrays.stream(teamEmails.split(","))
                .map(e -> e.strip().toLowerCase(Locale.ROOT))
                .filter(e -> !e.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
    }

    /** Checks and stores a report and its screenshot; emails the team about "Blocks me" reports. */
    public BugReportReceiptDto send(UUID me, Form form, MultipartFile screenshot) {
        String text = form.text() == null ? "" : form.text().strip();
        if (text.isEmpty()) {
            throw ProblemHandler.fieldProblem("text", "Say what happened.");
        }
        byte[] image = null;
        ImageType type = null;
        if (screenshot != null && !screenshot.isEmpty()) {
            if (screenshot.getSize() > MAX_SCREENSHOT_BYTES) {
                throw ProblemHandler.fieldProblem("screenshot", "Keep the screenshot under 5 MB.");
            }
            image = bytes(screenshot);
            type = ImageType.of(image);
            if (type == null) {
                throw ProblemHandler.fieldProblem("screenshot", "Send a PNG, JPEG or WebP image.");
            }
        }
        limiter.hit("bug-report:" + me, REPORTS_PER_HOUR, Duration.ofHours(1));

        UUID id = UUID.randomUUID();
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        String key = null;
        if (image != null) {
            key = "bug-reports/" + id + "." + type.extension;
            String objectKey = key;
            String mediaType = type.mediaType;
            s3.putObject(b -> b.bucket(bucket).key(objectKey).contentType(mediaType), RequestBody.fromBytes(image));
        }
        jdbc.update(
                """
                INSERT INTO bug_reports (id, user_id, area, text, severity, screen, device, os, browser, app_version,
                                         screenshot_key, screenshot_type, created_at)
                VALUES (:id, :me, :area, :text, :severity, :screen, :device, :os, :browser, :appVersion,
                        :key, :type, :now)
                """,
                new MapSqlParameterSource()
                        .addValue("id", id)
                        .addValue("me", me)
                        .addValue("area", form.area().getValue())
                        .addValue("text", text)
                        .addValue("severity", form.severity().getValue())
                        .addValue("screen", blankToNull(form.screen()))
                        .addValue("device", blankToNull(form.device()))
                        .addValue("os", blankToNull(form.os()))
                        .addValue("browser", blankToNull(form.browser()))
                        .addValue("appVersion", blankToNull(form.appVersion()))
                        .addValue("key", key)
                        .addValue("type", type == null ? null : type.mediaType)
                        .addValue("now", Timestamp.from(now)));
        if (form.severity() == BugSeverityDto.BLOCKS) {
            tellTheTeam(id, me, form, text, image != null);
        }
        return new BugReportReceiptDto(id, now.atOffset(ZoneOffset.UTC));
    }

    public BugReportsPageDto list(UUID me, BugSeverityDto severity, String cursor, int limit) {
        requireTeam(me);
        PageCursor after = PageCursor.decode(cursor);
        MapSqlParameterSource p = new MapSqlParameterSource().addValue("limit", limit + 1);
        String sql = "SELECT r.*, u.first_name FROM bug_reports r LEFT JOIN users u ON u.id = r.user_id WHERE true";
        if (severity != null) {
            sql += " AND r.severity = :severity";
            p.addValue("severity", severity.getValue());
        }
        if (after != null) {
            sql += " AND (r.created_at, r.id) < (:afterAt, :afterId)";
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        sql += " ORDER BY r.created_at DESC, r.id DESC LIMIT :limit";
        List<BugReportDto> rows = jdbc.query(sql, p, (rs, i) -> {
            UUID userId = rs.getObject("user_id", UUID.class);
            String first = rs.getString("first_name");
            return new BugReportDto(
                    rs.getObject("id", UUID.class),
                    BugAreaDto.fromValue(rs.getString("area")),
                    rs.getString("text"),
                    BugSeverityDto.fromValue(rs.getString("severity")),
                    rs.getString("screen"),
                    rs.getString("device"),
                    rs.getString("os"),
                    rs.getString("browser"),
                    rs.getString("app_version"),
                    rs.getString("screenshot_key") != null,
                    userId == null || first == null
                            ? null
                            : new ChatPersonDto(
                                    userId, first, Initials.of(first), null),
                    rs.getTimestamp("created_at").toInstant().atOffset(ZoneOffset.UTC));
        });
        boolean more = rows.size() > limit;
        List<BugReportDto> page = more ? rows.subList(0, limit) : rows;
        String next = more
                ? new PageCursor(
                                page.getLast().getCreatedAt().toInstant(),
                                page.getLast().getId())
                        .encode()
                : null;
        return new BugReportsPageDto(page, next);
    }

    /** A report's screenshot: its bytes and media type. */
    public record Screenshot(byte[] bytes, String mediaType) {}

    public Screenshot screenshot(UUID me, UUID reportId) {
        requireTeam(me);
        record Stored(String key, String type) {}
        Stored stored = jdbc
                .query(
                        "SELECT screenshot_key, screenshot_type FROM bug_reports WHERE id = :id"
                                + " AND screenshot_key IS NOT NULL",
                        Map.of("id", reportId),
                        (rs, i) -> new Stored(rs.getString("screenshot_key"), rs.getString("screenshot_type")))
                .stream()
                .findFirst()
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND, "not-found", "Not found", "This report has no screenshot."));
        byte[] bytes =
                s3.getObjectAsBytes(b -> b.bucket(bucket).key(stored.key())).asByteArray();
        return new Screenshot(bytes, stored.type());
    }

    private void requireTeam(UUID me) {
        List<String> email =
                jdbc.queryForList("SELECT email FROM users WHERE id = :id", Map.of("id", me), String.class);
        if (email.isEmpty() || !team.contains(email.getFirst())) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN, "forbidden", "Forbidden", "Only the Courtal team can see bug reports.");
        }
    }

    /** Emails each team member. A failure is logged: the report is already saved. */
    private void tellTheTeam(UUID id, UUID me, Form form, String text, boolean screenshot) {
        List<String> names =
                jdbc.queryForList("SELECT first_name FROM users WHERE id = :id", Map.of("id", me), String.class);
        String body = String.join(
                "\n",
                "A bug report marked \"Blocks me\".",
                "",
                text,
                "",
                "Where: " + form.area().getValue() + (form.screen() == null ? "" : " (" + form.screen() + ")"),
                "From: " + (names.isEmpty() ? "?" : names.getFirst()),
                "Device: " + orDash(form.device()) + ", " + orDash(form.os()) + ", " + orDash(form.browser()),
                "App version: " + orDash(form.appVersion()),
                "Screenshot: " + (screenshot ? "yes" : "no"),
                "Report: " + id);
        for (String to : team) {
            try {
                mail.send(new Email(to, "Bug report, blocks me: " + form.area().getValue(), body));
            } catch (RuntimeException ex) {
                log.error("Could not email {} about bug report {}", to, id, ex);
            }
        }
    }

    private static byte[] bytes(MultipartFile file) {
        try (InputStream in = file.getInputStream()) {
            return in.readNBytes((int) MAX_SCREENSHOT_BYTES + 1);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    private static String orDash(String s) {
        return s == null || s.isBlank() ? "-" : s.strip();
    }
}
