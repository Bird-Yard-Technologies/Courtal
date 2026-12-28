package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/**
 * Whole conversations with the real text model (COURTAL-433): what the player says is given as it was written down, and
 * what the assistant would say is printed. It costs a little, so it runs only when {@code OPENAI_API_KEY} is set, never
 * in CI. {@code OPENAI_MODEL} picks another model to compare.
 */
@EnabledIfEnvironmentVariable(named = "OPENAI_API_KEY", matches = ".+")
class VoiceLiveTest extends GameTestSupport {

    private static final FakeVoiceAI AI = new FakeVoiceAI();

    @DynamicPropertySource
    static void openAI(DynamicPropertyRegistry r) {
        r.add("courtal.whatsapp.assistant.api-key", () -> "test-key");
        r.add("courtal.whatsapp.assistant.base-url", AI::url);
        r.add("courtal.whatsapp.assistant.model", () -> System.getenv().getOrDefault("OPENAI_MODEL", "gpt-6-luna"));
        r.add("courtal.voice.for", () -> "everyone");
        r.add("courtal.team.emails", () -> "andrei@example.com");
        r.add("courtal.management.trial-venues", () -> "true");
    }

    @AfterAll
    static void close() throws Exception {
        AI.close();
    }

    @Autowired
    VoiceConversations conversations;

    private Person andrei;

    @BeforeEach
    void player() throws Exception {
        AI.forget();
        AI.realKey = System.getenv("OPENAI_API_KEY");
        // Of the team, so every venue can be booked (D38).
        andrei = person("andrei", "ro");
    }

    @AfterEach
    void forget() {
        conversations.endAll();
        jdbc.update("DELETE FROM court_bookings");
        jdbc.update("DELETE FROM ai_usage");
    }

    private void start(String title) throws Exception {
        System.out.println("\n=== " + title);
        ok(call(andrei.token(), "POST", "/api/v1/me/voice-conversations", Map.of("sdp", "v=0 the browser's offer")));
    }

    private String say(String words) {
        System.out.println("  Tu:      " + words);
        long from = System.nanoTime();
        AI.hears(words);
        JsonNode told = AI.told();
        String answer = FakeVoiceAI.sentence(told);
        System.out.printf("  Courtal: %s  (%.1f s)%n", answer, (System.nanoTime() - from) / 1e9);
        AI.saysIt(told);
        assertThat(answer.split(" ").length).as(answer).isLessThan(32);
        assertThat(answer).doesNotContainIgnoringCase("nușfalău", "un moment", "verific", "awesome", "http");
        return answer;
    }

    private int booked() {
        return jdbc.queryForObject(
                "SELECT count(*) FROM court_bookings WHERE status = 'confirmed' AND user_id = ?",
                Integer.class,
                andrei.id());
    }

    @Test
    void footballAsDavidAskedForIt() throws Exception {
        start("David, 29 December, the first");
        assertThat(say("Vreau să joc fotbalul.")).isEqualTo("În ce oraș?");
        assertThat(say("În Cluj.")).contains("La ce bază din Cluj-Napoca");
        assertThat(say("La Gheorgheni")).isEqualTo("Pentru ce zi?");
        assertThat(say("Mâine")).contains("Gheorgheni", "mâine e liber între");
        assertThat(say("La opt")).isEqualTo("Dimineața sau seara?");
        assertThat(say("Seara")).contains("Gheorgheni", "20:00-21:00", "200 de lei?");
        assertThat(say("Da")).startsWith("Gata, ai rezervat");
        assertThat(booked()).isOne();
    }

    @Test
    void tennisAsDavidAskedForIt() throws Exception {
        start("David, 29 December, the second");
        say("Salut, vreau să joc mâine fotbal.");
        assertThat(say("Vreau să joc tenis în Cluj-Napoca.")).startsWith("La ce bază din Cluj-Napoca");
        assertThat(say("Ce baze mai sunt?")).startsWith("Mai sunt ");
        assertThat(say("La Enjoy")).contains("Enjoy", "mâine e liber între");
        assertThat(say("La ce bază sportivă?")).contains("Enjoy");
        assertThat(say("Vreau la ora opt seara")).contains("Enjoy", "mâine, 20:00-21:00", "120 de lei?");
        assertThat(say("Da, rezervă")).startsWith("Gata, ai rezervat");
        assertThat(booked()).isOne();
    }

    @Test
    void aGameWithOthersAndACityHeardWrong() throws Exception {
        start("a match with others");
        assertThat(say("Caut un meci de fotbal, n-am cu cine să joc.")).isEqualTo("În ce oraș?");
        assertThat(say("Clujana.")).contains("în Cluj-Napoca");
        assertThat(say("Da, te rog.")).doesNotContain("?");
        assertThat(say("București")).doesNotContain("Motru");
        assertThat(say("Atunci vreau un teren de tenis la Enjoy poimâine la șapte seara, două ore."))
                .contains("Enjoy", "19:00-21:00");
        assertThat(say("Nu, mai bine de la șase.")).contains("18:00-20:00");
        assertThat(say("Perfect, așa rămâne.")).startsWith("Gata, ai rezervat");
        assertThat(say("Ce rezervări am?")).contains("18:00");
        assertThat(say("Anuleaz-o.")).startsWith("Anulez ");
        assertThat(say("Da")).contains("Am anulat");
        assertThat(booked()).isZero();
    }

    @Test
    void everythingAtOnceAndOtherThings() throws Exception {
        start("everything at once, prices, other topics, English");
        assertThat(say("Rezervă-mi un teren de tenis la Enjoy în Cluj mâine de la 19."))
                .contains("Enjoy", "mâine, 19:00-20:00");
        assertThat(say("Cât costă?")).contains("120");
        assertThat(say("Ok, rezervă")).startsWith("Gata, ai rezervat");
        assertThat(say("Cum e vremea mâine la Cluj?")).contains("doar cu terenuri");
        assertThat(say("Mulțumesc")).isNotBlank();
        assertThat(say("Da")).doesNotContain("doar cu terenuri");
        assertThat(say("Can you speak English? I want to play tennis at Winners tomorrow morning."))
                .contains("Winners", "morning");
        assertThat(say("Ten o'clock")).contains("Shall I book", "10:00-11:00");
        assertThat(say("Yes please")).startsWith("Booked");
        assertThat(booked()).isEqualTo(2);
    }
}
