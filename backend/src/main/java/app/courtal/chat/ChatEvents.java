package app.courtal.chat;

import app.courtal.api.model.ChatMessageDto;
import java.util.List;
import java.util.UUID;

/** Published inside the chat feature; the live connection and notifications act on them once the change is committed. */
final class ChatEvents {

    private ChatEvents() {}

    record MessageSent(UUID chatId, UUID gameId, UUID senderId, ChatMessageDto message) {}

    record ChatClosed(UUID chatId) {}

    /** These people left the game or were removed, so they lose the chat and their live subscription to it. */
    record MembersRemoved(UUID chatId, List<UUID> userIds) {}
}
