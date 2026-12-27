package app.courtal.common.text;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class InitialsTest {

    @Test
    void theFirstCharacterAsPeopleSeeIt() {
        assertThat(Initials.of("andrei")).isEqualTo("A");
        assertThat(Initials.of(" ștefan")).isEqualTo("Ș");
        assertThat(Initials.of("🎾Ana")).isEqualTo("🎾");
        assertThat(Initials.of("👍🏽Ana")).isEqualTo("👍🏽");
        assertThat(Initials.of("🇷🇴Ana")).isEqualTo("🇷🇴");
        assertThat(Initials.of("")).isEqualTo("?");
        assertThat(Initials.of(null)).isEqualTo("?");
    }
}
