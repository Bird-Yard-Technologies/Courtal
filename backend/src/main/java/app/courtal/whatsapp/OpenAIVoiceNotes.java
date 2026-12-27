package app.courtal.whatsapp;

import app.courtal.ai.AiPrices;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Hears a voice message (COURTAL-255): downloads it from Meta (the media id gives a short-lived address, which needs the
 * access token too) and has OpenAI's speech-to-text write it down. The audio is never stored, and neither it nor its
 * words are logged.
 */
@Component
class OpenAIVoiceNotes implements VoiceNotes {

    private static final Logger log = LoggerFactory.getLogger(OpenAIVoiceNotes.class);

    /** About four minutes of WhatsApp voice; longer notes are not booking requests, and cost too much to hear. */
    static final int MAX_BYTES = 512 * 1024;

    /** Words the transcription should expect, so sports, days and times come out right. */
    static final String HINT = "Mesaj către un bot de rezervări de terenuri: tenis, padel, fotbal, baschet, volei. "
            + "Azi, mâine, poimâine, luni, marți, miercuri, joi, vineri, sâmbătă, duminică, la 19, la 20 și jumătate, "
            + "o oră, o oră și jumătate, două ore. Tennis tomorrow at 7pm.";

    private final WhatsAppSettings settings;
    private final String model;
    private final JsonMapper json;
    private final AiPrices prices;
    private final HttpClient http;

    OpenAIVoiceNotes(
            WhatsAppSettings settings,
            @Value("${courtal.whatsapp.assistant.transcribe-model:gpt-4o-mini-transcribe}") String model,
            JsonMapper json,
            AiPrices prices) {
        this.prices = prices;
        this.settings = settings;
        this.model = model.isBlank() ? "gpt-4o-mini-transcribe" : model.trim();
        this.json = json;
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    @Override
    public boolean on() {
        return settings.on() && !settings.openaiApiKey().isEmpty();
    }

    @Override
    public Heard hear(String audioId) {
        if (!on() || audioId == null || !audioId.matches("[A-Za-z0-9_-]{1,64}")) {
            return Heard.NOTHING;
        }
        try {
            JsonNode media = json.readTree(get(settings.graphUrl() + "/" + audioId));
            String url = media.path("url").asString("");
            if (media.path("file_size").asLong(0) > MAX_BYTES || !allowed(url)) {
                log.info("Voice message {} not heard: too large or not from Meta", audioId);
                return Heard.NOTHING;
            }
            byte[] audio = get(url);
            if (audio.length > MAX_BYTES) {
                return Heard.NOTHING;
            }
            String mime = media.path("mime_type").asString("audio/ogg");
            JsonNode answer = transcribe(audio, mime.split(";")[0].trim());
            String words = answer.path("text").asString("").trim();
            return new Heard(
                    words.isEmpty() ? Optional.empty() : Optional.of(words), cost(answer.path("usage"), audio));
        } catch (IOException | RuntimeException e) {
            log.warn("Voice message {} not heard: {}", audioId, e.getMessage());
            return Heard.NOTHING;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Heard.NOTHING;
        }
    }

    /** Meta's media addresses are HTTPS; plain HTTP only when the Graph address itself is (tests on localhost). */
    private boolean allowed(String url) {
        return url.startsWith("https://")
                || (url.startsWith("http://") && settings.graphUrl().startsWith("http://"));
    }

    private byte[] get(String url) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(15))
                .header("Authorization", "Bearer " + settings.accessToken())
                .GET()
                .build();
        HttpResponse<byte[]> response = http.send(request, HttpResponse.BodyHandlers.ofByteArray());
        if (response.statusCode() / 100 != 2) {
            throw new IllegalStateException("Meta answered " + response.statusCode());
        }
        return response.body();
    }

    /** What hearing the note cost, from the tokens OpenAI counted, or from the note's size when it counted none. */
    private long cost(JsonNode usage, byte[] audio) {
        if (usage.path("input_tokens").asLong(0) == 0) {
            return prices.transcription(audio.length);
        }
        long text = usage.path("input_token_details").path("text_tokens").asLong(0);
        return prices.transcription(
                usage.path("input_tokens").asLong(0) - text,
                text,
                usage.path("output_tokens").asLong(0));
    }

    private JsonNode transcribe(byte[] audio, String mime) throws IOException, InterruptedException {
        String boundary = "courtal-" + UUID.randomUUID();
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        field(body, boundary, "model", model);
        field(body, boundary, "prompt", HINT);
        field(body, boundary, "response_format", "json");
        String extension = mime.contains("mpeg") ? "mp3" : mime.contains("mp4") || mime.contains("aac") ? "m4a" : "ogg";
        body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"voice." + extension
                        + "\"\r\nContent-Type: " + mime + "\r\n\r\n")
                .getBytes(StandardCharsets.UTF_8));
        body.write(audio);
        body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        HttpRequest request = HttpRequest.newBuilder(URI.create(settings.openaiBaseUrl() + "/audio/transcriptions"))
                .timeout(Duration.ofSeconds(30))
                .header("Authorization", "Bearer " + settings.openaiApiKey())
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()))
                .build();
        HttpResponse<byte[]> response = http.send(request, HttpResponse.BodyHandlers.ofByteArray());
        if (response.statusCode() / 100 != 2) {
            String reason = "?";
            try {
                JsonNode error = json.readTree(response.body()).path("error");
                reason = error.path("type").asString("?") + ", "
                        + error.path("code").asString("-");
            } catch (RuntimeException e) {
                // Not JSON.
            }
            throw new IllegalStateException("OpenAI answered " + response.statusCode() + " (" + reason + ")");
        }
        return json.readTree(response.body());
    }

    private static void field(ByteArrayOutputStream body, String boundary, String name, String value)
            throws IOException {
        body.write(
                ("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + name + "\"\r\n\r\n" + value + "\r\n")
                        .getBytes(StandardCharsets.UTF_8));
    }
}
