package app.courtal.ai;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

/** What OpenAI's answers cost, in millionths of a US dollar (COURTAL-303). */
public class AiPricesTest {

    /** The prices in application.yml. */
    public static final AiPrices PRICES = new AiPrices(
            new BigDecimal("0.125"),
            new BigDecimal("0.01"),
            new BigDecimal("0.50"),
            new BigDecimal("3.00"),
            new BigDecimal("1.25"),
            new BigDecimal("5.00"),
            new BigDecimal("0.003"));

    @Test
    void cachedTokensCostLessAndPartsOfAMillionthCountAsOne() {
        assertThat(PRICES.text(4000, 0, 100)).isEqualTo(550);
        assertThat(PRICES.text(4000, 3000, 100)).isEqualTo(205);
        assertThat(PRICES.text(1, 0, 0)).isEqualTo(1);
        assertThat(PRICES.text(0, 0, 0)).isZero();
    }

    @Test
    void aVoiceNoteCostsItsTokensOrElseItsLength() {
        assertThat(PRICES.transcription(1000, 80, 20)).isEqualTo(3200);
        // Half a minute at WhatsApp's quality.
        assertThat(PRICES.transcription(60_000)).isEqualTo(1500);
    }
}
