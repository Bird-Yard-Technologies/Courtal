package app.courtal.whatsapp;

import app.courtal.api.model.GameDetailDto;
import app.courtal.api.model.MatchDto;
import app.courtal.api.model.MatchRequestDto;
import app.courtal.api.model.MatchRequestInputDto;
import app.courtal.api.model.MatchesPageDto;
import app.courtal.api.model.MemberActionDto;
import app.courtal.api.model.MyGameStatusDto;
import app.courtal.api.model.OpenGameDto;
import app.courtal.auth.SuspendedAccounts;
import app.courtal.common.error.ApiException;
import app.courtal.game.GameSheet;
import app.courtal.game.MyGames;
import app.courtal.game.OpenGames;
import app.courtal.game.RosterService;
import app.courtal.game.SignUps;
import app.courtal.match.MatchRequests;
import app.courtal.user.Language;
import app.courtal.whatsapp.LanguageModel.ToolSpec;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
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

    /** Does what {@link Chat#pending} says, once the player agreed. */
    static final String CONFIRM = "confirm_action";

    /** What cannot be taken back: the bot asks the player before it does these. */
    static boolean askedFirst(String tool) {
        return tool.equals("leave_game") || OrganiseTools.ASKED_FIRST.contains(tool);
    }

    private static final List<ToolSpec> OWN = List.of(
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
                                            "The town's name, only if the player named another town"),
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
                    List.of("game_id")),
            new ToolSpec(
                    "open_games",
                    "The open games in a city, soonest first, without a request for a match. Today and the next 6 days "
                            + "when no days are given.",
                    Map.of(
                            "sport", Map.of("type", "string", "description", "A sport id; every sport when left out"),
                            "from", Map.of("type", "string", "description", "YYYY-MM-DD"),
                            "to", Map.of("type", "string", "description", "YYYY-MM-DD"),
                            "city",
                                    Map.of(
                                            "type",
                                            "string",
                                            "description",
                                            "The town's name, only if the player named another town")),
                    List.of()),
            new ToolSpec(
                    "my_games",
                    "The games ahead that the player is in, waits for, or organises, and how many people wait for an "
                            + "answer in the ones they organise.",
                    Map.of(),
                    List.of()),
            new ToolSpec(
                    "game_details",
                    "One game: its players, free spots, notes and late cancel rule, and for its organiser the requests "
                            + "to join.",
                    Map.of("game_id", ID),
                    List.of("game_id")),
            new ToolSpec(
                    "leave_game",
                    "Leave a game the player is in, or take back their request. The bot asks the player to confirm; "
                            + "write nothing after it.",
                    Map.of("game_id", ID),
                    List.of("game_id")),
            new ToolSpec(
                    "answer_sign_up",
                    "Say whether the player comes to a game of their group, or to one where player_is is to_confirm.",
                    Map.of(
                            "game_id",
                            ID,
                            "coming",
                            Map.of("type", "boolean"),
                            "position_id",
                            Map.of("type", "string", "description", "When the game has positions")),
                    List.of("game_id", "coming")),
            new ToolSpec(
                    "answer_request",
                    "For the organiser: accept or decline a player who asked to join.",
                    Map.of(
                            "game_id",
                            ID,
                            "request_id",
                            Map.of("type", "string", "description", "From the game's requests in game_details"),
                            "accept",
                            Map.of("type", "boolean")),
                    List.of("game_id", "request_id", "accept")),
            new ToolSpec(
                    CONFIRM,
                    "Do what the context says is waiting for the player's answer, when they agreed. The bot tells the "
                            + "player; write nothing after it.",
                    Map.of(),
                    List.of()));

    static final List<ToolSpec> TOOLS =
            Stream.concat(OWN.stream(), OrganiseTools.TOOLS.stream()).toList();

    private final WhatsAppLinks links;
    private final SuspendedAccounts suspended;
    private final MatchRequests requests;
    private final RosterService roster;
    private final OpenGames openGames;
    private final MyGames myGames;
    private final GameSheet sheets;
    private final SignUps signUps;
    private final OrganiseTools organising;
    private final TransactionTemplate reading;
    private final Clock clock;
    private final Texts texts;
    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final String webUrl;

    GameTools(
            WhatsAppLinks links,
            SuspendedAccounts suspended,
            MatchRequests requests,
            RosterService roster,
            OpenGames openGames,
            MyGames myGames,
            GameSheet sheets,
            SignUps signUps,
            OrganiseTools organising,
            PlatformTransactionManager transactions,
            Clock clock,
            Texts texts,
            JdbcTemplate jdbc,
            JsonMapper json,
            @Value("${courtal.web-url}") String webUrl) {
        this.links = links;
        this.suspended = suspended;
        this.requests = requests;
        this.roster = roster;
        this.openGames = openGames;
        this.myGames = myGames;
        this.sheets = sheets;
        this.signUps = signUps;
        this.organising = organising;
        this.reading = new TransactionTemplate(transactions);
        this.reading.setReadOnly(true);
        this.clock = clock;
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
        String city = jdbc.queryForObject(
                "SELECT " + (chat.romanian() ? "name_ro" : "name_en") + " FROM cities WHERE id = ?",
                String.class,
                own.get("city_id"));
        List<String> sports = jdbc.queryForList("SELECT id FROM sports ORDER BY id", String.class).stream()
                .map(id -> id + " (" + texts.sport(chat, id) + ")")
                .toList();
        return "Courtal account: linked. City: " + city + ". Sports: " + String.join(", ", sports) + ".";
    }

    /**
     * The town with this name or id. The model gets no list of them: there are thousands, and it would go with every
     * message.
     */
    static String city(JdbcTemplate jdbc, String asked) {
        record City(String id, String ro, String en) {}
        String wanted = Texts.fold(asked.strip());
        List<City> found = jdbc
                .query(
                        "SELECT id, name_ro, name_en FROM cities ORDER BY sort_order",
                        (rs, i) -> new City(rs.getString("id"), rs.getString("name_ro"), rs.getString("name_en")))
                .stream()
                .filter(c -> c.id().equals(asked.strip())
                        || Texts.fold(c.ro()).equals(wanted)
                        || Texts.fold(c.en()).equals(wanted))
                .toList();
        if (found.isEmpty()) {
            // "Cluj" is Cluj-Napoca.
            List<String> longer = jdbc
                    .query(
                            "SELECT id, name_ro FROM cities ORDER BY sort_order",
                            (rs, i) -> Texts.fold(rs.getString("name_ro")).startsWith(wanted + "-")
                                    ? rs.getString("id")
                                    : "")
                    .stream()
                    .filter(id -> !id.isEmpty())
                    .toList();
            if (longer.size() == 1) {
                return longer.getFirst();
            }
            throw new Assistant.Refused("Courtal has no town called that. Ask the player for a town in Romania.");
        }
        if (found.size() > 1) {
            // The end of the id is the county.
            throw new Assistant.Refused("There are several: "
                    + String.join(", ", found.stream().map(City::id).toList())
                    + ". Ask the player which county they mean, then call again with that id as the city.");
        }
        return found.getFirst().id();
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
                case "open_games" ->
                    json.writeValueAsString(openGames
                            .list(
                                    me,
                                    in.get("city") instanceof String c ? city(jdbc, c) : null,
                                    in.get("sport") instanceof String s ? s : null,
                                    day(in, "from"),
                                    day(in, "to"),
                                    null,
                                    GAMES)
                            .getItems()
                            .stream()
                            .map(g -> card(chat, g))
                            .toList());
                case "my_games" -> {
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("in_or_waiting", games(me, chat, "joined"));
                    out.put("organised_by_the_player", games(me, chat, "organised"));
                    yield json.writeValueAsString(out);
                }
                case "game_details" -> json.writeValueAsString(details(chat, sheet(me, chat, id(in, "game_id"))));
                case "invite_message" -> organising.invite(me, chat, in);
                case "answer_sign_up" -> answerSignUp(me, chat, in);
                case "answer_request" -> {
                    if (!(in.get("accept") instanceof Boolean accept)) {
                        throw new Assistant.Refused("accept must be true or false.");
                    }
                    roster.act(
                            me,
                            id(in, "game_id"),
                            id(in, "request_id"),
                            accept ? MemberActionDto.ACCEPT : MemberActionDto.DECLINE);
                    yield accept
                            ? "Accepted. The player gets a notification in Courtal."
                            : "Declined. The player gets a notification in Courtal.";
                }
                default -> throw new Assistant.Refused("There is no tool called " + tool + ".");
            };
        } catch (ApiException e) {
            throw new Assistant.Refused(e.getMessage());
        }
    }

    /** Checks what the player wants, and puts the question about it in the chat. */
    String question(UUID me, Chat chat, String tool, Map<String, Object> in) {
        try {
            OrganiseTools.Question question;
            if (tool.equals("leave_game")) {
                question = new OrganiseTools.Question(askToLeave(chat, sheet(me, chat, id(in, "game_id"))), in);
            } else {
                if (tool.equals("organise_game")) {
                    checkNamed(me);
                }
                question = organising.question(me, chat, tool, in);
            }
            chat.pending = new Chat.Pending(UUID.randomUUID(), tool, question.input(), question.text());
            return question.text();
        } catch (ApiException e) {
            throw new Assistant.Refused(e.getMessage());
        }
    }

    /** Does what the player agreed to, once, and returns what to tell them. */
    List<String> perform(UUID me, Chat chat) {
        Chat.Pending agreed = chat.pending;
        chat.pending = null;
        try {
            if (!agreed.tool().equals("leave_game")) {
                return organising.perform(me, chat, agreed);
            }
            UUID game = id(agreed.input(), "game_id");
            boolean asked = sheet(me, chat, game).getMyStatus() == MyGameStatusDto.REQUESTED;
            roster.leave(me, game);
            return List.of(
                    asked
                            ? Texts.t(chat, "Done, I took back your request.", "Gata, ți-am retras cererea.")
                            : Texts.t(chat, "Done, you're out of the game.", "Gata, ai ieșit din joc."));
        } catch (ApiException e) {
            return List.of(OrganiseTools.failed(chat, e));
        }
    }

    private String askToLeave(Chat chat, GameDetailDto g) {
        if (g.getMyStatus() == null || g.getMyStatus() == MyGameStatusDto.DECLINED_WEEK) {
            throw new Assistant.Refused("The player is not in this game and has not asked to join.");
        }
        if (g.getMyStatus() == MyGameStatusDto.ORGANISER) {
            throw new Assistant.Refused("The organiser cannot leave their own game.");
        }
        String which = g.getTitle() + ", " + when(chat, g.getStartsAt(), g.getLengthMinutes())
                + (g.getVenue().getName().isBlank()
                        ? ""
                        : Texts.t(chat, ", at ", ", la ") + g.getVenue().getName());
        if (g.getMyStatus() == MyGameStatusDto.REQUESTED) {
            return Texts.t(
                    chat, "Take back your request to join " + which + "?", "Îți retrag cererea pentru " + which + "?");
        }
        boolean counts = g.getMyStatus() == MyGameStatusDto.ACCEPTED || g.getMyStatus() == MyGameStatusDto.TO_CONFIRM;
        return Texts.t(chat, "Leave " + which + "?", "Ieși din " + which + "?")
                + (counts && late(g)
                        ? Texts.t(chat, " Cancelling now counts as late.", " Dacă renunți acum, se consideră târziu.")
                        : "");
    }

    /** Whether leaving now counts as late: by the game's own rule, or its group's. */
    private boolean late(GameDetailDto g) {
        Instant from = g.getSignUp() != null
                ? g.getSignUp().getLateAfter().toInstant()
                : g.getLateCancelHours() != null && g.getStartsAt() != null
                        ? g.getStartsAt()
                                .toInstant()
                                .minus(Duration.ofHours(g.getLateCancelHours().getValue()))
                        : null;
        return from != null && !clock.instant().isBefore(from);
    }

    /** The game's sheet as this account sees it in the app. */
    private GameDetailDto sheet(UUID me, Chat chat, UUID game) {
        return reading.execute(
                s -> sheets.of(roster.visible(me, game), me, chat.romanian() ? Language.ro : Language.en));
    }

    private String answerSignUp(UUID me, Chat chat, Map<String, Object> in) {
        if (!(in.get("coming") instanceof Boolean coming)) {
            throw new Assistant.Refused("coming must be true or false.");
        }
        UUID id = id(in, "game_id");
        GameDetailDto g = sheet(me, chat, id);
        boolean hasSpot = g.getMyStatus() == MyGameStatusDto.ACCEPTED || g.getMyStatus() == MyGameStatusDto.TO_CONFIRM;
        if (hasSpot && !coming) {
            throw new Assistant.Refused("The player has a spot in this game. Call leave_game, which asks them first.");
        }
        if (g.getMyStatus() == MyGameStatusDto.TO_CONFIRM) {
            roster.confirm(me, id);
        } else if (g.getGroupId() == null) {
            throw new Assistant.Refused("This is not a game of a group. Call ask_to_join.");
        } else if (coming) {
            signUps.signUp(me, id, in.get("position_id") instanceof String p && !p.isBlank() ? p : null);
        } else {
            signUps.declineThisWeek(me, id);
        }
        return json.writeValueAsString(details(chat, sheet(me, chat, id)));
    }

    private List<Map<String, Object>> games(UUID me, Chat chat, String role) {
        return myGames.list(me, role, "upcoming", null, 2 * GAMES).getItems().stream()
                // A cancelled one is only listed for the money to give back.
                .filter(g -> g.getStatus() == app.courtal.api.model.GameStatusDto.SCHEDULED)
                .map(g -> {
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("game_id", g.getId().toString());
                    out.put("title", g.getTitle());
                    out.put("when", when(chat, g.getStartsAt(), null));
                    out.put("venue", g.getVenue().getName());
                    out.put("players", g.getFilled() + " of " + g.getTotal());
                    if (role.equals("organised")) {
                        out.put("waiting_for_an_answer", g.getWaitingRequests());
                    } else {
                        out.put("organiser", g.getOrganiserFirstName());
                        out.put(
                                "player_is",
                                g.getMyStatus() == null
                                        ? "asked whether they come, no answer yet"
                                        : g.getMyStatus().getValue());
                    }
                    return out;
                })
                .toList();
    }

    /** A game's sheet, with first names only. */
    private Map<String, Object> details(Chat chat, GameDetailDto g) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("game_id", g.getId().toString());
        out.put("title", g.getTitle());
        out.put("status", g.getStatus().getValue());
        out.put("when", when(chat, g.getStartsAt(), g.getLengthMinutes()));
        out.put("venue", g.getVenue().getName());
        out.put("organiser", g.getOrganiser().getFirstName());
        out.put(
                "player_is",
                g.getMyStatus() == null ? "not in it" : g.getMyStatus().getValue());
        if (g.getMyReservePlace() != null) {
            out.put("place_among_the_reserves", g.getMyReservePlace());
        }
        out.put(
                "players",
                g.getPlayers().stream()
                        .filter(p -> !Boolean.TRUE.equals(p.getLeftLate()))
                        .map(p -> p.getFirstName()
                                + (p.getPositionId() == null ? "" : ", " + position(chat, p.getPositionId())))
                        .toList());
        out.put(
                "free_spots",
                g.getOpenPositions().stream()
                        .map(p -> p.getPositionId() == null
                                ? Map.of("free", p.getOpen())
                                : Map.of(
                                        "position_id",
                                        p.getPositionId(),
                                        "name",
                                        position(chat, p.getPositionId()),
                                        "free",
                                        p.getOpen()))
                        .toList());
        if (g.getSignUp() != null) {
            out.put("sign_up", g.getSignUp().getState().getValue());
        }
        if (g.getSignUp() != null || g.getLateCancelHours() != null) {
            out.put("leaving_now_counts_as_late", late(g));
        }
        if (g.getNotes() != null) {
            out.put("notes_from_the_organiser", g.getNotes());
        }
        if (g.getRequests() != null) {
            out.put(
                    "requests",
                    g.getRequests().stream()
                            .map(r -> {
                                Map<String, Object> one = new LinkedHashMap<>();
                                one.put("request_id", r.getMembershipId().toString());
                                one.put("first_name", r.getPlayer().getFirstName());
                                if (r.getPlayer().getLevel() != null) {
                                    one.put("level", r.getPlayer().getLevel() + " out of 7");
                                }
                                if (r.getPositionId() != null) {
                                    one.put("position", position(chat, r.getPositionId()));
                                }
                                return one;
                            })
                            .toList());
        }
        return out;
    }

    private static String when(Chat chat, OffsetDateTime startsAt, Integer minutes) {
        if (startsAt == null) {
            return Texts.t(chat, "time not set yet", "ora nu e stabilită încă");
        }
        Instant start = startsAt.toInstant();
        return Texts.day(chat, Texts.localDay(start)) + ", "
                + (minutes == null ? Texts.time(start) : Texts.hours(start, start.plusSeconds(minutes * 60L)));
    }

    private static LocalDate day(Map<String, Object> in, String key) {
        if (in.get(key) == null) {
            return null;
        }
        try {
            return LocalDate.parse(String.valueOf(in.get(key)));
        } catch (DateTimeParseException e) {
            throw new Assistant.Refused(key + " must be YYYY-MM-DD.");
        }
    }

    private String find(UUID me, Chat chat, Map<String, Object> in) {
        UUID changed = in.get("request_id") == null ? null : id(in, "request_id");
        MatchRequestDto before = changed == null ? null : requests.get(me, changed);
        Object city = in.get("city") != null
                ? city(jdbc, in.get("city").toString())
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

    /** The others in a game have to know who it is. */
    private void checkNamed(UUID me) {
        String name = jdbc.queryForObject("SELECT first_name FROM users WHERE id = ?", String.class, me);
        if (name == null || name.isBlank()) {
            throw new Assistant.Refused(
                    "Their account has no name yet, so other players would not know who they are. Tell the player to add "
                            + "it at " + webUrl + "/profile first.");
        }
    }

    private String ask(UUID me, Map<String, Object> in) {
        checkNamed(me);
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

    static UUID id(Map<String, Object> in, String key) {
        try {
            return UUID.fromString(String.valueOf(in.get(key)));
        } catch (IllegalArgumentException e) {
            throw new Assistant.Refused(key + " must be an id from another tool's answer.");
        }
    }
}
