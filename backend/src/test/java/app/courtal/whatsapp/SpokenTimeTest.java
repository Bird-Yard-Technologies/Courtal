package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.whatsapp.SpokenTime.Part;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class SpokenTimeTest {

    /** A Sunday. */
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 27);

    @Test
    void thePartOfTheDay() {
        assertThat(SpokenTime.part("Vreau tenis de la opt seara mâine")).isEqualTo(Part.EVENING);
        assertThat(SpokenTime.part("Diseară, dacă se poate")).isEqualTo(Part.EVENING);
        assertThat(SpokenTime.part("sâmbătă dimineață la 9")).isEqualTo(Part.MORNING);
        assertThat(SpokenTime.part("după-amiaza la patru")).isEqualTo(Part.AFTERNOON);
        assertThat(SpokenTime.part("după masă")).isEqualTo(Part.AFTERNOON);
        assertThat(SpokenTime.part("at 7 p.m. please")).isEqualTo(Part.EVENING);
        assertThat(SpokenTime.part("Bună seara, vreau un teren mâine la opt"))
                .as("a greeting")
                .isNull();
        assertThat(SpokenTime.part("dimineața sau seara")).as("both").isNull();
    }

    @Test
    void theDay() {
        assertThat(SpokenTime.day("mâine seară", TODAY, TODAY)).isEqualTo(TODAY.plusDays(1));
        assertThat(SpokenTime.day("poimâine", TODAY, null)).isEqualTo(TODAY.plusDays(2));
        assertThat(SpokenTime.day("the day after tomorrow", TODAY, null)).isEqualTo(TODAY.plusDays(2));
        assertThat(SpokenTime.day("joi la șapte", TODAY, TODAY)).isEqualTo(TODAY.plusDays(4));
        assertThat(SpokenTime.day("nu joia asta, cealaltă", TODAY, TODAY.plusDays(11)))
                .isEqualTo(TODAY.plusDays(11));
        assertThat(SpokenTime.day("nu mâine, poimâine", TODAY, null))
                .as("two days")
                .isNull();
        assertThat(SpokenTime.day("la opt", TODAY, TODAY)).isNull();
        assertThat(SpokenTime.namesDay("Mai bine la nouă")).isFalse();
        assertThat(SpokenTime.namesDay("Zi-mi la opt")).isFalse();
        assertThat(SpokenTime.namesDay("pe 5 ianuarie")).isTrue();
        assertThat(SpokenTime.namesDay("peste trei zile")).isTrue();
    }

    @Test
    void theHour() {
        assertThat(SpokenTime.namesHour("mâine seară la ora")).isFalse();
        assertThat(SpokenTime.namesHour("de la opt la nouă")).isTrue();
        assertThat(SpokenTime.namesLateHour("de la opt la nouă")).isFalse();
        for (String late : new String[] {"la 20", "la douăzeci", "la șaptesprezece", "la paișpe", "at nineteen"}) {
            assertThat(SpokenTime.namesLateHour(late)).as(late).isTrue();
        }
    }

    @Test
    void aPlainYes() {
        assertThat(VoiceConversation.isYes("Da, te rog.")).isTrue();
        assertThat(VoiceConversation.isYes("Perfect")).isTrue();
        for (String more : new String[] {"Da, dar la nouă", "da, mâine", "da, seara", "nu", ""}) {
            assertThat(VoiceConversation.isYes(more)).as(more).isFalse();
        }
    }
}
