package app.courtal.safety;

import app.courtal.api.model.ReportInputDto;
import app.courtal.api.model.ReportReceiptDto;
import app.courtal.auth.RateLimiter;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.mail.Email;
import app.courtal.common.mail.EmailSender;
import app.courtal.game.Game;
import app.courtal.game.RosterService;
import app.courtal.photo.ProfilePhotos;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * "Report" on a player's sheet, on a chat message and on a game's notes (COURTAL-213). Each report is stored and
 * emailed to the team (the {@code TEAM_EMAILS} setting), the way "Blocks me" bug reports are, with the photo the player
 * has at that moment (COURTAL-205). The reported player is not told, and no response ever shows who reported whom: the
 * only answer is the receipt, to the reporter.
 */
@Service
public class Reports {

    static final int REPORTS_PER_HOUR = 10;

    private static final Logger log = LoggerFactory.getLogger(Reports.class);

    private final NamedParameterJdbcTemplate jdbc;
    private final EmailSender mail;
    private final RateLimiter limiter;
    private final Team team;
    private final Clock clock;
    private final ProfilePhotos photos;
    private final RosterService roster;

    Reports(
            NamedParameterJdbcTemplate jdbc,
            EmailSender mail,
            RateLimiter limiter,
            Team team,
            Clock clock,
            ProfilePhotos photos,
            RosterService roster) {
        this.jdbc = jdbc;
        this.mail = mail;
        this.limiter = limiter;
        this.team = team;
        this.clock = clock;
        this.photos = photos;
        this.roster = roster;
    }

    /** The chat message reported: its sender and text. */
    private record Message(UUID senderId, String text) {}

    /** Stores the report, then emails the team; one insert, so no transaction is held while the mail goes out. */
    public ReportReceiptDto send(UUID me, ReportInputDto input) {
        long subjects = Stream.of(input.getUserId(), input.getMessageId(), input.getGameId())
                .filter(Objects::nonNull)
                .count();
        if (subjects != 1) {
            String field = input.getGameId() != null ? "gameId" : input.getMessageId() != null ? "messageId" : "userId";
            throw ProblemHandler.fieldProblem(field, "Report either a player, a message or a game's notes.");
        }
        if (me.equals(input.getUserId())) {
            throw ProblemHandler.fieldProblem("userId", "You cannot report yourself.");
        }
        String text = input.getText() == null || input.getText().isBlank()
                ? null
                : input.getText().strip();
        limiter.hit("report:" + me, REPORTS_PER_HOUR, Duration.ofHours(1));

        UUID reported;
        Message message = null;
        Game game = null;
        if (input.getMessageId() != null) {
            message = message(me, input.getMessageId());
            if (me.equals(message.senderId())) {
                throw ProblemHandler.fieldProblem("messageId", "You cannot report your own message.");
            }
            reported = message.senderId();
        } else if (input.getGameId() != null) {
            game = gameWithNotes(me, input.getGameId());
            if (me.equals(game.getOrganiserId())) {
                throw ProblemHandler.fieldProblem("gameId", "You cannot report your own notes.");
            }
            reported = game.getOrganiserId();
        } else {
            reported = input.getUserId();
            if (firstName(reported) == null) {
                throw Blocks.playerNotFound();
            }
        }

        UUID id = UUID.randomUUID();
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        ProfilePhotos.Reported photo = photos.copyForReport(id, reported).orElse(null);
        jdbc.update(
                """
                INSERT INTO reports (id, reporter_id, reported_id, message_id, message_text, notes_game_id,
                                     notes_text, photo_key, reason, text, created_at)
                VALUES (:id, :me, :reported, :message, :messageText, :notesGame, :notes, :photo, :reason, :text, :now)
                """,
                new MapSqlParameterSource()
                        .addValue("id", id)
                        .addValue("me", me)
                        .addValue("reported", reported)
                        .addValue("message", input.getMessageId())
                        .addValue("messageText", message == null ? null : message.text())
                        .addValue("notesGame", input.getGameId())
                        .addValue("notes", game == null ? null : game.getNotes())
                        .addValue("photo", photo == null ? null : photo.key())
                        .addValue("reason", input.getReason().getValue())
                        .addValue("text", text)
                        .addValue("now", Timestamp.from(now)));
        tellTheTeam(id, me, reported, input, message, game, text, photo);
        return new ReportReceiptDto(id, now.atOffset(ZoneOffset.UTC));
    }

    /**
     * A text message in a chat I am a member of. Anything else, including a system message and a message whose sender
     * deleted their account, is {@code message-not-found}: there is nobody to report.
     */
    private Message message(UUID me, UUID messageId) {
        List<Message> found = jdbc.query(
                """
                SELECT m.user_id, m.text FROM chat_messages m
                JOIN chat_members cm ON cm.chat_id = m.chat_id AND cm.user_id = :me
                WHERE m.id = :id AND m.kind = 'text' AND m.user_id IS NOT NULL
                """,
                Map.of("me", me, "id", messageId),
                (rs, i) -> new Message(rs.getObject("user_id", UUID.class), rs.getString("text")));
        if (found.isEmpty()) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND,
                    "message-not-found",
                    "Message not found",
                    "This message is not in any of your chats.");
        }
        return found.getFirst();
    }

    /**
     * A game whose sheet I can see, with notes to report. Anything else, including a game whose organiser deleted
     * their account, is {@code game-not-found}.
     */
    private Game gameWithNotes(UUID me, UUID gameId) {
        Game game = roster.visible(me, gameId);
        if (game.getNotes() == null || game.getOrganiserId() == null) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND, "game-not-found", "Game not found", "This game has no notes to report.");
        }
        return game;
    }

    private String firstName(UUID userId) {
        List<String> names =
                jdbc.queryForList("SELECT first_name FROM users WHERE id = :id", Map.of("id", userId), String.class);
        return names.isEmpty() ? null : names.getFirst();
    }

    /** Emails each team member. A failure is logged: the report is already saved. */
    private void tellTheTeam(
            UUID id,
            UUID me,
            UUID reported,
            ReportInputDto input,
            Message message,
            Game game,
            String text,
            ProfilePhotos.Reported photo) {
        String reason = input.getReason().getValue();
        List<String> lines = new ArrayList<>();
        lines.add(
                message != null
                        ? "A report about a chat message."
                        : game != null ? "A report about the notes of a game." : "A report about a player.");
        lines.add("");
        lines.add("Reason: " + reason);
        lines.add("In their words: " + (text == null ? "-" : text));
        if (message != null) {
            lines.add("Message: " + message.text());
            lines.add("Message id: " + input.getMessageId());
        }
        if (game != null) {
            lines.add("Notes: " + game.getNotes());
            lines.add("Game id: " + game.getId());
        }
        lines.add("Reported: " + firstName(reported) + " (" + reported + ")");
        lines.add("Photo: " + (photo == null ? "none" : "attached"));
        lines.add("From: " + firstName(me) + " (" + me + ")");
        lines.add("Report: " + id);
        String body = String.join("\n", lines);
        String subject =
                (message != null ? "Report, chat message: " : game != null ? "Report, notes: " : "Report, player: ")
                        + reason;
        Email.Attachment attachment =
                photo == null ? null : new Email.Attachment("photo.jpg", "image/jpeg", photo.photo());
        for (String to : team.emails()) {
            try {
                mail.send(new Email(to, subject, body, attachment));
            } catch (RuntimeException ex) {
                log.error("Could not email {} about report {}", to, id, ex);
            }
        }
    }
}
