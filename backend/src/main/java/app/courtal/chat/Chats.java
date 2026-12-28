package app.courtal.chat;

import app.courtal.api.model.ChatDto;
import app.courtal.api.model.ChatMessageDto;
import app.courtal.api.model.ChatMessagesPageDto;
import app.courtal.api.model.ChatPersonDto;
import app.courtal.api.model.ChatSummaryDto;
import app.courtal.api.model.ChatSystemKeyDto;
import app.courtal.api.model.ChatsPageDto;
import app.courtal.auth.RateLimiter;
import app.courtal.common.PageCursor;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.common.text.Initials;
import app.courtal.photo.ProfilePhotos;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The group chat: the inbox, a chat's header and history, sending and marking read. Only members see a chat; to
 * everyone else it does not exist. Messages are plain text.
 */
@Service
public class Chats {

    static final int MAX_LENGTH = 1000;

    /** Whether a chat is read-only now: closed by the job, or its game is over or cancelled before the job ran. */
    private static final String READ_ONLY = "(c.closed_at IS NOT NULL OR g.status <> 'scheduled'"
            + " OR g.starts_at + make_interval(mins => g.length_minutes) <= :now)";

    private static final String UNREAD = "EXISTS (SELECT 1 FROM chat_messages um WHERE um.chat_id = c.id"
            + " AND um.sent_at > cm.last_read_at AND um.user_id IS DISTINCT FROM cm.user_id)";

    /** A message with its sender's first name and, for "left" and "joined", the first name of who it is about. */
    private static final String MESSAGE_COLUMNS = "m.id, m.chat_id, m.user_id, m.kind, m.system_key, m.text, m.sent_at,"
            + " u.first_name, m.about_user_id, a.first_name AS about_first_name";

    private static final String MESSAGE_TABLES =
            "chat_messages m LEFT JOIN users u ON u.id = m.user_id" + " LEFT JOIN users a ON a.id = m.about_user_id";

    private final NamedParameterJdbcTemplate jdbc;
    private final ApplicationEventPublisher events;
    private final RateLimiter limiter;
    private final Clock clock;
    private final ProfilePhotos photos;
    private final int sendLimit;
    private final Duration sendWindow;

    Chats(
            NamedParameterJdbcTemplate jdbc,
            ApplicationEventPublisher events,
            RateLimiter limiter,
            Clock clock,
            ProfilePhotos photos,
            @Value("${courtal.chat.send-limit:30}") int sendLimit,
            @Value("${courtal.chat.send-window:1m}") Duration sendWindow) {
        this.jdbc = jdbc;
        this.events = events;
        this.limiter = limiter;
        this.clock = clock;
        this.photos = photos;
        this.sendLimit = sendLimit;
        this.sendWindow = sendWindow;
    }

    // ---------------------------------------------------------------- reading

    @Transactional(readOnly = true)
    public ChatsPageDto inbox(UUID me, String cursor, int limit) {
        PageCursor after = PageCursor.decode(cursor);
        Language lang = language(me);
        MapSqlParameterSource p = params(me).addValue("limit", limit + 1);
        String sql = "SELECT c.id, c.game_id, c.last_activity_at, g.sport_id, g.starts_at, f.title_en, f.title_ro, "
                + READ_ONLY + " AS read_only, " + UNREAD + " AS unread"
                + " FROM chat_members cm JOIN chats c ON c.id = cm.chat_id JOIN games g ON g.id = c.game_id"
                + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                + " WHERE cm.user_id = :me";
        if (after != null) {
            sql += " AND (c.last_activity_at, c.id) < (:afterAt, :afterId)";
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        sql += " ORDER BY c.last_activity_at DESC, c.id DESC LIMIT :limit";
        record Row(ChatSummaryDto dto, Instant activity) {}
        List<Row> rows = jdbc.query(
                sql,
                p,
                (rs, i) -> new Row(
                        new ChatSummaryDto(
                                rs.getObject("id", UUID.class),
                                rs.getObject("game_id", UUID.class),
                                title(rs, lang),
                                rs.getString("sport_id"),
                                time(rs, "starts_at"),
                                null,
                                rs.getBoolean("unread"),
                                rs.getBoolean("read_only")),
                        rs.getTimestamp("last_activity_at").toInstant()));
        boolean more = rows.size() > limit;
        List<Row> page = more ? rows.subList(0, limit) : rows;
        Map<UUID, ChatMessageDto> last =
                lastMessages(me, page.stream().map(r -> r.dto().getId()).toList(), lang);
        page.forEach(r -> r.dto().setLastMessage(last.get(r.dto().getId())));
        Integer unread = jdbc.queryForObject(
                "SELECT count(*) FROM chat_members cm JOIN chats c ON c.id = cm.chat_id WHERE cm.user_id = :me AND "
                        + UNREAD,
                params(me),
                Integer.class);
        String next = more
                ? new PageCursor(page.getLast().activity(), page.getLast().dto().getId()).encode()
                : null;
        return new ChatsPageDto(page.stream().map(Row::dto).toList(), next, unread);
    }

    @Transactional(readOnly = true)
    public ChatDto chat(UUID me, UUID chatId) {
        return header(me, "c.id = :chat", Map.of("chat", chatId));
    }

    @Transactional(readOnly = true)
    public ChatDto gameChat(UUID me, UUID gameId) {
        return header(me, "c.game_id = :game", Map.of("game", gameId));
    }

    @Transactional(readOnly = true)
    public ChatMessagesPageDto messages(UUID me, UUID chatId, String cursor, int limit) {
        requireMember(me, chatId);
        PageCursor after = PageCursor.decode(cursor);
        Language lang = language(me);
        MapSqlParameterSource p =
                new MapSqlParameterSource().addValue("chat", chatId).addValue("limit", limit + 1);
        String sql = "SELECT " + MESSAGE_COLUMNS + " FROM " + MESSAGE_TABLES + " WHERE m.chat_id = :chat";
        if (after != null) {
            sql += " AND (m.sent_at, m.id) < (:afterAt, :afterId)";
            p.addValue("afterAt", Timestamp.from(after.at())).addValue("afterId", after.id());
        }
        sql += " ORDER BY m.sent_at DESC, m.id DESC LIMIT :limit";
        List<ChatMessageDto> rows = jdbc.query(sql, p, (rs, i) -> message(rs, lang));
        boolean more = rows.size() > limit;
        List<ChatMessageDto> page = more ? rows.subList(0, limit) : rows;
        addPhotos(me, page);
        String next = more
                ? new PageCursor(
                                page.getLast().getSentAt().toInstant(),
                                page.getLast().getId())
                        .encode()
                : null;
        return new ChatMessagesPageDto(page, next);
    }

    // ---------------------------------------------------------------- writing

    /**
     * Sends a message: trimmed, plain text, at most {@value #MAX_LENGTH} characters. The chat must still be open.
     * Everyone connected to the chat gets it once the message is saved. Sent again with the same {@code key}, because
     * the answer was lost, it is the message already there (COURTAL-420).
     */
    @Transactional
    public ChatMessageDto send(UUID me, UUID chatId, String raw, UUID key) {
        String text = clean(raw);
        if (text.isEmpty()) {
            throw ProblemHandler.fieldProblem("text", "Write a message.");
        }
        if (text.length() > MAX_LENGTH) {
            throw ProblemHandler.fieldProblem("text", "Keep it under " + MAX_LENGTH + " characters.");
        }
        // Lock the chat row: messages of one chat are written one at a time, so closing cannot slip in between.
        record Target(UUID gameId, boolean readOnly) {}
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        Target target = jdbc
                .query(
                        "SELECT c.game_id, " + READ_ONLY + " AS read_only FROM chats c"
                                + " JOIN chat_members cm ON cm.chat_id = c.id AND cm.user_id = :me"
                                + " JOIN games g ON g.id = c.game_id WHERE c.id = :chat FOR UPDATE OF c",
                        new MapSqlParameterSource()
                                .addValue("me", me)
                                .addValue("chat", chatId)
                                .addValue("now", Timestamp.from(now)),
                        (rs, i) -> new Target(rs.getObject("game_id", UUID.class), rs.getBoolean("read_only")))
                .stream()
                .findFirst()
                .orElseThrow(Chats::notFound);
        String firstName =
                jdbc.queryForObject("SELECT first_name FROM users WHERE id = :me", Map.of("me", me), String.class);
        if (key != null) {
            Optional<ChatMessageDto> sent = jdbc
                    .query(
                            "SELECT id, text, sent_at FROM chat_messages"
                                    + " WHERE chat_id = :chat AND user_id = :me AND request_key = :key",
                            Map.of("chat", chatId, "me", me, "key", key),
                            (rs, i) -> mine(
                                    rs.getObject("id", UUID.class),
                                    chatId,
                                    target.gameId(),
                                    me,
                                    firstName,
                                    rs.getString("text"),
                                    rs.getTimestamp("sent_at").toInstant()))
                    .stream()
                    .findFirst();
            if (sent.isPresent()) {
                return sent.get();
            }
        }
        if (target.readOnly()) {
            throw new ApiException(
                    HttpStatus.CONFLICT, "chat-closed", "Chat closed", "This chat has closed. You can still read it.");
        }
        limiter.hit("chat-send:" + me, sendLimit, sendWindow);

        UUID id = UUID.randomUUID();
        MapSqlParameterSource p = new MapSqlParameterSource(
                        Map.of("id", id, "chat", chatId, "me", me, "text", text, "now", Timestamp.from(now)))
                .addValue("key", key, Types.OTHER);
        jdbc.update(
                "INSERT INTO chat_messages (id, chat_id, user_id, kind, text, sent_at, request_key)"
                        + " VALUES (:id, :chat, :me, 'text', :text, :now, :key)",
                p);
        jdbc.update("UPDATE chats SET last_activity_at = :now WHERE id = :chat", p);
        jdbc.update("UPDATE chat_members SET last_read_at = :now WHERE chat_id = :chat AND user_id = :me", p);

        ChatMessageDto message = mine(id, chatId, target.gameId(), me, firstName, text, now);
        events.publishEvent(new ChatEvents.MessageSent(chatId, target.gameId(), me, message));
        return message;
    }

    private ChatMessageDto mine(
            UUID id, UUID chatId, UUID gameId, UUID me, String firstName, String text, Instant sentAt) {
        ChatMessageDto message = new ChatMessageDto(
                id,
                chatId,
                ChatMessageDto.KindEnum.TEXT,
                null,
                person(me, firstName, Language.en),
                text,
                sentAt.atOffset(ZoneOffset.UTC));
        // Everyone in the game gets this same message live, and everyone in the game may see my photo.
        message.getSender().setAvatarUrl(photos.addressForGame(gameId, me));
        return message;
    }

    /** Marks everything in the chat read, and its "new message" notifications too. Works on read-only chats. */
    @Transactional
    public void markRead(UUID me, UUID chatId) {
        Timestamp now = Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MICROS));
        Map<String, Object> p = Map.of("me", me, "chat", chatId, "now", now);
        int updated = jdbc.update(
                "UPDATE chat_members SET last_read_at = greatest(last_read_at, :now)"
                        + " WHERE chat_id = :chat AND user_id = :me",
                p);
        if (updated == 0) {
            throw notFound();
        }
        jdbc.update(
                "UPDATE notifications SET read_at = :now WHERE user_id = :me AND chat_id = :chat"
                        + " AND type = 'chat_message' AND read_at IS NULL",
                p);
    }

    /** Whether this person is in this chat; the live connection asks on every subscription. */
    @Transactional(readOnly = true)
    public boolean isMember(UUID userId, UUID chatId) {
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM chat_members WHERE chat_id = :chat AND user_id = :me",
                Map.of("chat", chatId, "me", userId),
                Integer.class);
        return n != null && n > 0;
    }

    // ---------------------------------------------------------------- helpers

    private ChatDto header(UUID me, String where, Map<String, Object> key) {
        Language lang = language(me);
        MapSqlParameterSource p = params(me).addValues(key);
        return jdbc
                .query(
                        "SELECT c.id, c.game_id, c.closed_at, g.sport_id, g.starts_at, g.length_minutes,"
                                + " g.organiser_id, f.title_en, f.title_ro, "
                                + READ_ONLY + " AS read_only, " + UNREAD + " AS unread,"
                                + " (SELECT count(*) FROM memberships pm WHERE pm.game_id = g.id"
                                + "  AND pm.status = 'accepted') AS players"
                                + " FROM chats c JOIN chat_members cm ON cm.chat_id = c.id AND cm.user_id = :me"
                                + " JOIN games g ON g.id = c.game_id"
                                + " JOIN formats f ON f.sport_id = g.sport_id AND f.id = g.format_id"
                                + " WHERE " + where,
                        p,
                        (rs, i) -> {
                            OffsetDateTime startsAt = time(rs, "starts_at");
                            OffsetDateTime closesAt = Optional.ofNullable(time(rs, "closed_at"))
                                    .orElse(
                                            startsAt == null
                                                    ? null
                                                    : startsAt.plusMinutes(rs.getInt("length_minutes")));
                            return new ChatDto(
                                    rs.getObject("id", UUID.class),
                                    rs.getObject("game_id", UUID.class),
                                    title(rs, lang),
                                    rs.getString("sport_id"),
                                    startsAt,
                                    rs.getInt("players"),
                                    me.equals(rs.getObject("organiser_id", UUID.class)),
                                    rs.getBoolean("read_only"),
                                    closesAt,
                                    rs.getBoolean("unread"));
                        })
                .stream()
                .findFirst()
                .orElseThrow(Chats::notFound);
    }

    private Map<UUID, ChatMessageDto> lastMessages(UUID me, Collection<UUID> chatIds, Language lang) {
        Map<UUID, ChatMessageDto> last = new HashMap<>();
        if (chatIds.isEmpty()) {
            return last;
        }
        jdbc.query(
                "SELECT DISTINCT ON (m.chat_id) " + MESSAGE_COLUMNS + " FROM " + MESSAGE_TABLES
                        + " WHERE m.chat_id IN (:chats) ORDER BY m.chat_id, m.sent_at DESC, m.id DESC",
                Map.of("chats", chatIds),
                rs -> {
                    ChatMessageDto m = message(rs, lang);
                    last.put(m.getChatId(), m);
                });
        addPhotos(me, last.values());
        return last;
    }

    /** Adds the photos {@code me} may see of the people who wrote these messages, or whom they are about. */
    private void addPhotos(UUID me, Collection<ChatMessageDto> messages) {
        List<ChatPersonDto> people = messages.stream()
                .flatMap(m -> Stream.of(Optional.ofNullable(m.getSender()), Optional.ofNullable(m.getAbout())))
                .flatMap(Optional::stream)
                .filter(p -> p.getUserId() != null)
                .toList();
        Map<UUID, String> found = photos.addresses(
                me, people.stream().map(ChatPersonDto::getUserId).distinct().toList());
        people.forEach(p -> p.setAvatarUrl(found.get(p.getUserId())));
    }

    private void requireMember(UUID me, UUID chatId) {
        if (!isMember(me, chatId)) {
            throw notFound();
        }
    }

    private static ChatMessageDto message(ResultSet rs, Language lang) throws SQLException {
        boolean system = "system".equals(rs.getString("kind"));
        ChatSystemKeyDto key = system ? ChatSystemKeyDto.fromValue(rs.getString("system_key")) : null;
        ChatMessageDto message = new ChatMessageDto(
                rs.getObject("id", UUID.class),
                rs.getObject("chat_id", UUID.class),
                system ? ChatMessageDto.KindEnum.SYSTEM : ChatMessageDto.KindEnum.TEXT,
                key,
                system ? null : person(rs.getObject("user_id", UUID.class), rs.getString("first_name"), lang),
                rs.getString("text"),
                time(rs, "sent_at"));
        if (isAboutSomeone(key)) {
            message.setAbout(person(rs.getObject("about_user_id", UUID.class), rs.getString("about_first_name"), lang));
        }
        return message;
    }

    /** "Vlad left" and "Vlad joined" name a player ({@code about}); other messages leave it out. */
    static boolean isAboutSomeone(ChatSystemKeyDto key) {
        return key == ChatSystemKeyDto.PLAYER_LEFT || key == ChatSystemKeyDto.PLAYER_JOINED;
    }

    /** First name only (privacy). A deleted account shows as "Former player", as in games. */
    static ChatPersonDto person(UUID userId, String firstName, Language lang) {
        if (userId == null || firstName == null || firstName.isBlank()) {
            return new ChatPersonDto(null, lang == Language.ro ? "Fost jucător" : "Former player", "F", null);
        }
        return new ChatPersonDto(
                userId,
                firstName,
                Initials.of(firstName),
                null); // avatarUrl: set by the caller, for the person reading
    }

    /**
     * Trims, keeps line breaks and tabs and drops other control characters. The text is stored and returned as typed:
     * clients show it as text, never as HTML.
     */
    static String clean(String raw) {
        if (raw == null) {
            return "";
        }
        StringBuilder b = new StringBuilder(raw.length());
        raw.replace("\r\n", "\n").codePoints().forEach(cp -> {
            if (cp == '\n' || cp == '\t' || !Character.isISOControl(cp)) {
                b.appendCodePoint(cp);
            }
        });
        return b.toString().strip();
    }

    private String title(ResultSet rs, Language lang) throws SQLException {
        return lang == Language.ro ? rs.getString("title_ro") : rs.getString("title_en");
    }

    /** The screen's language, or else the account's. */
    private Language language(UUID me) {
        return RequestLanguage.or(() -> {
            List<String> found =
                    jdbc.queryForList("SELECT language FROM users WHERE id = :id", Map.of("id", me), String.class);
            return found.isEmpty() ? Language.en : Language.valueOf(found.getFirst());
        });
    }

    private MapSqlParameterSource params(UUID me) {
        return new MapSqlParameterSource()
                .addValue("me", me)
                .addValue("now", Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MICROS)));
    }

    private static OffsetDateTime time(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toInstant().atOffset(ZoneOffset.UTC);
    }

    static ApiException notFound() {
        return new ApiException(
                HttpStatus.NOT_FOUND,
                "chat-not-found",
                "Chat not found",
                "This chat does not exist or you are not in its game.");
    }
}
