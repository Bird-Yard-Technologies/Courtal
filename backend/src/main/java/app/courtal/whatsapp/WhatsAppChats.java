package app.courtal.whatsapp;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Consumer;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Keeps each player's chat in {@code whatsapp_chats}. One message per player is handled at a time, so two quick taps
 * cannot book twice. WhatsAppChats are deleted 30 days after the player's last message.
 */
@Component
class WhatsAppChats {

    static final Duration FORGET_AFTER = Duration.ofDays(30);
    private static final Duration FREELY = Duration.ofHours(24).minusMinutes(5);

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final Clock clock;
    private final ReentrantLock[] locks = new ReentrantLock[64];

    WhatsAppChats(JdbcTemplate jdbc, JsonMapper json, Clock clock) {
        this.jdbc = jdbc;
        this.json = json;
        this.clock = clock;
        for (int i = 0; i < locks.length; i++) {
            locks[i] = new ReentrantLock();
        }
    }

    /** Loads the player's chat (a new one if there is none), lets {@code work} change it, and saves it. */
    void with(String phone, String defaultLanguage, Consumer<Chat> work) {
        ReentrantLock lock = locks[Math.floorMod(phone.hashCode(), locks.length)];
        lock.lock();
        try {
            Chat chat = load(phone).orElseGet(() -> new Chat(phone, defaultLanguage, true));
            work.accept(chat);
            save(chat);
        } finally {
            lock.unlock();
        }
    }

    /** The language a player chose, or {@code null} for someone who never wrote. */
    String languageOf(String phone) {
        List<String> l = jdbc.queryForList("SELECT language FROM whatsapp_chats WHERE phone = ?", String.class, phone);
        return l.isEmpty() ? null : l.getFirst();
    }

    /** When the player last wrote, or {@code null}: Meta takes free messages for 24 hours after it. */
    private Instant lastMessageAt(String phone) {
        List<Timestamp> at =
                jdbc.queryForList("SELECT last_message_at FROM whatsapp_chats WHERE phone = ?", Timestamp.class, phone);
        return at.isEmpty() ? null : at.getFirst().toInstant();
    }

    /** Whether the bot may write to them without a template: Meta's 24 hours, less a little for a message on its way. */
    boolean mayWriteFreely(String phone) {
        Instant last = lastMessageAt(phone);
        return last != null && last.isAfter(clock.instant().minus(FREELY));
    }

    /**
     * The player is about to get a message that answers nothing they wrote. Whatever the bot had asked before it is no
     * longer the last thing said.
     *
     * @param text what it says, or null for one of the approved templates
     * @param booking the booking it is about
     */
    void interrupt(String phone, String text, UUID booking) {
        jdbc.update(
                "UPDATE whatsapp_chats SET interrupted = TRUE, history = history || ?::jsonb, spoken_of = ? WHERE phone = ?",
                json.writeValueAsString(
                        text == null ? List.of() : List.of(java.util.Map.of("player", false, "text", text))),
                booking,
                phone);
    }

    /** Whether this number asked for no reminders (COURTAL-280). */
    boolean remindersOff(String phone) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM whatsapp_reminders_off WHERE phone = ?)", Boolean.class, phone));
    }

    void setReminders(String phone, boolean on) {
        if (on) {
            jdbc.update("DELETE FROM whatsapp_reminders_off WHERE phone = ?", phone);
        } else {
            jdbc.update(
                    "INSERT INTO whatsapp_reminders_off (phone, since) VALUES (?, ?) ON CONFLICT DO NOTHING",
                    phone,
                    Timestamp.from(clock.instant()));
        }
    }

    private java.util.Optional<Chat> load(String phone) {
        List<Chat> found = jdbc.query(
                "SELECT * FROM whatsapp_chats WHERE phone = ?",
                (rs, i) -> {
                    Chat c = new Chat(rs.getString("phone"), rs.getString("language"), false);
                    c.name = rs.getString("name");
                    c.step = Chat.Step.valueOf(rs.getString("step"));
                    c.venueId = rs.getObject("venue_id", UUID.class);
                    c.sportId = rs.getString("sport_id");
                    Date day = rs.getDate("day");
                    c.day = day == null ? null : day.toLocalDate();
                    c.lengthMinutes = (Integer) rs.getObject("length_minutes");
                    Timestamp starts = rs.getTimestamp("starts_at");
                    c.startsAt = starts == null ? null : starts.toInstant();
                    c.page = rs.getInt("page");
                    c.bookingKey = rs.getObject("booking_key", UUID.class);
                    c.toldRon = (Integer) rs.getObject("told_ron");
                    c.toldCourt = rs.getString("told_court");
                    c.pendingCancel = rs.getObject("pending_cancel", UUID.class);
                    Timestamp cancelStart = rs.getTimestamp("pending_cancel_start");
                    c.pendingCancelStart = cancelStart == null ? null : cancelStart.toInstant();
                    c.interrupted = rs.getBoolean("interrupted");
                    c.wantedTime = rs.getString("wanted_time");
                    c.spokenOf = rs.getObject("spoken_of", UUID.class);
                    String listed = rs.getString("listed");
                    c.listed = listed == null ? null : json.readValue(listed, Chat.Listed.class);
                    c.offTopic = rs.getInt("off_topic");
                    Timestamp paused = rs.getTimestamp("paused_until");
                    c.pausedUntil = paused == null ? null : paused.toInstant();
                    String pending = rs.getString("pending_action");
                    c.pending = pending == null ? null : json.readValue(pending, Chat.Pending.class);
                    for (JsonNode turn : json.readTree(rs.getString("history"))) {
                        c.history.add(new LanguageModel.Turn(
                                turn.path("player").asBoolean(),
                                turn.path("text").asString("")));
                    }
                    return c;
                },
                phone);
        return found.stream().findFirst();
    }

    private void save(Chat c) {
        jdbc.update(
                """
                INSERT INTO whatsapp_chats
                  (phone, language, name, step, venue_id, sport_id, day, length_minutes, starts_at, page, booking_key,
                   last_message_at, history, pending_cancel, pending_action, told_ron, told_court,
                   interrupted, listed, wanted_time, pending_cancel_start, spoken_of, off_topic,
                   paused_until)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?::jsonb, ?, ?, ?, ?::jsonb, ?, ?, ?, ?, ?)
                ON CONFLICT (phone) DO UPDATE SET
                  language = EXCLUDED.language, name = EXCLUDED.name, step = EXCLUDED.step,
                  venue_id = EXCLUDED.venue_id, sport_id = EXCLUDED.sport_id, day = EXCLUDED.day,
                  length_minutes = EXCLUDED.length_minutes, starts_at = EXCLUDED.starts_at, page = EXCLUDED.page,
                  booking_key = EXCLUDED.booking_key, last_message_at = EXCLUDED.last_message_at,
                  history = EXCLUDED.history, pending_cancel = EXCLUDED.pending_cancel,
                  pending_action = EXCLUDED.pending_action, told_ron = EXCLUDED.told_ron,
                  told_court = EXCLUDED.told_court, interrupted = EXCLUDED.interrupted,
                  listed = EXCLUDED.listed, wanted_time = EXCLUDED.wanted_time,
                  pending_cancel_start = EXCLUDED.pending_cancel_start, spoken_of = EXCLUDED.spoken_of,
                  off_topic = EXCLUDED.off_topic, paused_until = EXCLUDED.paused_until
                """,
                c.phone,
                c.language,
                c.name,
                c.step.name(),
                c.venueId,
                c.sportId,
                c.day == null ? null : Date.valueOf(c.day),
                c.lengthMinutes,
                c.startsAt == null ? null : Timestamp.from(c.startsAt),
                c.page,
                c.bookingKey,
                Timestamp.from(clock.instant()),
                json.writeValueAsString(c.history.stream()
                        .map(t -> java.util.Map.of("player", t.fromPlayer(), "text", t.text()))
                        .toList()),
                c.pendingCancel,
                c.pending == null ? null : json.writeValueAsString(c.pending),
                c.toldRon,
                c.toldCourt,
                c.interrupted,
                c.listed == null ? null : json.writeValueAsString(c.listed),
                c.wantedTime,
                c.pendingCancelStart == null ? null : Timestamp.from(c.pendingCancelStart),
                c.spokenOf,
                c.offTopic,
                c.pausedUntil == null ? null : Timestamp.from(c.pausedUntil));
    }

    @Scheduled(fixedDelayString = "${courtal.whatsapp.forget-every:1h}")
    void forgetIdleChats() {
        jdbc.update(
                "DELETE FROM whatsapp_chats WHERE last_message_at < ?",
                Timestamp.from(clock.instant().minus(FORGET_AFTER)));
    }
}
