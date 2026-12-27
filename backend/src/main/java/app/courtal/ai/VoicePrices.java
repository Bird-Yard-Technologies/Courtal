package app.courtal.ai;

import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * What talking to the assistant costs (COURTAL-305), as settings that change together with the voice model. In millionths
 * of a US dollar, rounded up; a price per million tokens is also millionths of a dollar per token.
 */
@Component
public class VoicePrices {

    /** The tokens of one kind in an answer; {@code input} includes the cached ones. */
    public record Tokens(long input, long cached, long output) {}

    private final double textInput;
    private final double textCached;
    private final double textOutput;
    private final double audioInput;
    private final double audioCached;
    private final double audioOutput;
    private final double transcribeMinute;

    public VoicePrices(
            @Value("${courtal.voice.prices.text-input:0.60}") BigDecimal textInput,
            @Value("${courtal.voice.prices.text-cached:0.06}") BigDecimal textCached,
            @Value("${courtal.voice.prices.text-output:2.40}") BigDecimal textOutput,
            @Value("${courtal.voice.prices.audio-input:10}") BigDecimal audioInput,
            @Value("${courtal.voice.prices.audio-cached:0.30}") BigDecimal audioCached,
            @Value("${courtal.voice.prices.audio-output:20}") BigDecimal audioOutput,
            @Value("${courtal.voice.prices.transcribe-minute:0.0045}") BigDecimal transcribeMinute) {
        this.textInput = textInput.doubleValue();
        this.textCached = textCached.doubleValue();
        this.textOutput = textOutput.doubleValue();
        this.audioInput = audioInput.doubleValue();
        this.audioCached = audioCached.doubleValue();
        this.audioOutput = audioOutput.doubleValue();
        this.transcribeMinute = transcribeMinute.doubleValue();
    }

    /** One answer of the voice model. */
    public long answer(Tokens text, Tokens audio) {
        return micros(
                cost(text, textInput, textCached, textOutput) + cost(audio, audioInput, audioCached, audioOutput));
    }

    /** What the player said, written down. */
    public long transcription(double seconds) {
        return micros(1_000_000.0 * transcribeMinute * Math.max(0, seconds) / 60);
    }

    private static double cost(Tokens t, double input, double cachedInput, double output) {
        long cached = Math.min(Math.max(0, t.cached()), t.input());
        return (t.input() - cached) * input + cached * cachedInput + t.output() * output;
    }

    private static long micros(double cost) {
        return (long) Math.ceil(cost - 1e-9);
    }
}
