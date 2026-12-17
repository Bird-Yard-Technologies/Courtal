package app.courtal.chat;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.api.model.ChatMessageDto;
import app.courtal.api.model.ChatPersonDto;
import app.courtal.api.model.ChatSystemKeyDto;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class ChatMessageJsonTest {

    private final JsonMapper json = JsonMapper.builder()
            .addMixIn(ChatMessageDto.class, ChatMessageJson.class)
            .build();

    private ChatMessageDto message(ChatSystemKeyDto key) {
        return new ChatMessageDto(
                UUID.randomUUID(),
                UUID.randomUUID(),
                ChatMessageDto.KindEnum.SYSTEM,
                key,
                null,
                null,
                OffsetDateTime.of(2026, 12, 15, 18, 0, 0, 0, ZoneOffset.UTC));
    }

    @Test
    void aboutIsLeftOutUnlessTheMessageNamesSomeone() {
        JsonNode opened = json.readTree(json.writeValueAsString(message(ChatSystemKeyDto.CHAT_OPENED)));
        assertThat(opened.has("about")).isFalse();
        assertThat(opened.get("sender").isNull()).as("other nulls stay").isTrue();
        assertThat(opened.get("text").isNull()).isTrue();

        UUID vlad = UUID.randomUUID();
        ChatMessageDto left = message(ChatSystemKeyDto.PLAYER_LEFT).about(new ChatPersonDto(vlad, "Vlad", "V", null));
        JsonNode about = json.readTree(json.writeValueAsString(left)).get("about");
        assertThat(about.get("userId").asString()).isEqualTo(vlad.toString());
        assertThat(about.get("firstName").asString()).isEqualTo("Vlad");
    }

    @Test
    void onlyLeftAndJoinedAreAboutSomeone() {
        assertThat(Chats.isAboutSomeone(ChatSystemKeyDto.PLAYER_LEFT)).isTrue();
        assertThat(Chats.isAboutSomeone(ChatSystemKeyDto.PLAYER_JOINED)).isTrue();
        assertThat(Chats.isAboutSomeone(ChatSystemKeyDto.CHAT_OPENED)).isFalse();
        assertThat(Chats.isAboutSomeone(ChatSystemKeyDto.PAYMENT_REQUESTED)).isFalse();
        assertThat(Chats.isAboutSomeone(null)).isFalse();
    }
}
