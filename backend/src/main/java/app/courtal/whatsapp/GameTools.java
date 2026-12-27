package app.courtal.whatsapp;

import app.courtal.api.model.MatchDto;
import app.courtal.api.model.MatchRequestDto;
import app.courtal.api.model.MatchRequestInputDto;
import app.courtal.api.model.MatchesPageDto;
import app.courtal.api.model.OpenGameDto;
import app.courtal.auth.SuspendedAccounts;
import app.courtal.common.error.ApiException;
import app.courtal.game.RosterService;
import app.courtal.match.MatchRequests;
import app.courtal.whatsapp.LanguageModel.ToolSpec;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * What a player with a linked account can do with games in the chat (COURTAL-283). Every tool calls the service the app
 * calls, as that account, so the rules, the limits and what is shown of other players are the same in both.
 */
@Component
class GameTools {

    /** Games in one answer: as many as fit in a chat message. */
    private static final int GAMES = 5;

    private static final Map<String, Object> ID = Map.of("type", "string");

    static final List<ToolSpec> TOOLS = List.of(
            new ToolSpec(
                    "find_match",
                    "Look for open games the player can join, by sport, days and times. Returns the games that fit now, "
                            + "best first. The request stays open: Courtal tells them when another game fits. With "
                            + "request_id it changes that request; then give all its details again.",
                    Map.of(
                            "sport", Map.of("type", "string", "description", "A sport id from the context"),
                            "days",
                                    Map.of(
                                            "type",
                                            "array",
                                            "items",
                                            Map.of("type", "string"),
                                            "description",
                                            "YYYY-MM-DD, from today to 6 days ahead; all seven when any day is fine"),
                            "times_of_day",
                                    Map.of(
                                            "type",
                                            "array",
                                            "items",
                                            Map.of(
                                                    "type",
                                                    "string",
                                                    "enum",
                                                    List.of("anytime", "morning", "midday", "afternoon", "evening")),
                                            "description",
                                            "When a game may start: morning 8-12, midday 12-16, afternoon 16-19, "
                                                    + "evening 19-23. Leave out when giving hours"),
                            "from_hour",
                                    Map.of(
                                            "type",
                                            "integer",
                                            "description",
                                            "With to_hour, in place of times_of_day, when the player names hours: the "
                                                    + "first hour a game may start, 8 to 22"),
                            "to_hour",
                                    Map.of(
                                            "type",
                                            "integer",
                                            "description",
                                            "The last hour a game may start, 8 to 22; the same as from_hour for one"),
                            "city",
                                    Map.of(
                                            "type",
                                            "string",
                                            "description",
                                            "A city id from the context, only if the player named another city"),
                            "request_id", ID),
                    List.of("sport", "days")),
            new ToolSpec(
                    "my_match_requests",
                    "The player's open requests for a match, made here or in Courtal, each with the games that fit now.",
                    Map.of(),
                    List.of()),
            new ToolSpec(
                    "cancel_match_request",
                    "Stop looking: cancel one of the player's requests for a match.",
                    Map.of("request_id", ID),
                    List.of("request_id")),
            new ToolSpec(
                    "ask_to_join",
                    "Ask the organiser of an open game for a spot, when the player chose the game. The organiser "
                            + "answers in Courtal, and the player is told there.",
                    Map.of(
                            "game_id",
                            ID,
                            "position_id",
                            Map.of(
                                    "type",
                                    "string",
                                    "description",
                                    "One of the game's free_positions, when it has any; ask which if unclear")),
                    List.of("game_id")));

    private final WhatsAppLinks links;
    private final SuspendedAccounts suspended;
    private final MatchRequests requests;
    private final RosterService roster;
    private final Texts texts;
    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final String webUrl;

    GameTools(
            WhatsAppLinks links,
            SuspendedAccounts suspended,
            MatchRequests requests,
            RosterService roster,
            Texts texts,
            JdbcTemplate jdbc,
            JsonMapper json,
            @Value("${courtal.web-url}") String webUrl) {
        this.links = links;
        this.suspended = suspended;
        this.requests = requests;
        this.roster = roster;
        this.texts = texts;
        this.jdbc = jdbc;
        this.json = json;
        this.webUrl = webUrl.replaceAll("/+$", "");
    }

    /** The account this number is linked to, unless it is suspended. */
    Optional<UUID> account(String phone) {
        return links.accountOf(phone).filter(id -> !suspended.isSuspended(id));
    }

    boolean has(String tool) {
        return TOOLS.stream().anyMatch(t -> t.name().equals(tool));
    }

    /** What the model needs to know about the account, or how to get one. */
    String context(Chat chat, Optional<UUID> account) {
        if (account.isEmpty()) {
            return "Courtal account: none linked to this number. Finding a match and everything else about games needs "
                    + "one. If the player asks for it, tell them to open " + webUrl
                    + "/profile?sheet=whatsapp, sign in or make an account, and link this number there.";
        }
        Map<String, Object> own = jdbc.queryForMap("SELECT city_id, first_name FROM users WHERE id = ?", account.get());
        String name = chat.romanian() ? "name_ro" : "name_en";
        List<String> cities = jdbc.query(
                "SELECT id, " + name + " AS name FROM cities ORDER BY sort_order",
                (rs, i) -> rs.getString("id") + " (" + rs.getString("name") + ")");
        List<String> sports = jdbc.queryForList("SELECT id FROM sports ORDER BY id", String.class).stream()
                .map(id -> id + " (" + texts.sport(chat, id) + ")")
                .toList();
        return "Courtal account: linked. City: " + own.get("city_id") + ". Cities: " + String.join(", ", cities)
                + ". Sports: " + String.join(", ", sports) + ".";
    }

    /** Runs a tool as this account; what the service refuses comes back as {@link Assistant.Refused}. */
    String run(UUID me, Chat chat, String tool, Map<String, Object> in) {
        try {
            return switch (tool) {
                case "find_match" -> find(me, chat, in);
                case "my_match_requests" -> mine(me, chat);
                case "cancel_match_request" -> {
                    requests.cancel(me, id(in, "request_id"));
                    yield "Cancelled. Tell the player you stopped looking.";
                }
                case "ask_to_join" -> ask(me, in);
                default -> throw new Assistant.Refused("There is no tool called " + tool + ".");
            };
        } catch (ApiException e) {
            throw new Assistant.Refused(e.getMessage());
        }
    }

    private String find(UUID me, Chat chat, Map<String, Object> in) {
        UUID changed = in.get("request_id") == null ? null : id(in, "request_id");
        MatchRequestDto before = changed == null ? null : requests.get(me, changed);
        Object city = in.get("city") != null
                ? in.get("city")
                : before != null
                        ? before.getCityId()
                        : jdbc.queryForObject("SELECT city_id FROM users WHERE id = ?", String.class, me);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("sportId", in.get("sport"));
        body.put("cityId", city);
        // A chat has no location, so games match on the city (D7); a request made in the app keeps the one it has.
        boolean samePlace = before != null && before.getCityId().equals(city);
        body.put("distanceKm", samePlace ? before.getDistanceKm().getValue() : 5);
        body.put("near", samePlace ? before.getNear() : null);
        List<?> days = in.get("days") instanceof List<?> l ? l : List.of();
        body.put("days", days);
        boolean hours = in.get("from_hour") != null || in.get("to_hour") != null;
        body.put("perDay", hours);
        if (hours) {
            int from = hour(in, "from_hour", "to_hour");
            int to = hour(in, "to_hour", "from_hour");
            if (from < 8 || to > 22 || from > to) {
                throw new Assistant.Refused("Hours go from 8 to 22, and from_hour is not after to_hour.");
            }
            List<Integer> starts = IntStream.rangeClosed(from, to).boxed().toList();
            body.put("timeWindowIds", List.of());
            body.put(
                    "hoursByDay",
                    days.stream()
                            .distinct()
                            .map(d -> Map.of("day", d, "hours", starts))
                            .toList());
        } else {
            body.put(
                    "timeWindowIds",
                    in.get("times_of_day") instanceof List<?> l && !l.isEmpty() ? l : List.of("anytime"));
            body.put("hoursByDay", List.of());
        }
        MatchRequestInputDto input;
        try {
            input = json.convertValue(body, MatchRequestInputDto.class);
        } catch (JacksonException | IllegalArgumentException e) {
            throw new Assistant.Refused("Check the values: days are YYYY-MM-DD, times_of_day come from the list.");
        }
        MatchRequestDto request =
                changed == null ? requests.create(me, input).request() : requests.update(me, changed, input);
        return json.writeValueAsString(request(me, chat, request));
    }

    private String mine(UUID me, Chat chat) {
        List<MatchRequestDto> open = requests.list(me, null, GAMES).getItems();
        return open.isEmpty()
                ? "The player has no open request for a match."
                : json.writeValueAsString(
                        open.stream().map(r -> request(me, chat, r)).toList());
    }

    /** A request and the games that fit it now. */
    private Map<String, Object> request(UUID me, Chat chat, MatchRequestDto r) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("request_id", r.getId().toString());
        out.put("sport", texts.sport(chat, r.getSportId()));
        out.put("city", r.getCityId());
        out.put("days", r.getDays().stream().map(d -> Texts.day(chat, d)).toList());
        if (r.getPerDay()) {
            Map<String, List<Integer>> hours = new LinkedHashMap<>();
            r.getHoursByDay().forEach(h -> hours.put(Texts.day(chat, h.getDay()), h.getHours()));
            out.put("start_hours", hours);
        } else {
            out.put(
                    "times_of_day",
                    r.getTimeWindowIds().stream().map(w -> w.getValue()).toList());
        }
        MatchesPageDto page = requests.matches(me, r.getId(), null, GAMES);
        out.put("games_that_fit", r.getMatchCount());
        out.put(
                "games",
                page.getItems().stream()
                        .map(MatchDto::getGame)
                        .map(g -> card(chat, g))
                        .toList());
        if (r.getLevel() == null) {
            out.put(
                    "level",
                    "The player has no level for this sport, so only games for beginners fit. They can find their level "
                            + "at " + webUrl + "/profile.");
        }
        out.put("still_looking", "Courtal tells the player when another game fits.");
        return out;
    }

    /** An open game as its card in the app: the organiser's first name, and no one else's. */
    private Map<String, Object> card(Chat chat, OpenGameDto g) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("game_id", g.getId().toString());
        out.put("title", g.getTitle());
        Instant start = g.getStartsAt().toInstant();
        out.put("day", Texts.day(chat, Texts.localDay(start)));
        out.put("hours", Texts.hours(start, start.plusSeconds(g.getLengthMinutes() * 60L)));
        out.put("venue", g.getVenue().getName());
        out.put("players", g.getFilled() + " of " + g.getTotal());
        if (g.getPlayersLevel() != null) {
            out.put(
                    "players_level",
                    g.getPlayersLevel().getMin() + " to " + g.getPlayersLevel().getMax() + " out of 7");
        }
        List<Map<String, Object>> positions = new ArrayList<>();
        g.getPublicPositions().stream()
                .filter(p -> p.getPositionId() != null)
                .forEach(p -> positions.add(Map.of(
                        "position_id",
                        p.getPositionId(),
                        "name",
                        position(chat, p.getPositionId()),
                        "free",
                        p.getOpen())));
        if (!positions.isEmpty()) {
            out.put("free_positions", positions);
        }
        out.put("organiser", Objects.requireNonNullElse(g.getOrganiserFirstName(), ""));
        if (g.getMyStatus() != null) {
            out.put("player_is", g.getMyStatus().getValue());
        }
        return out;
    }

    private String position(Chat chat, String id) {
        return jdbc.queryForObject(
                "SELECT " + (chat.romanian() ? "singular_ro" : "singular_en") + " FROM positions WHERE id = ?",
                String.class,
                id);
    }

    private String ask(UUID me, Map<String, Object> in) {
        String name = jdbc.queryForObject("SELECT first_name FROM users WHERE id = ?", String.class, me);
        if (name == null || name.isBlank()) {
            throw new Assistant.Refused(
                    "Their account has no name yet, so the organiser would not know who asks. Tell the player to add "
                            + "it at " + webUrl + "/profile first.");
        }
        roster.ask(me, id(in, "game_id"), in.get("position_id") instanceof String p && !p.isBlank() ? p : null);
        return "Asked. The organiser answers in Courtal, and the player gets a notification there.";
    }

    private static int hour(Map<String, Object> in, String key, String or) {
        Object v = in.get(key) == null ? in.get(or) : in.get(key);
        if (!(v instanceof Number n)) {
            throw new Assistant.Refused(key + " must be a number from 8 to 22.");
        }
        return n.intValue();
    }

    private static UUID id(Map<String, Object> in, String key) {
        try {
            return UUID.fromString(String.valueOf(in.get(key)));
        } catch (IllegalArgumentException e) {
            throw new Assistant.Refused(key + " must be an id from another tool's answer.");
        }
    }
}
