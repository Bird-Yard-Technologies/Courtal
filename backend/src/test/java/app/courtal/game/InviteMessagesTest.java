package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.FileSystemResource;
import tools.jackson.databind.json.JsonMapper;

/** The invite message, word for word, in both languages (spec section 4.7, kit/data/README.md). */
class InviteMessagesTest {

    static final String LINK = "https://courtal.app/g/7KQ2";
    static final Map<String, Integer> SPEC_FILLED = Map.of("gk", 1, "def", 1, "fwd", 1);

    // The kit file itself, so the test follows the seed.
    final InviteMessages messages =
            new InviteMessages(JsonMapper.builder().build(), new FileSystemResource("../kit/data/seed.json"));

    static InviteMessages.Input fixed(
            String sport,
            String format,
            boolean positions,
            String level,
            String venue,
            String when,
            String repeat,
            String time,
            Map<String, Integer> filled) {
        return new InviteMessages.Input(
                sport, format, positions, level, venue, false, when, repeat, time, List.of(), List.of(), filled, LINK);
    }

    static InviteMessages.Input later(
            String sport, String format, String level, List<String> days, List<String> windows, int filled) {
        return new InviteMessages.Input(
                sport, format, false, level, "", true, null, "once", null, days, windows, Map.of("", filled), LINK);
    }

    String oneLine(InviteMessages.Input in, String lang) {
        String text = messages.render(in, lang);
        assertThat(text)
                .doesNotContain("·")
                .doesNotContain("–")
                .doesNotContain("—")
                .doesNotContain("!");
        return text.replace("\n", " ");
    }

    @Test
    void reproducesTheSpecsExampleWordForWord() {
        assertThat(oneLine(
                        fixed("football", "6v6", true, "int", "Făget Sport Arena", "sat", "once", "19:00", SPEC_FILLED),
                        "ro"))
                .isEqualTo("Fotbal 6v6, sâmbătă la 19:00. Cine vine? La Făget Sport Arena, nivel mediu. Lipsesc 1"
                        + " portar, 3 fundași, 2 mijlocași și 3 atacanți. Intră aici: courtal.app/g/7KQ2");
    }

    @Test
    void englishVersion() {
        assertThat(oneLine(
                        fixed("football", "6v6", true, "int", "Făget Sport Arena", "sat", "once", "19:00", SPEC_FILLED),
                        "en"))
                .isEqualTo("Football 6v6, Saturday at 19:00. Who's in? At Făget Sport Arena, intermediate level. Need"
                        + " 1 goalkeeper, 3 defenders, 2 midfielders and 3 forwards. Join here: courtal.app/g/7KQ2");
    }

    @Test
    void repeatingGames() {
        assertThat(oneLine(
                        fixed(
                                "football",
                                "6v6",
                                true,
                                "int",
                                "Făget Sport Arena",
                                "wed",
                                "weekly",
                                "19:00",
                                SPEC_FILLED),
                        "ro"))
                .startsWith("Fotbal 6v6, în fiecare miercuri la 19:00. Cine vine?");
        assertThat(oneLine(
                        fixed(
                                "football",
                                "6v6",
                                true,
                                "int",
                                "Făget Sport Arena",
                                "wed",
                                "biweekly",
                                "19:00",
                                SPEC_FILLED),
                        "en"))
                .startsWith("Football 6v6, every other Wednesday at 19:00. Who's in?");
        assertThat(oneLine(
                        fixed(
                                "football",
                                "6v6",
                                true,
                                "int",
                                "Făget Sport Arena",
                                "wed",
                                "biweekly",
                                "19:00",
                                SPEC_FILLED),
                        "ro"))
                .startsWith("Fotbal 6v6, o dată la două săptămâni, miercuri la 19:00.");
    }

    @Test
    void gamesWithoutPositionsCountSpots() {
        assertThat(oneLine(
                        fixed(
                                "tennis",
                                "doubles",
                                false,
                                "int",
                                "Terenuri tenis Clujana",
                                "tomorrow",
                                "once",
                                "19:00",
                                Map.of("", 1)),
                        "ro"))
                .isEqualTo("Tenis dublu, mâine la 19:00. Cine vine? La Terenuri tenis Clujana, nivel mediu. Mai sunt"
                        + " 3 locuri libere. Intră aici: courtal.app/g/7KQ2");
        assertThat(oneLine(
                        fixed(
                                "tennis",
                                "singles",
                                false,
                                "adv",
                                "Tenis Club „Ciprian Porumb”",
                                "today",
                                "once",
                                "10:00",
                                Map.of("", 1)),
                        "en"))
                .isEqualTo("Tennis singles, today at 10:00. Who's in? At Tenis Club „Ciprian Porumb”, advanced level."
                        + " 1 spot left. Join here: courtal.app/g/7KQ2");
        // Football with positions turned off counts its 12 spots.
        assertThat(oneLine(
                        fixed(
                                "football",
                                "6v6",
                                false,
                                "int",
                                "Făget Sport Arena",
                                "sat",
                                "once",
                                "19:00",
                                Map.of("", 3)),
                        "en"))
                .contains("9 spots left.");
    }

    @Test
    void findOneLaterGames() {
        assertThat(oneLine(later("tennis", "doubles", "int", List.of("tue", "thu"), List.of("evening"), 1), "ro"))
                .isEqualTo("Tenis dublu săptămâna asta. Cine vine? Pot marți și joi seara. Nivel mediu. Mai sunt 3"
                        + " locuri libere. Alege ora aici: courtal.app/g/7KQ2");
        assertThat(oneLine(
                        later("tennis", "doubles", "int", List.of("tue", "thu"), List.of("afternoon", "evening"), 1),
                        "en"))
                .isEqualTo("Tennis doubles this week. Who's in? I'm free Tuesday and Thursday in the afternoon or in"
                        + " the evening. Intermediate level. 3 spots left. Pick a time: courtal.app/g/7KQ2");
    }

    @Test
    void aFullGameSaysSo() {
        assertThat(oneLine(
                        fixed(
                                "padel",
                                "doubles",
                                true,
                                "beg",
                                "Casa de Padel",
                                "fri",
                                "once",
                                "18:00",
                                Map.of("right", 2, "left", 2)),
                        "ro"))
                .isEqualTo("Padel, vineri la 18:00. Cine vine? La Casa de Padel, nivel începător. Complet. Intră aici:"
                        + " courtal.app/g/7KQ2");
        assertThat(oneLine(
                        fixed(
                                "football",
                                "6v6",
                                true,
                                "int",
                                "Făget Sport Arena",
                                "sat",
                                "once",
                                "19:00",
                                Map.of("gk", 2, "def", 4, "mid", 2, "fwd", 4)),
                        "en"))
                .contains("Full.");
    }

    @Test
    void joinsListsWithCommasAndTheLastWord() {
        assertThat(InviteMessages.join(List.of("a"), "și")).isEqualTo("a");
        assertThat(InviteMessages.join(List.of("a", "b"), "și")).isEqualTo("a și b");
        assertThat(InviteMessages.join(List.of("a", "b", "c"), "and")).isEqualTo("a, b and c");
    }
}
