package app.courtal.whatsapp;

import app.courtal.api.model.GameCourtDto;
import app.courtal.api.model.GameDto;
import app.courtal.api.model.GameInputDto;
import app.courtal.api.model.GameStatusDto;
import app.courtal.api.model.SeriesStatusDto;
import app.courtal.common.error.ApiException;
import app.courtal.game.Game;
import app.courtal.game.GameForms;
import app.courtal.game.GameMapper;
import app.courtal.game.GameService;
import app.courtal.management.CalendarStore;
import app.courtal.management.CourtMembers;
import app.courtal.management.PlayerBookings;
import app.courtal.management.PlayerBookings.Time;
import app.courtal.reference.ReferenceData;
import app.courtal.user.Language;
import app.courtal.whatsapp.LanguageModel.ToolSpec;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Organising a game in the chat (COURTAL-284). What the player says becomes the form the app sends, so the same rules
 * hold. The bot repeats it, with the court's price, and makes, changes or cancels the game only after a yes.
 */
@Component
class OrganiseTools {

    private static final Map<String, Object> ID = Map.of("type", "string");

    private static final Map<String, Object> DETAILS = Map.of(
            "level", Map.of("type", "string", "enum", List.of("beg", "int", "adv")),
            "day", Map.of("type", "string", "description", "YYYY-MM-DD, from today to 6 days ahead"),
            "start", Map.of("type", "string", "description", "HH:mm, on the hour or half hour"),
            "length_minutes", Map.of("type", "integer", "enum", List.of(60, 90, 120)),
            "place", Map.of("type", "string", "description", "Where, as the player said it"),
            "open_to_everyone",
                    Map.of(
                            "type",
                            "boolean",
                            "description",
                            "true only if the player wants people they do not know to ask for a spot"),
            "open_positions",
                    Map.of(
                            "type",
                            "array",
                            "items",
                            Map.of("type", "string"),
                            "description",
                            "Position ids strangers may ask for, only if the player named positions"),
            "notes", Map.of("type", "string", "description", "Notes for the players, only if the player gave any"));

    static final List<ToolSpec> TOOLS = List.of(
            new ToolSpec(
                    "organise_game",
                    "Make a game at a set day, time and place. The bot repeats the details and asks the player; write "
                            + "nothing after it. Intermediate level and 90 minutes unless the player says otherwise.",
                    with(Map.of(
                            "sport", Map.of("type", "string", "description", "A sport id from the context"),
                            "format",
                                    Map.of(
                                            "type",
                                            "string",
                                            "description",
                                            "Such as singles, doubles, 5v5; when it is wrong or missing the tool says "
                                                    + "which there are"),
                            "friends",
                                    Map.of(
                                            "type",
                                            "array",
                                            "items",
                                            Map.of("type", "string"),
                                            "description",
                                            "First names of people who already play, besides the player"),
                            "book_court",
                                    Map.of(
                                            "type",
                                            "boolean",
                                            "description",
                                            "Whether to book the venue's court with the game; only what the player "
                                                    + "said"),
                            "city",
                                    Map.of(
                                            "type",
                                            "string",
                                            "description",
                                            "The town's name, only if the player named another town"))),
                    List.of("sport", "day", "start", "place")),
            new ToolSpec(
                    "change_game",
                    "Change a game the player organises: give only what changes. A court booked for it moves along. The "
                            + "bot asks the player first; write nothing after it.",
                    with(Map.of("game_id", ID)),
                    List.of("game_id")),
            new ToolSpec(
                    "cancel_game",
                    "Cancel a game the player organises. The bot asks the player first; write nothing after it.",
                    Map.of(
                            "game_id",
                            ID,
                            "cancel_court",
                            Map.of(
                                    "type",
                                    "boolean",
                                    "description",
                                    "When a court is booked for it: cancel that too, or keep it"),
                            "end_series",
                            Map.of(
                                    "type",
                                    "boolean",
                                    "description",
                                    "When the game repeats: true to stop the later games too, false for only this one")),
                    List.of("game_id")),
            new ToolSpec(
                    "invite_message",
                    "The ready-made message with the link of a game the player organises, to send to friends.",
                    Map.of("game_id", ID),
                    List.of("game_id")));

    static final Set<String> ASKED_FIRST = Set.of("organise_game", "change_game", "cancel_game");

    private final GameService games;
    private final GameForms forms;
    private final GameMapper mapper;
    private final ReferenceData reference;
    private final CalendarStore store;
    private final PlayerBookings bookings;
    private final CourtMembers members;
    private final InAppCalendar calendar;
    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final TransactionTemplate reading;

    OrganiseTools(
            GameService games,
            GameForms forms,
            GameMapper mapper,
            ReferenceData reference,
            CalendarStore store,
            PlayerBookings bookings,
            CourtMembers members,
            InAppCalendar calendar,
            JdbcTemplate jdbc,
            JsonMapper json,
            PlatformTransactionManager transactions) {
        this.games = games;
        this.forms = forms;
        this.mapper = mapper;
        this.reference = reference;
        this.store = store;
        this.bookings = bookings;
        this.members = members;
        this.calendar = calendar;
        this.jdbc = jdbc;
        this.json = json;
        this.reading = new TransactionTemplate(transactions);
        this.reading.setReadOnly(true);
    }

    private static Map<String, Object> with(Map<String, Object> more) {
        Map<String, Object> all = new LinkedHashMap<>(more);
        all.putAll(DETAILS);
        return Map.copyOf(all);
    }

    /** What the bot asks before it does something, and what it then does: {@code input} is ready to be sent. */
    record Question(String text, Map<String, Object> input) {}

    Question question(UUID me, Chat chat, String tool, Map<String, Object> in) {
        return switch (tool) {
            case "organise_game" -> organise(me, chat, in);
            case "change_game" -> change(me, chat, in);
            case "cancel_game" -> cancel(me, chat, in);
            default -> throw new Assistant.Refused("There is no tool called " + tool + ".");
        };
    }

    /** Does what the player agreed to, and returns what to tell them. */
    List<String> perform(UUID me, Chat chat, Chat.Pending agreed) {
        Map<String, Object> in = agreed.input();
        String language = chat.romanian() ? "ro" : "en";
        return switch (agreed.tool()) {
            case "organise_game" -> {
                Game made = games.create(me, form(in));
                yield List.of(
                        Texts.t(
                                chat,
                                "Done, your game is on. Send the message below to your friends.",
                                "Gata, jocul e făcut. Trimite mesajul de mai jos prietenilor tăi."),
                        forms.invite(me, made.getId(), language));
            }
            case "change_game" -> {
                games.update(me, UUID.fromString((String) in.get("gameId")), form(in));
                yield List.of(Texts.t(chat, "Done, the game is changed.", "Gata, am schimbat jocul."));
            }
            case "cancel_game" -> {
                boolean court = Boolean.TRUE.equals(in.get("cancelCourt"));
                boolean series = Boolean.TRUE.equals(in.get("endSeries"));
                games.cancel(me, UUID.fromString((String) in.get("gameId")), court, series);
                String done = court
                        ? Texts.t(
                                chat, "Done, I cancelled the game and the court.", "Gata, am anulat jocul și terenul.")
                        : Texts.t(chat, "Done, I cancelled the game.", "Gata, am anulat jocul.");
                yield List.of(
                        series
                                ? done + Texts.t(chat, " No more games are added.", " Nu se mai adaugă alte jocuri.")
                                : done);
            }
            default -> throw new IllegalStateException("Nothing does " + agreed.tool());
        };
    }

    /** What to tell a player when something they agreed to could not be done after all. */
    static String failed(Chat chat, ApiException e) {
        String type = e.type().toString();
        type = type.substring(type.lastIndexOf('/') + 1);
        return switch (type) {
            case "slot-taken", "price-changed" ->
                Texts.t(
                        chat,
                        "That didn't work: the court's time or price has just changed. Tell me again when you want to "
                                + "play.",
                        "Nu a mers: ora sau prețul terenului tocmai s-a schimbat. Spune-mi din nou când vrei să joci.");
            case "too-late-to-change" ->
                Texts.t(
                        chat,
                        "It's too late to change the court here, so I left the game as it was. Call the venue.",
                        "E prea târziu să schimb terenul de aici, așa că am lăsat jocul cum era. Sună la bază.");
            default ->
                Texts.t(
                        chat,
                        "That didn't work: something has changed since. Ask me again.",
                        "Nu a mers: s-a schimbat ceva între timp. Întreabă-mă din nou.");
        };
    }

    String invite(UUID me, Chat chat, Map<String, Object> in) {
        return "Send the player this message word for word, with nothing before or after it:\n"
                + forms.invite(me, GameTools.id(in, "game_id"), chat.romanian() ? "ro" : "en");
    }

    // ---------------------------------------------------------------- the three questions

    private Question organise(UUID me, Chat chat, Map<String, Object> in) {
        String sport = String.valueOf(in.get("sport"));
        Map<String, Object> form = new HashMap<>();
        form.put("sportId", sport);
        form.put("formatId", format(sport, in.get("format")));
        form.put(
                "cityId",
                in.get("city") instanceof String c
                        ? GameTools.city(jdbc, c)
                        : jdbc.queryForObject("SELECT city_id FROM users WHERE id = ?", String.class, me));
        form.put("levelId", "int");
        form.put("lengthMinutes", 90);
        form.put("candidateDays", List.of());
        form.put("timeWindowIds", List.of());
        form.put("court", "have");
        form.put("repeat", "once");
        form.put("linkJoin", "instant");
        form.put("positionsEnabled", in.get("open_positions") instanceof List<?> l && !l.isEmpty());
        form.put("openToEveryone", false);
        form.put("publicPositionIds", List.of());
        List<Map<String, Object>> friends = new ArrayList<>();
        if (in.get("friends") instanceof List<?> names) {
            if (!names.isEmpty() && Boolean.TRUE.equals(form.get("positionsEnabled"))) {
                throw new Assistant.Refused(
                        "With positions, friends are added in Courtal once the game is made. Leave friends out, and "
                                + "tell the player so.");
            }
            names.forEach(n -> friends.add(Map.of("name", String.valueOf(n))));
        }
        form.put("namedPlayers", friends);
        details(form, in);
        GameInputDto input = form(form);
        games.check(me, input);
        String court = court(me, chat, form, in.get("book_court"));
        String asked = Texts.t(chat, "Shall I make this game? ", "Fac jocul acesta? ")
                + summary(chat, input)
                + (friends.isEmpty()
                        ? ""
                        : Texts.t(chat, " With you: ", " Cu tine: ")
                                + String.join(
                                        ", ",
                                        friends.stream()
                                                .map(f -> (String) f.get("name"))
                                                .toList())
                                + ".")
                + court
                + who(chat, input);
        return new Question(asked, form);
    }

    private Question change(UUID me, Chat chat, Map<String, Object> in) {
        UUID id = GameTools.id(in, "game_id");
        GameDto game = game(me, chat, id);
        Map<String, Object> form =
                new HashMap<>(json.convertValue(forms.of(me, id), new TypeReference<Map<String, Object>>() {}));
        Map<String, Object> before = new HashMap<>(form);
        details(form, in);
        if (form.equals(before)) {
            throw new Assistant.Refused("Nothing would change. Ask the player what to change.");
        }
        form.put("gameId", id.toString());
        GameInputDto input = form(form);
        games.check(me, input);
        String court = "";
        GameCourtDto booked = game.getCourtBooking();
        boolean samePlace = Objects.equals(before.get("venueId"), form.get("venueId"));
        boolean sameTime = List.of("day", "startTime", "lengthMinutes").stream()
                .allMatch(k -> Objects.equals(before.get(k), form.get(k)));
        if (booked != null && !samePlace) {
            throw new Assistant.Refused(
                    "A court is booked for this game at its venue. To play elsewhere, the player changes the game in "
                            + "Courtal, where they choose what happens to the court.");
        }
        if (booked != null && !sameTime) {
            CalendarStore.Booking own = store.booking(booked.getBookingId()).orElseThrow();
            CalendarStore.Venue venue = store.venue(own.venueId()).orElseThrow();
            int price = price(me, venue, input, own);
            form.put("courtBooking", Map.of("action", "move", "priceRon", price));
            court = Texts.t(chat, " The court moves too: ", " Mut și terenul: ") + Texts.lei(chat, price) + ".";
        }
        return new Question(
                Texts.t(chat, "Shall I change the game to this? ", "Schimb jocul așa? ")
                        + summary(chat, input)
                        + court
                        + who(chat, input),
                form);
    }

    private Question cancel(UUID me, Chat chat, Map<String, Object> in) {
        UUID id = GameTools.id(in, "game_id");
        GameDto game = game(me, chat, id);
        boolean court = Boolean.TRUE.equals(in.get("cancel_court"));
        String more = "";
        if (game.getCourtBooking() != null) {
            if (!(in.get("cancel_court") instanceof Boolean)) {
                throw new Assistant.Refused("A court is booked for this game. Ask the player whether to cancel the "
                        + "court too, then call again with cancel_court.");
            }
            more = court
                    ? Texts.t(chat, " The court is cancelled too.", " Anulez și terenul.")
                    : Texts.t(chat, " You keep the court.", " Terenul rămâne rezervat pentru tine.");
        }
        boolean endSeries = Boolean.TRUE.equals(in.get("end_series"));
        if (game.getSeries() != null && game.getSeries().getStatus() != SeriesStatusDto.ENDED) {
            if (!(in.get("end_series") instanceof Boolean)) {
                throw new Assistant.Refused("This game repeats. Ask the player whether to cancel only this one or the "
                        + "later ones too, then call again with end_series.");
            }
            more += endSeries
                    ? Texts.t(chat, " The later games stop too.", " Se opresc și jocurile următoare.")
                    : Texts.t(chat, " The later games stay.", " Jocurile următoare rămân.");
        } else {
            endSeries = false;
        }
        return new Question(
                Texts.t(chat, "Cancel this game? ", "Anulez jocul acesta? ")
                        + summary(
                                chat,
                                form(json.convertValue(forms.of(me, id), new TypeReference<Map<String, Object>>() {})))
                        + more,
                Map.of(
                        "gameId",
                        id.toString(),
                        "cancelCourt",
                        court && game.getCourtBooking() != null,
                        "endSeries",
                        endSeries));
    }

    /** The player's own game, still ahead. */
    private GameDto game(UUID me, Chat chat, UUID id) {
        GameDto game =
                reading.execute(s -> mapper.toDto(games.get(me, id), chat.romanian() ? Language.ro : Language.en));
        if (game.getStatus() != GameStatusDto.SCHEDULED) {
            throw new Assistant.Refused("This game is " + game.getStatus().getValue() + ".");
        }
        return game;
    }

    // ---------------------------------------------------------------- the form

    /** Puts what the player said over what the form has. */
    private void details(Map<String, Object> form, Map<String, Object> in) {
        if (in.get("level") != null) {
            form.put("levelId", in.get("level"));
        }
        if (in.get("day") != null) {
            form.put("day", in.get("day"));
        }
        if (in.get("start") != null) {
            form.put("startTime", in.get("start"));
        }
        if (form.get("day") != null && form.get("startTime") != null) {
            // Also for a game that had only days and times of day so far.
            form.put("court", "have");
            form.put("candidateDays", List.of());
            form.put("timeWindowIds", List.of());
        }
        if (in.get("length_minutes") != null) {
            form.put("lengthMinutes", in.get("length_minutes"));
        }
        if (in.get("notes") instanceof String notes) {
            form.put("notes", notes);
        }
        if (in.get("place") instanceof String place && !place.isBlank()) {
            place(form, place.trim());
        }
        List<?> positions = in.get("open_positions") instanceof List<?> l ? l : List.of();
        if (!positions.isEmpty()) {
            form.put("openToEveryone", true);
            form.put("publicPositionIds", positions);
        } else if (in.get("open_to_everyone") instanceof Boolean open) {
            if (open && Boolean.TRUE.equals(form.get("positionsEnabled"))) {
                throw new Assistant.Refused(
                        "Say which positions strangers may ask for, in open_positions: " + positionsOf(form) + ".");
            }
            form.put("openToEveryone", open);
            form.put("publicPositionIds", List.of());
        }
    }

    /** One of Courtal's venues when the name fits exactly one; otherwise the place as the player said it. */
    private void place(Map<String, Object> form, String said) {
        record Named(String id, String name) {}
        String wanted = Texts.fold(said);
        List<Named> found = jdbc
                .query(
                        """
                        SELECT v.id, v.name, v.short_name FROM venues v
                        JOIN venue_sports s ON s.venue_id = v.id AND s.sport_id = ?
                        WHERE v.city_id = ? ORDER BY v.name
                        """,
                        (rs, i) -> List.of(rs.getString("id"), rs.getString("name"), rs.getString("short_name")),
                        form.get("sportId"),
                        form.get("cityId"))
                .stream()
                .filter(v -> wanted.length() > 2
                        && (Texts.fold(v.get(1)).contains(wanted)
                                || Texts.fold(v.get(2)).contains(wanted)
                                || wanted.contains(Texts.fold(v.get(2)))))
                .map(v -> new Named(v.get(0), v.get(1)))
                .toList();
        if (found.size() > 1) {
            throw new Assistant.Refused("More than one venue fits. Ask which: "
                    + String.join("; ", found.stream().map(Named::name).toList()) + ".");
        }
        form.put("venueId", found.isEmpty() ? null : found.getFirst().id());
        form.put("customVenueName", found.isEmpty() ? said : null);
    }

    private String format(String sport, Object wanted) {
        List<String> all =
                jdbc.queryForList("SELECT id FROM formats WHERE sport_id = ? ORDER BY sort_order", String.class, sport);
        if (all.isEmpty()) {
            throw new Assistant.Refused("Choose a sport from the context.");
        }
        if (all.size() == 1) {
            return all.getFirst();
        }
        if (wanted == null || !all.contains(wanted.toString())) {
            throw new Assistant.Refused("Ask which format: " + String.join(", ", all) + ".");
        }
        return wanted.toString();
    }

    private String positionsOf(Map<String, Object> form) {
        return String.join(
                ", ",
                reference.formatPositions((String) form.get("sportId"), (String) form.get("formatId")).stream()
                        .map(ReferenceData.FormatPosition::positionId)
                        .toList());
    }

    private GameInputDto form(Map<String, Object> form) {
        Map<String, Object> fields = new HashMap<>(form);
        fields.remove("gameId");
        try {
            LocalDate.parse(String.valueOf(fields.getOrDefault("day", "2000-01-01")));
            LocalTime.parse(String.valueOf(fields.getOrDefault("startTime", "10:00")));
        } catch (DateTimeParseException e) {
            if (fields.get("day") != null && fields.get("startTime") != null) {
                throw new Assistant.Refused("day must be YYYY-MM-DD and start HH:mm.");
            }
        }
        try {
            return json.convertValue(fields, GameInputDto.class);
        } catch (JacksonException | IllegalArgumentException e) {
            throw new Assistant.Refused("Check the values: level is beg, int or adv, and the length 60, 90 or 120.");
        }
    }

    // ---------------------------------------------------------------- the court

    /** Adds the court to the form, when the player has one for that time or wants one; returns what to say of it. */
    private String court(UUID me, Chat chat, Map<String, Object> form, Object book) {
        GameInputDto input = form(form);
        if (input.getVenueId() == null) {
            return "";
        }
        Instant start = startOf(input);
        Optional<VenueCalendar.Booking> mine = calendar.forAccount(me).upcoming(null).stream()
                .filter(b -> b.startsAt().equals(start)
                        && b.endsAt()
                                .equals(start.plusSeconds(
                                        input.getLengthMinutes().getValue() * 60L))
                        && b.sportId().equals(input.getSportId())
                        && store.venue(b.venueId())
                                .filter(v -> input.getVenueId().equals(v.courtalVenueId()))
                                .isPresent()
                        && freeOfGames(b.id()))
                .findFirst();
        if (mine.isPresent()) {
            form.put(
                    "courtBooking",
                    Map.of("action", "use", "bookingId", mine.get().id().toString()));
            return Texts.t(chat, " On the court you booked: ", " Pe terenul rezervat de tine: ")
                    + mine.get().courtName() + ".";
        }
        Optional<CalendarStore.Venue> venue = store.appVenues().stream()
                .filter(v -> input.getVenueId().equals(v.courtalVenueId()))
                .findFirst();
        if (venue.isEmpty()) {
            if (Boolean.TRUE.equals(book)) {
                throw new Assistant.Refused("This venue's courts cannot be booked with a game. Offer to make the game "
                        + "without a court.");
            }
            return Texts.t(chat, " Without a court booked.", " Fără teren rezervat.");
        }
        if (!(book instanceof Boolean wanted)) {
            throw new Assistant.Refused("This venue's courts can be booked together with the game. Ask the player "
                    + "whether to book one, then call again with book_court.");
        }
        if (!wanted) {
            return Texts.t(chat, " Without a court booked.", " Fără teren rezervat.");
        }
        int price = price(me, venue.get(), input, null);
        form.put(
                "courtBooking",
                Map.of(
                        "action",
                        "book",
                        "priceRon",
                        price,
                        "idempotencyKey",
                        UUID.randomUUID().toString()));
        return Texts.t(chat, " I also book the court: ", " Rezerv și terenul: ")
                + Texts.lei(chat, price)
                + Texts.t(chat, ", paid at the venue.", ", plătești la bază.");
    }

    /** Whether no other game is played on this booking. */
    private boolean freeOfGames(UUID booking) {
        return jdbc.queryForList("SELECT id FROM games WHERE court_booking_id = ?", UUID.class, booking)
                .isEmpty();
    }

    /** What the court costs at the game's time, if one is free then. */
    private int price(UUID me, CalendarStore.Venue venue, GameInputDto input, CalendarStore.Booking moving) {
        int length = input.getLengthMinutes().getValue();
        if (!venue.lengthsMinutes().contains(length)) {
            throw new Assistant.Refused("Lengths at " + venue.name() + " are " + venue.lengthsMinutes() + " minutes.");
        }
        Instant start = startOf(input);
        boolean member =
                members.on(venue.id(), bookings.inApp(me).phone(), start).isPresent();
        List<Time> times = bookings.times(venue, input.getDay(), input.getSportId(), length, member, moving);
        return times.stream()
                .filter(t -> t.startsAt().equals(start) && t.priceRon() != null)
                .findFirst()
                .map(Time::priceRon)
                .orElseThrow(() -> {
                    List<String> free = times.stream()
                            .filter(t -> t.priceRon() != null)
                            .map(t -> Texts.time(t.startsAt()))
                            .toList();
                    return new Assistant.Refused("No court is free then for " + length + " minutes. Free starts that "
                            + "day: " + (free.isEmpty() ? "none" : String.join(", ", free)) + ".");
                });
    }

    private static Instant startOf(GameInputDto input) {
        return input.getDay()
                .atTime(LocalTime.parse(input.getStartTime()))
                .atZone(Texts.ZONE)
                .toInstant();
    }

    // ---------------------------------------------------------------- the words

    /** "Tenis simplu, nivel mediu, joi 17 decembrie, 19:00-20:30, la Baza Sportivă." */
    private String summary(Chat chat, GameInputDto g) {
        boolean ro = chat.romanian();
        String level = jdbc.queryForObject(
                "SELECT " + (ro ? "name_ro" : "name_en") + " FROM levels WHERE id = ?",
                String.class,
                g.getLevelId().getValue());
        String place = g.getVenueId() != null ? reference.venueName(g.getVenueId()) : g.getCustomVenueName();
        String when;
        if (g.getDay() == null || g.getStartTime() == null) {
            when = Texts.t(chat, "time not set yet", "ora nu e stabilită încă");
        } else {
            Instant start = startOf(g);
            when = Texts.day(chat, g.getDay()) + ", "
                    + Texts.hours(start, start.plusSeconds(g.getLengthMinutes().getValue() * 60L));
        }
        return reference.formatTitle(g.getSportId(), g.getFormatId(), ro)
                + (ro ? ", nivel " + level.toLowerCase() : ", " + level.toLowerCase() + " level")
                + ", " + when + (place == null ? "" : Texts.t(chat, ", at ", ", la ") + place) + "."
                + (g.getNotes() == null || g.getNotes().isBlank()
                        ? ""
                        : Texts.t(chat, " Notes: ", " Note: ")
                                + g.getNotes().strip()
                                + (g.getNotes().strip().matches("(?s).*[.?!]") ? "" : "."));
    }

    private String who(Chat chat, GameInputDto g) {
        if (!g.getOpenToEveryone()) {
            return Texts.t(chat, " Only people with your link can join.", " Intră doar cine are linkul de la tine.");
        }
        if (g.getPublicPositionIds().isEmpty()) {
            return Texts.t(chat, " Anyone in Courtal can ask for a spot.", " Oricine din Courtal poate cere un loc.");
        }
        String column = chat.romanian() ? "singular_ro" : "singular_en";
        String names = String.join(
                ", ",
                g.getPublicPositionIds().stream()
                        .map(p -> jdbc.queryForObject(
                                "SELECT " + column + " FROM positions WHERE id = ?", String.class, p))
                        .toList());
        return Texts.t(chat, " Anyone in Courtal can ask to play as: ", " Oricine din Courtal poate cere un loc de: ")
                + names + ".";
    }
}
