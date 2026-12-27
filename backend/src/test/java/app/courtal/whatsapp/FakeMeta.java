package app.courtal.whatsapp;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Meta's Cloud API for tests: records every message the bot sends, with its path and access token. */
final class FakeMeta implements AutoCloseable {

    record Sent(String path, String authorization, JsonNode body) {}

    private final HttpServer server;
    private final List<Sent> sent = new CopyOnWriteArrayList<>();
    private volatile int refusals;

    FakeMeta() {
        JsonMapper json = JsonMapper.builder().build();
        try {
            server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        server.createContext("/", exchange -> {
            byte[] body = exchange.getRequestBody().readAllBytes();
            sent.add(new Sent(
                    exchange.getRequestURI().getPath(),
                    exchange.getRequestHeaders().getFirst("Authorization"),
                    json.readTree(body)));
            if (refusals > 0) {
                refusals--;
                byte[] no = "{\"error\":{\"code\":131000}}".getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(500, no.length);
                exchange.getResponseBody().write(no);
                exchange.close();
                return;
            }
            byte[] answer = "{\"messages\":[{\"id\":\"wamid.sent\"}]}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, answer.length);
            exchange.getResponseBody().write(answer);
            exchange.close();
        });
        server.start();
    }

    String url() {
        return "http://localhost:" + server.getAddress().getPort() + "/v23.0";
    }

    List<Sent> sent() {
        return List.copyOf(sent);
    }

    /** Refuses the next messages; they are still in {@link #sent}. */
    void refuse(int next) {
        refusals = next;
    }

    void clear() {
        refusals = 0;
        sent.clear();
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
