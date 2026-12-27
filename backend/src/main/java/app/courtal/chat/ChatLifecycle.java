package app.courtal.chat;

import app.courtal.api.model.ChatMessageDto;
import app.courtal.api.model.ChatSystemKeyDto;
import app.courtal.game.GameEvents;
import app.courtal.photo.ProfilePhotos;
import app.courtal.user.Language;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Creates every game's chat and keeps its members in step with the roster: the organiser and the accepted players
 * with an account. Runs inside the transaction that changed the game, so the chat and the roster never disagree.
 */
@Component
class ChatLifecycle {

    private final NamedParameterJdbcTemplate jdbc;
    private final ApplicationEventPublisher events;
    private final ChatCloser closer;
    private final Clock clock;
    private final ProfilePhotos photos;

    ChatLifecycle(
            NamedParameterJdbcTemplate jdbc,
            ApplicationEventPublisher events,
            ChatCloser closer,
            Clock clock,
            ProfilePhotos photos) {
        this.jdbc = jdbc;
        this.events = events;
        this.closer = closer;
        this.clock = clock;
        this.photos = photos;
    }

    /** The chat opens with the game, with the "Group chat for your game" system message. */
    @EventListener
    public void on(GameEvents.GameCreated e) {
        Timestamp now = Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MICROS));
        UUID chatId = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO chats (id, game_id, created_at, last_activity_at) VALUES (:id, :game, :now, :now)",
                Map.of("id", chatId, "game", e.gameId(), "now", now));
        jdbc.update(
                "INSERT INTO chat_messages (id, chat_id, kind, system_key, sent_at)"
                        + " VALUES (:id, :chat, 'system', 'chat_opened', :now)",
                Map.of("id", UUID.randomUUID(), "chat", chatId, "now", now));
        sync(e.gameId());
    }

    /**
     * "Vlad joined", from the link or by being accepted. Posted before the player is added, so it is not unread for
     * them.
     */
    @EventListener
    public void on(GameEvents.PlayerJoined e) {
        post(e.gameId(), ChatSystemKeyDto.PLAYER_JOINED, e.userId());
        sync(e.gameId());
    }

    /** The organiser moved a player to the reserves of a group's game (COURTAL-157). */
    @EventListener
    public void on(GameEvents.MovedToReserves e) {
        sync(e.gameId());
    }

    /** A member got a spot through the sign-up of a group's game (COURTAL-156). */
    @EventListener
    public void on(GameEvents.SpotGiven e) {
        post(e.gameId(), ChatSystemKeyDto.PLAYER_JOINED, e.userId());
        sync(e.gameId());
    }

    @EventListener
    public void on(GameEvents.RequestAccepted e) {
        post(e.gameId(), ChatSystemKeyDto.PLAYER_JOINED, e.userId());
        sync(e.gameId());
    }

    /**
     * "Vlad left", so the group sees a spot opened. Posted after the player is out of the chat, so their live
     * subscription has ended before it goes out.
     */
    @EventListener
    public void on(GameEvents.PlayerLeft e) {
        sync(e.gameId());
        post(e.gameId(), ChatSystemKeyDto.PLAYER_LEFT, e.userId());
    }

    /** A removal reads as "Vlad left" too, without saying who removed whom. */
    @EventListener
    public void on(GameEvents.PlayerRemoved e) {
        sync(e.gameId());
        post(e.gameId(), ChatSystemKeyDto.PLAYER_LEFT, e.userId());
    }

    /** Also when an edit changes nothing but the names. */
    @EventListener
    public void on(GameEvents.PlayerAdded e) {
        sync(e.gameId());
    }

    /** Editing can add or remove friends named by the organiser. */
    @EventListener
    public void on(GameEvents.GameEdited e) {
        sync(e.gameId());
    }

    /**
     * The chat says when payment requests or a reminder went out. It is posted even in a read-only chat: people often
     * pay after the game.
     */
    @EventListener
    public void on(GameEvents.PaymentRequestsSent e) {
        post(e.gameId(), e.reminder() ? ChatSystemKeyDto.PAYMENT_REMINDER : ChatSystemKeyDto.PAYMENT_REQUESTED, null);
    }

    /**
     * Adds a system message to the game's chat and sends it live once committed. {@code about} is the player a "left"
     * or "joined" message names; such a message about nobody with an account (a friend added by name) is not posted.
     */
    private void post(UUID gameId, ChatSystemKeyDto key, UUID about) {
        if (Chats.isAboutSomeone(key) && about == null) {
            return;
        }
        List<UUID> chat =
                jdbc.queryForList("SELECT id FROM chats WHERE game_id = :game", Map.of("game", gameId), UUID.class);
        if (chat.isEmpty()) {
            return;
        }
        UUID chatId = chat.getFirst();
        UUID id = UUID.randomUUID();
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("id", id)
                .addValue("chat", chatId)
                .addValue("key", key.getValue())
                .addValue("about", about)
                .addValue("now", Timestamp.from(now));
        jdbc.update(
                "INSERT INTO chat_messages (id, chat_id, kind, system_key, about_user_id, sent_at)"
                        + " VALUES (:id, :chat, 'system', :key, :about, :now)",
                p);
        jdbc.update("UPDATE chats SET last_activity_at = :now WHERE id = :chat", p);
        ChatMessageDto message = new ChatMessageDto(
                id, chatId, ChatMessageDto.KindEnum.SYSTEM, key, null, null, now.atOffset(ZoneOffset.UTC));
        if (about != null) {
            List<String> name =
                    jdbc.queryForList("SELECT first_name FROM users WHERE id = :id", Map.of("id", about), String.class);
            message.setAbout(Chats.person(about, name.isEmpty() ? null : name.getFirst(), Language.en));
            message.getAbout().setAvatarUrl(photos.addressForGame(gameId, about)); // none once they left
        }
        events.publishEvent(new ChatEvents.SystemPosted(chatId, message));
    }

    /** A cancelled game's chat becomes read-only straight away. */
    @TransactionalEventListener
    public void on(GameEvents.GameCancelled e) {
        closer.closeDue();
    }

    /** Adds the accepted players who are missing and removes those who are no longer in the game. */
    void sync(UUID gameId) {
        Timestamp now = Timestamp.from(clock.instant().truncatedTo(ChronoUnit.MICROS));
        MapSqlParameterSource p =
                new MapSqlParameterSource().addValue("game", gameId).addValue("now", now);
        jdbc.update("""
                INSERT INTO chat_members (chat_id, user_id, joined_at, last_read_at)
                SELECT DISTINCT c.id, m.user_id, CAST(:now AS timestamptz), CAST(:now AS timestamptz)
                FROM chats c JOIN memberships m ON m.game_id = c.game_id
                WHERE c.game_id = :game AND m.status = 'accepted' AND m.user_id IS NOT NULL
                ON CONFLICT DO NOTHING
                """, p);
        record Removed(UUID chatId, UUID userId) {}
        List<Removed> removed = jdbc.query(
                """
                DELETE FROM chat_members cm USING chats c
                WHERE cm.chat_id = c.id AND c.game_id = :game
                  AND NOT EXISTS (SELECT 1 FROM memberships m
                                  WHERE m.game_id = c.game_id AND m.user_id = cm.user_id AND m.status = 'accepted')
                RETURNING cm.chat_id, cm.user_id
                """,
                p,
                (rs, i) -> new Removed(rs.getObject("chat_id", UUID.class), rs.getObject("user_id", UUID.class)));
        if (!removed.isEmpty()) {
            List<UUID> users = new ArrayList<>();
            removed.forEach(r -> users.add(r.userId()));
            events.publishEvent(new ChatEvents.MembersRemoved(removed.getFirst().chatId(), users));
        }
    }
}
