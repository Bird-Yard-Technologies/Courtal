package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.ai.AiPricesTest;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import tools.jackson.databind.json.JsonMapper;

/**
 * Voice messages (COURTAL-255): the note's address from Meta, its download, and OpenAI's transcription, against one
 * server on localhost playing both; and, with a key, a real note made by OpenAI's text-to-speech.
 */
class OpenAIVoiceNotesTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final byte[] AUDIO = "OggS-fake-voice-note".getBytes(StandardCharsets.US_ASCII);

    private HttpServer server;
    private final List<String> calls = new ArrayList<>();
    private final Map<String, String> authorizations = new ConcurrentHashMap<>();
    private volatile byte[] transcriptionRequest;
    private volatile byte[] audio = AUDIO;
    private volatile long reportedSize = AUDIO.length;

    @AfterEach
    void stop() {
        if (server != null) {
            server.stop(0);
        }
    }

    private String startFakes(String transcript) throws IOException {
        server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        String base = "http://localhost:" + server.getAddress().getPort();
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            calls.add(exchange.getRequestMethod() + " " + path);
            authorizations.put(path, String.valueOf(exchange.getRequestHeaders().getFirst("Authorization")));
            byte[] body;
            if (path.equals("/v23.0/1234567890")) {
                body = ("{\"url\":\"" + base + "/media/voice-1\",\"mime_type\":\"audio/ogg; codecs=opus\","
                                + "\"file_size\":" + reportedSize + ",\"id\":\"1234567890\"}")
                        .getBytes(StandardCharsets.UTF_8);
            } else if (path.equals("/media/voice-1")) {
                body = audio;
            } else if (path.equals("/v1/audio/transcriptions")) {
                transcriptionRequest = exchange.getRequestBody().readAllBytes();
                body = ("{\"text\":" + JSON.writeValueAsString(transcript) + "}").getBytes(StandardCharsets.UTF_8);
            } else {
                exchange.sendResponseHeaders(404, -1);
                exchange.close();
                return;
            }
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        return base;
    }

    private static WhatsAppSettings settings(String base, String openaiBase, String openaiKey) {
        return new WhatsAppSettings(
                "meta-token",
                "secret",
                "verify",
                "1553182047874589",
                base + "/v23.0",
                false,
                openaiKey,
                "gpt-6-luna",
                "none",
                openaiBase);
    }

    @Test
    void aVoiceNoteIsDownloadedFromMetaAndWrittenDownByOpenAI() throws IOException {
        String base = startFakes("Vreau tenis mâine la 19.");
        OpenAIVoiceNotes voice =
                new OpenAIVoiceNotes(settings(base, base + "/v1", "openai-key"), "", JSON, AiPricesTest.PRICES);

        assertThat(voice.hear("1234567890").words()).contains("Vreau tenis mâine la 19.");

        assertThat(calls)
                .containsExactly("GET /v23.0/1234567890", "GET /media/voice-1", "POST /v1/audio/transcriptions");
        assertThat(authorizations)
                .containsEntry("/v23.0/1234567890", "Bearer meta-token")
                .containsEntry("/media/voice-1", "Bearer meta-token")
                .containsEntry("/v1/audio/transcriptions", "Bearer openai-key");
        String multipart = new String(transcriptionRequest, StandardCharsets.UTF_8);
        assertThat(multipart)
                .contains("name=\"model\"\r\n\r\ngpt-4o-mini-transcribe")
                .contains("name=\"prompt\"")
                .contains("filename=\"voice.ogg\"")
                .contains("Content-Type: audio/ogg")
                .contains("OggS-fake-voice-note");
    }

    @Test
    void aNoteTooLargeIsNotDownloadedAndBadIdsAreNotLookedUp() throws IOException {
        String base = startFakes("x");
        reportedSize = OpenAIVoiceNotes.MAX_BYTES + 1;
        OpenAIVoiceNotes voice =
                new OpenAIVoiceNotes(settings(base, base + "/v1", "openai-key"), "", JSON, AiPricesTest.PRICES);

        assertThat(voice.hear("1234567890").words()).isEmpty();
        assertThat(voice.hear("../../me").words()).isEmpty();
        assertThat(calls).containsExactly("GET /v23.0/1234567890");
    }

    @Test
    void withoutTheOpenAIKeyNothingIsHeard() throws IOException {
        String base = startFakes("x");
        OpenAIVoiceNotes voice = new OpenAIVoiceNotes(settings(base, base + "/v1", ""), "", JSON, AiPricesTest.PRICES);

        assertThat(voice.on()).isFalse();
        assertThat(voice.hear("1234567890").words()).isEmpty();
        assertThat(calls).isEmpty();
    }

    /** A real voice note: OpenAI's text-to-speech says it, Meta's part is played locally, OpenAI writes it down. */
    @Test
    @EnabledIfEnvironmentVariable(named = "OPENAI_API_KEY", matches = ".+")
    void aRealVoiceNoteIsWrittenDown() throws Exception {
        String key = System.getenv("OPENAI_API_KEY");
        HttpResponse<byte[]> speech = HttpClient.newHttpClient()
                .send(
                        HttpRequest.newBuilder(URI.create("https://api.openai.com/v1/audio/speech"))
                                .header("Authorization", "Bearer " + key)
                                .header("Content-Type", "application/json")
                                .POST(HttpRequest.BodyPublishers.ofString(
                                        "{\"model\":\"gpt-4o-mini-tts\",\"voice\":\"alloy\",\"response_format\":"
                                                + "\"opus\",\"input\":\"Vreau tenis mâine la ora nouăsprezece.\"}"))
                                .build(),
                        HttpResponse.BodyHandlers.ofByteArray());
        assertThat(speech.statusCode()).isEqualTo(200);
        String base = startFakes("unused");
        audio = speech.body();
        reportedSize = audio.length;
        OpenAIVoiceNotes voice =
                new OpenAIVoiceNotes(settings(base, "https://api.openai.com/v1", key), "", JSON, AiPricesTest.PRICES);

        String words = voice.hear("1234567890").words().orElseThrow().toLowerCase();

        assertThat(words).contains("tenis").contains("mâine");
        assertThat(words).containsAnyOf("19", "nouăsprezece");
    }
}
