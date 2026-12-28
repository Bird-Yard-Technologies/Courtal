package app.courtal.chat;

import app.courtal.api.ChatsApi;
import app.courtal.api.model.ChatDto;
import app.courtal.api.model.ChatMessageDto;
import app.courtal.api.model.ChatMessagesPageDto;
import app.courtal.api.model.ChatsPageDto;
import app.courtal.api.model.SendChatMessageRequestDto;
import app.courtal.auth.CurrentUser;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/chats} and {@code /api/v1/games/{gameId}/chat}: the group chat over REST. */
@RestController
class ChatController implements ChatsApi {

    private final Chats chats;

    ChatController(Chats chats) {
        this.chats = chats;
    }

    @Override
    public ResponseEntity<ChatsPageDto> listChats(String cursor, Integer limit) {
        return ResponseEntity.ok(chats.inbox(CurrentUser.id(), cursor, limit));
    }

    @Override
    public ResponseEntity<ChatDto> getChat(UUID chatId) {
        return ResponseEntity.ok(chats.chat(CurrentUser.id(), chatId));
    }

    @Override
    public ResponseEntity<ChatDto> getGameChat(UUID gameId) {
        return ResponseEntity.ok(chats.gameChat(CurrentUser.id(), gameId));
    }

    @Override
    public ResponseEntity<ChatMessagesPageDto> listChatMessages(UUID chatId, String cursor, Integer limit) {
        return ResponseEntity.ok(chats.messages(CurrentUser.id(), chatId, cursor, limit));
    }

    @Override
    public ResponseEntity<ChatMessageDto> sendChatMessage(UUID chatId, SendChatMessageRequestDto body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(chats.send(CurrentUser.id(), chatId, body.getText(), body.getRequestKey()));
    }

    @Override
    public ResponseEntity<Void> markChatRead(UUID chatId) {
        chats.markRead(CurrentUser.id(), chatId);
        return ResponseEntity.noContent().build();
    }
}
