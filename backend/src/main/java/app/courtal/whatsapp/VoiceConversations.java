package app.courtal.whatsapp;

import app.courtal.ai.AiBudget;
import app.courtal.ai.AiBudget.Left;
import app.courtal.ai.AiPerson;
import app.courtal.ai.VoicePrices;
import app.courtal.management.PlayerBookings;
import app.courtal.safety.Team;
import app.courtal.whatsapp.VoiceConversation.Ended;
import jakarta.annotation.PreDestroy;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Who talks to the assistant in the app now (COURTAL-305): one conversation per player, within their limits. */
@Component
class VoiceConversations {

    private static final Logger log = LoggerFactory.getLogger(VoiceConversations.class);

    /** What a player has left. {@code limit}: {@code week}, {@code month} or {@code everyone}; {@code null} when none. */
    record Allowance(boolean available, int secondsLeft, String limit, LocalDate resumesOn) {}

    record Started(UUID id, String answer, int secondsLeft) {}

    record State(UUID id, Instant endedAt, String endedBecause) {}

    private final VoiceLine line;
    private final AssistantTools tools;
    private final LanguageModel model;
    private final Texts texts;
    private final AiBudget budget;
    private final VoicePrices prices;
    private final PlayerBookings players;
    private final Team team;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final JsonMapper json;
    private final String forWhom;
    /** By player. */
    private final Map<UUID, VoiceConversation> active = new ConcurrentHashMap<>();

    VoiceConversations(
            VoiceLine line,
            LanguageModel model,
            InAppCalendar calendar,
            GameTools games,
            Texts texts,
            AiBudget budget,
            VoicePrices prices,
            PlayerBookings players,
            Team team,
            JdbcTemplate jdbc,
            Clock clock,
            JsonMapper json,
            @Value("${courtal.voice.for:off}") String forWhom) {
        this.line = line;
        this.model = model;
        this.tools = new AssistantTools(calendar, texts, clock, json, games);
        this.texts = texts;
        this.budget = budget;
        this.prices = prices;
        this.players = players;
        this.team = team;
        this.jdbc = jdbc;
        this.clock = clock;
        this.json = json;
        this.forWhom = forWhom.trim();
    }

    /** Whether this account has the assistant, and for how long. */
    Allowance allowance(UUID userId) {
        boolean available = line.on() && ("everyone".equals(forWhom) || "team".equals(forWhom) && team.has(userId));
        if (!available) {
            return new Allowance(false, 0, null, null);
        }
        AiPerson person = AiPerson.ofUser(userId);
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        Left left = budget.check(person);
        if (left == Left.SPENT) {
            return new Allowance(true, 0, "month", budget.nextMonth());
        }
        if (left == Left.ALL_SPENT_TODAY) {
            return new Allowance(true, 0, "everyone", today.plusDays(1));
        }
        int seconds = budget.voiceSecondsLeft(person);
        return seconds > 0
                ? new Allowance(true, seconds, null, null)
                : new Allowance(true, 0, "week", today.with(TemporalAdjusters.next(DayOfWeek.MONDAY)));
    }

    /**
     * Starts one with the browser's offer; the player's earlier one ends.
     *
     * @param where the player's location, or {@code null}
     *
     * @throws VoiceLine.Unavailable when the provider does not answer
     */
    Started start(UUID userId, String offer, String language, VoiceConversation.Where where, int secondsLeft) {
        UUID id = UUID.randomUUID();
        Chat chat = Chat.ofAccount(language, players.inApp(userId).name());
        VoiceConversation c = new VoiceConversation(
                id, userId, chat, where, tools, model, texts, budget, prices, clock, json, this::ended);
        VoiceLine.Call call;
        try {
            call = line.start(userId, offer, c.setup(), c::event, c::lost);
        } catch (RuntimeException e) {
            c.abandon();
            throw e;
        }
        try {
            jdbc.update(
                    "INSERT INTO voice_conversations (id, user_id, call_id, started_at) VALUES (?, ?, ?, ?)",
                    id,
                    userId,
                    call.id(),
                    Timestamp.from(clock.instant()));
        } catch (RuntimeException e) {
            call.hangUp();
            c.abandon();
            throw e;
        }
        VoiceConversation before = active.put(userId, c);
        c.begin(call);
        if (before != null) {
            before.stop(Ended.FINISHED);
        }
        return new Started(id, call.answer(), secondsLeft);
    }

    Optional<State> find(UUID id, UUID userId) {
        return jdbc
                .query(
                        "SELECT id, ended_at, ended_because FROM voice_conversations WHERE id = ? AND user_id = ?",
                        (rs, i) -> new State(
                                rs.getObject("id", UUID.class),
                                rs.getTimestamp("ended_at") == null
                                        ? null
                                        : rs.getTimestamp("ended_at").toInstant(),
                                rs.getString("ended_because")),
                        id,
                        userId)
                .stream()
                .findFirst();
    }

    /** Ends the player's conversation, if it still goes on. */
    void stop(UUID id, UUID userId) {
        VoiceConversation c = active.get(userId);
        if (c != null && c.id.equals(id)) {
            c.stop(Ended.FINISHED);
        }
    }

    /** The player's conversation that still goes on. */
    Optional<VoiceConversation> going(UUID id, UUID userId) {
        return Optional.ofNullable(active.get(userId)).filter(c -> c.id.equals(id));
    }

    private void ended(VoiceConversation c, Ended why) {
        active.remove(c.userId, c);
        close(c.id, why);
    }

    private void close(UUID id, Ended why) {
        jdbc.update(
                "UPDATE voice_conversations SET ended_at = ?, ended_because = ? WHERE id = ? AND ended_at IS NULL",
                Timestamp.from(clock.instant()),
                why.word,
                id);
    }

    @Scheduled(fixedDelayString = "${courtal.voice.count-every:3s}")
    void tick() {
        active.values().forEach(VoiceConversation::tick);
    }

    /** The ones this server left open when it stopped: nobody counts their time any more. */
    @EventListener(ApplicationReadyEvent.class)
    void endLeftOpen() {
        record Open(UUID id, String callId) {}
        List<Open> open = jdbc.query(
                "SELECT id, call_id FROM voice_conversations WHERE ended_at IS NULL",
                (rs, i) -> new Open(rs.getObject("id", UUID.class), rs.getString("call_id")));
        for (Open o : open) {
            if (line.on()) {
                line.hangUp(o.callId());
            }
            close(o.id(), Ended.FAILED);
        }
        if (!open.isEmpty()) {
            log.info("Ended {} voice conversations left open by a restart", open.size());
        }
    }

    @PreDestroy
    void endAll() {
        active.values().parallelStream().forEach(c -> c.stop(Ended.FAILED));
    }

    @Scheduled(fixedDelayString = "${courtal.voice.forget-every:1h}")
    void forget() {
        jdbc.update(
                "DELETE FROM voice_conversations WHERE ended_at < ?",
                Timestamp.from(clock.instant().minus(Duration.ofDays(1))));
    }
}
