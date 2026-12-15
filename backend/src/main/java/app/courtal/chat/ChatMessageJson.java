package app.courtal.chat;

import app.courtal.api.model.ChatMessageDto;
import app.courtal.api.model.ChatPersonDto;
import com.fasterxml.jackson.annotation.JsonInclude;
import org.springframework.boot.jackson.JacksonMixin;

/**
 * The contract leaves {@code about} out of a chat message that is not about a player, rather than sending
 * {@code null}. Applies to REST responses and to the live connection, which share the app's JSON mapper.
 */
@JacksonMixin(ChatMessageDto.class)
abstract class ChatMessageJson {

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public abstract ChatPersonDto getAbout();
}
