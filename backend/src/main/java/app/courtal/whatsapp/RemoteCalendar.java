package app.courtal.whatsapp;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * The venue calendar at {@code management.courtal.ro}, through the API in {@code api/venue-calendar/openapi.yaml}
 * (decision D30). The bot signs in with the integration key; phone numbers only ever go in request bodies.
 */
class RemoteCalendar implements VenueCalendar {

    private final String baseUrl;
    private final String apiKey;
    private final JsonMapper json;
    private final HttpClient http;

    RemoteCalendar(String baseUrl, String apiKey, JsonMapper json) {
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.apiKey = apiKey;
        this.json = json;
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
    }

    @Override
    public Optional<Venue> venueBySlug(String slug) {
        JsonNode page =
                call("GET", "/api/v1/venues?slug=" + encode(slug), null, null).body();
        JsonNode first = page.path("items").path(0);
        return first.isMissingNode() ? Optional.empty() : Optional.of(venue(first));
    }

    @Override
    public List<Venue> searchVenues(String text) {
        JsonNode page = call("GET", "/api/v1/venues?limit=10&q=" + encode(text), null, null)
                .body();
        List<Venue> out = new ArrayList<>();
        page.path("items").forEach(v -> out.add(venue(v)));
        return out;
    }

    @Override
    public Optional<Venue> venue(UUID id) {
        Answer a = call("GET", "/api/v1/venues/" + id, null, null);
        return a.status() == 404 ? Optional.empty() : Optional.of(venue(a.body()));
    }

    @Override
    public List<Slot> availability(UUID venueId, LocalDate day, String sportId, int lengthMinutes) {
        Answer a = call(
                "GET",
                "/api/v1/venues/" + venueId + "/availability?date=" + day + "&sportId=" + encode(sportId)
                        + "&lengthMinutes=" + lengthMinutes,
                null,
                null);
        if (a.status() == 404 || a.status() == 400) {
            return List.of();
        }
        List<Slot> slots = new ArrayList<>();
        for (JsonNode s : a.body().path("slots")) {
            List<UUID> courts = new ArrayList<>();
            s.path("courts")
                    .forEach(c -> courts.add(UUID.fromString(c.path("id").asString())));
            slots.add(new Slot(
                    Instant.parse(s.path("startsAt").asString()),
                    Instant.parse(s.path("endsAt").asString()),
                    courts));
        }
        return slots;
    }

    @Override
    public Outcome book(UUID venueId, NewBooking b, UUID idempotencyKey) {
        ObjectNode body = json.createObjectNode();
        body.put("sportId", b.sportId());
        body.put("startsAt", b.startsAt().toString());
        body.put("lengthMinutes", b.lengthMinutes());
        body.putObject("customer").put("name", b.customerName()).put("phone", b.customerPhone());
        body.put("source", "whatsapp");
        return outcome(call("POST", "/api/v1/venues/" + venueId + "/bookings", body, idempotencyKey));
    }

    @Override
    public List<Booking> upcoming(String phone) {
        ObjectNode body = json.createObjectNode().put("customerPhone", phone);
        List<Booking> out = new ArrayList<>();
        call("POST", "/api/v1/bookings/find", body, null).body().forEach(b -> out.add(booking(b)));
        return out;
    }

    @Override
    public Outcome cancel(UUID bookingId) {
        return outcome(call("POST", "/api/v1/bookings/" + bookingId + "/cancel", json.createObjectNode(), null));
    }

    private Outcome outcome(Answer a) {
        if (a.status() / 100 == 2) {
            return Outcome.of(booking(a.body()));
        }
        String type = a.body().path("type").asString("");
        return Outcome.refused(type.substring(type.lastIndexOf('/') + 1));
    }

    static Venue venue(JsonNode v) {
        List<Court> courts = new ArrayList<>();
        for (JsonNode c : v.path("courts")) {
            List<String> sports = new ArrayList<>();
            c.path("sportIds").forEach(s -> sports.add(s.asString()));
            courts.add(new Court(
                    UUID.fromString(c.path("id").asString()), c.path("name").asString(), sports));
        }
        JsonNode r = v.path("bookingRules");
        List<Integer> lengths = new ArrayList<>();
        r.path("lengthsMinutes").forEach(l -> lengths.add(l.asInt()));
        return new Venue(
                UUID.fromString(v.path("id").asString()),
                v.path("slug").asString(),
                v.path("name").asString(),
                courts,
                new Rules(
                        r.path("confirmation").asString("instant"),
                        r.path("slotStepMinutes").asInt(30),
                        lengths,
                        r.path("minNoticeMinutes").asInt(0),
                        r.path("maxDaysAhead").asInt(14),
                        r.path("cancelNoticeMinutes").asInt(0)));
    }

    static Booking booking(JsonNode b) {
        return new Booking(
                UUID.fromString(b.path("id").asString()),
                UUID.fromString(b.path("venueId").asString()),
                b.path("court").path("name").asString(""),
                b.path("sportId").asString(""),
                Instant.parse(b.path("startsAt").asString()),
                Instant.parse(b.path("endsAt").asString()),
                b.path("status").asString(""),
                b.path("customer").path("name").asString(""),
                b.path("customer").path("phone").asString(""));
    }

    private record Answer(int status, JsonNode body) {}

    private Answer call(String method, String path, JsonNode body, UUID idempotencyKey) {
        HttpRequest.Builder r = HttpRequest.newBuilder(URI.create(baseUrl + path))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + apiKey)
                .header("Accept", "application/json");
        if (idempotencyKey != null) {
            r.header("Idempotency-Key", idempotencyKey.toString());
        }
        if (body == null) {
            r.GET();
        } else {
            r.header("Content-Type", "application/json")
                    .method(method, HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(body)));
        }
        try {
            HttpResponse<byte[]> response = http.send(r.build(), HttpResponse.BodyHandlers.ofByteArray());
            int status = response.statusCode();
            if (status >= 500 || status == 401 || status == 429) {
                throw new Unavailable("The venue calendar answered " + status);
            }
            JsonNode parsed = response.body().length == 0 ? json.createObjectNode() : json.readTree(response.body());
            return new Answer(status, parsed);
        } catch (IOException e) {
            throw new Unavailable(
                    "The venue calendar could not be reached: " + e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new Unavailable("Interrupted");
        }
    }

    private static String encode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
