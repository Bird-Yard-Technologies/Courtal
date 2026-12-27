package app.courtal.ai;

import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * What OpenAI charges for the models in use, as settings (COURTAL-303): they have to change together with the model.
 * Costs come out in millionths of a US dollar, rounded up.
 */
@Component
public class AiPrices {

    /** WhatsApp's voice notes are about 16 kilobits a second: for a note whose use OpenAI did not report. */
    private static final int VOICE_NOTE_BYTES_PER_MINUTE = 120_000;

    private final double input;
    private final double cachedInput;
    private final double output;
    private final double transcribeAudio;
    private final double transcribeText;
    private final double transcribeOutput;
    private final double transcribeMinute;

    /** All per million tokens in US dollars, except the last, per minute. */
    public AiPrices(
            @Value("${courtal.ai.prices.input:0.125}") BigDecimal input,
            @Value("${courtal.ai.prices.cached-input:0.01}") BigDecimal cachedInput,
            @Value("${courtal.ai.prices.output:0.50}") BigDecimal output,
            @Value("${courtal.ai.prices.transcribe-audio:3.00}") BigDecimal transcribeAudio,
            @Value("${courtal.ai.prices.transcribe-text:1.25}") BigDecimal transcribeText,
            @Value("${courtal.ai.prices.transcribe-output:5.00}") BigDecimal transcribeOutput,
            @Value("${courtal.ai.prices.transcribe-minute:0.003}") BigDecimal transcribeMinute) {
        this.input = input.doubleValue();
        this.cachedInput = cachedInput.doubleValue();
        this.output = output.doubleValue();
        this.transcribeAudio = transcribeAudio.doubleValue();
        this.transcribeText = transcribeText.doubleValue();
        this.transcribeOutput = transcribeOutput.doubleValue();
        this.transcribeMinute = transcribeMinute.doubleValue();
    }

    /** One answer of the text model. {@code inputTokens} includes the cached ones. */
    public long text(long inputTokens, long cachedTokens, long outputTokens) {
        long cached = Math.min(Math.max(0, cachedTokens), inputTokens);
        return micros((inputTokens - cached) * input + cached * cachedInput + outputTokens * output);
    }

    /** One voice note written down, from the tokens OpenAI reported. */
    public long transcription(long audioTokens, long textTokens, long outputTokens) {
        return micros(audioTokens * transcribeAudio + textTokens * transcribeText + outputTokens * transcribeOutput);
    }

    /** One voice note written down, from its size, when OpenAI reported nothing. */
    public long transcription(int bytes) {
        return micros(1_000_000.0 * transcribeMinute * bytes / VOICE_NOTE_BYTES_PER_MINUTE);
    }

    /** A price per million tokens is also millionths of a dollar per token. */
    private static long micros(double cost) {
        return (long) Math.ceil(cost - 1e-9);
    }
}
