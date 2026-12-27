package app.courtal.whatsapp;

import app.courtal.game.GameTestSupport;
import java.util.Map;
import org.assertj.core.api.Assertions;
import org.junit.jupiter.api.Test;

/** Without the setting there is no assistant to talk to (COURTAL-305). */
class VoiceOffTest extends GameTestSupport {

    @Test
    void itIsOffUntilTheServerTurnsItOn() throws Exception {
        Person andrei = person("andrei", "ro");
        Assertions.assertThat(ok(call(andrei.token(), "GET", "/api/v1/me/voice", null))
                        .get("available")
                        .asBoolean())
                .isFalse();
        assertProblem(
                call(andrei.token(), "POST", "/api/v1/me/voice-conversations", Map.of("sdp", "v=0 the offer")),
                503,
                "voice-unavailable");
    }
}
