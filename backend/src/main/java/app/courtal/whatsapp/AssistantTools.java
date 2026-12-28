package app.courtal.whatsapp;

import app.courtal.whatsapp.Assistant.Kind;
import app.courtal.whatsapp.Assistant.Refused;
import app.courtal.whatsapp.Assistant.Result;
import app.courtal.whatsapp.LanguageModel.ToolAnswer;
import app.courtal.whatsapp.LanguageModel.ToolCall;
import app.courtal.whatsapp.LanguageModel.ToolSpec;
import app.courtal.whatsapp.VenueCalendar.Booking;
import app.courtal.whatsapp.VenueCalendar.Slot;
import app.courtal.whatsapp.VenueCalendar.Venue;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import tools.jackson.databind.json.JsonMapper;

/**
 * What a language model can do for a player, and every rule about it (COURTAL-302): the same for a WhatsApp number and
 * for a signed-in account, so both get the same answers. The model only picks a tool; who the player is comes from the
 * {@link Session}, never from the model, and it is never given a phone number, an email or another player's data.
 */
class AssistantTools {

    static final String OFF_TOPIC = "off_topic";

    static final List<ToolSpec> TOOLS = List.of(
            new ToolSpec(
                    "find_venue",
                    "Find venues that take bookings by WhatsApp, by name, also a part of it or one with mistakes. Returns each venue's id, "
                            + "name, sports, lengths in minutes and how many days ahead it can be booked.",
                    Map.of("name", Map.of("type", "string", "description", "The venue's name as the player wrote it")),
                    List.of("name")),
            new ToolSpec(
                    "free_times",
                    "The free start times at a venue on one day, for a sport and a length.",
                    Map.of(
                            "venue_id", Map.of("type", "string"),
                            "date", Map.of("type", "string", "description", "YYYY-MM-DD"),
                            "sport", Map.of("type", "string", "description", "A sport id from the venue's sports"),
                            "length_minutes", Map.of("type", "integer")),
                    List.of("venue_id", "date", "sport", "length_minutes")),
            new ToolSpec(
                    "venue_info",
                    "What is known about a venue: its address, its own description, its courts with their opening "
                            + "hours for the week from the date on, and what an hour costs on the date, for everyone "
                            + "and for members of the venue.",
                    Map.of(
                            "venue_id", Map.of("type", "string"),
                            "date", Map.of("type", "string", "description", "YYYY-MM-DD; today when left out")),
                    List.of("venue_id")),
            new ToolSpec(
                    "book",
                    "Book a court for the player straight away. Checks that the time is free; if it is not, says "
                            + "which times are. On success the bot tells the player; write nothing after it.",
                    Map.of(
                            "venue_id", Map.of("type", "string"),
                            "date", Map.of("type", "string", "description", "YYYY-MM-DD"),
                            "start", Map.of("type", "string", "description", "HH:mm, 24-hour"),
                            "sport", Map.of("type", "string"),
                            "length_minutes", Map.of("type", "integer"),
                            "name",
                                    Map.of(
                                            "type",
                                            "string",
                                            "description",
                                            "Only if the player said what name to book under")),
                    List.of("venue_id", "date", "start", "sport", "length_minutes")),
            new ToolSpec("my_bookings", "The player's upcoming bookings, with their ids.", Map.of(), List.of()),
            new ToolSpec(
                    "move_booking",
                    "Move one of the player's bookings to another day or time at the same venue. Books the new time "
                            + "first, then cancels the old one. On success the bot tells the player; write nothing "
                            + "after it.",
                    Map.of(
                            "booking_id", Map.of("type", "string", "description", "An id from my_bookings"),
                            "date", Map.of("type", "string", "description", "YYYY-MM-DD"),
                            "start", Map.of("type", "string", "description", "HH:mm, 24-hour"),
                            "length_minutes",
                                    Map.of(
                                            "type",
                                            "integer",
                                            "description",
                                            "Only if the player asked for another length")),
                    List.of("booking_id", "date", "start")),
            new ToolSpec(
                    "propose_cancel",
                    "Propose cancelling one of the player's bookings. The bot asks the player to confirm with a "
                            + "button; write nothing after it.",
                    Map.of("booking_id", Map.of("type", "string")),
                    List.of("booking_id")),
            new ToolSpec(
                    "cancel_booking",
                    "Cancel a booking the player has just agreed to cancel, when the context says the bot is waiting "
                            + "for that answer. On success the bot tells the player; write nothing after it.",
                    Map.of("booking_id", Map.of("type", "string")),
                    List.of("booking_id")),
            new ToolSpec(
                    "set_reminders",
                    "Turn the reminders of the player's bookings on or off, for all of them. The bot tells the player; "
                            + "write nothing after it.",
                    Map.of("on", Map.of("type", "boolean")),
                    List.of("on")),
            new ToolSpec(
                    OFF_TOPIC,
                    "The message asks for something that is not about Courtal. The bot answers the player; write "
                            + "nothing.",
                    Map.of(),
                    List.of()),
            new ToolSpec(
                    "set_language",
                    "Switch the bot to the language the player writes in.",
                    Map.of("language", Map.of("type", "string", "enum", List.of("ro", "en"))),
                    List.of("language")));

    /** How many venues are named at once; with more, the assistant looks them up. */
    private static final int MOST_NAMES = 20;

    private static final String NONE_YET =
            "No venue takes bookings here yet. When the player wants a court, say so plainly.";

    /** One player and what one request of theirs found and decided. */
    static final class Session {

        final Chat chat;
        /** The venues, bookings and prices as this player has them. */
        final VenueCalendar calendar;

        final Optional<UUID> account;
        /** The same for the same request sent twice, so it books once. */
        final String requestId;

        final String profileName;
        /** What was decided: then the model has nothing more to do. */
        Result proposal;
        /** Whether the model says that nothing in the player's message is about Courtal. */
        boolean onlyOffTopic;

        private Session(
                Chat chat, VenueCalendar calendar, Optional<UUID> account, String requestId, String profileName) {
            this.chat = chat;
            this.calendar = calendar;
            this.account = account;
            this.requestId = requestId;
            this.profileName = profileName;
        }
    }

    private final VenueCalendar calendar;
    private final Texts texts;
    private final Clock clock;
    private final JsonMapper json;
    private final GameTools games;

    /** {@code games} may be null in tests: then there are only the tools about courts. */
    AssistantTools(VenueCalendar calendar, Texts texts, Clock clock, JsonMapper json, GameTools games) {
        this.calendar = calendar;
        this.texts = texts;
        this.clock = clock;
        this.json = json;
        this.games = games;
    }

    /** Someone writing from a WhatsApp number, with the account it is linked to, if any. */
    Session ofPhone(Chat chat, String requestId, String profileName) {
        Optional<UUID> account = games == null ? Optional.empty() : games.account(chat.phone);
        return new Session(chat, calendar, account, requestId, profileName);
    }

    /** The signed-in player. The chat is one without a phone number, see {@link Chat#ofAccount}. */
    Session ofAccount(UUID userId, Chat chat, String requestId) {
        return new Session(chat, calendar.forAccount(userId), Optional.of(userId), requestId, null);
    }

    /** The tools this player has: the ones about games need an account. */
    List<ToolSpec> tools(Session session) {
        return games == null || session.account.isEmpty()
                ? TOOLS
                : Stream.concat(TOOLS.stream(), GameTools.TOOLS.stream()).toList();
    }

    /** Does what the player was asked about and agreed to, and returns what to tell them. */
    List<String> perform(Session session) {
        Chat chat = session.chat;
        Optional<UUID> account = session.account;
        if (account.isEmpty()) {
            chat.pending = null;
            return List.of(Texts.t(
                    chat,
                    "This number isn't linked to a Courtal account any more.",
                    "Numărul acesta nu mai e conectat la un cont Courtal."));
        }
        return games.perform(account.get(), chat);
    }

    /** What the model needs that changes: the next days with their weekdays, the language and the chat's venue. */
    String context(Session session) {
        return context(session, true);
    }

    /** @param waiting also what waits for the player's answer, with the functions a typed chat has for it */
    String context(Session session, boolean waiting) {
        Chat chat = session.chat;
        VenueCalendar calendar = session.calendar;
        ZonedDateTime now = clock.instant().atZone(Texts.ZONE);
        LocalDate today = now.toLocalDate();
        StringBuilder s = new StringBuilder();
        s.append("Now: ")
                .append(today)
                .append(' ')
                .append(Texts.time(clock.instant()))
                .append(" in Cluj.\n");
        s.append("Next days:");
        for (int i = 0; i < 15; i++) {
            LocalDate d = today.plusDays(i);
            s.append("\n- ").append(d).append(' ').append(d.getDayOfWeek());
            if (i == 0) {
                s.append(" (today)");
            } else if (i == 1) {
                s.append(" (tomorrow)");
            }
        }
        s.append("\nPlayer's language: ")
                .append(chat.romanian() ? "Romanian" : "English")
                .append('.');
        s.append("\nName for bookings: ")
                .append(chat.name == null ? "not known yet" : "known")
                .append('.');
        Optional<Venue> venue = chat.venueId == null ? Optional.empty() : calendar.venue(chat.venueId);
        if (waiting && chat.step == Chat.Step.CONFIRM && chat.startsAt != null && chat.venueId != null) {
            s.append("\nWaiting for the player's answer to this booking: venue_id ")
                    .append(chat.venueId)
                    .append(", date ")
                    .append(Texts.localDay(chat.startsAt))
                    .append(", start ")
                    .append(Texts.time(chat.startsAt))
                    .append(", sport ")
                    .append(chat.sportId)
                    .append(", length_minutes ")
                    .append(chat.lengthMinutes)
                    .append(". If they agree in any words, call book with these details.");
        }
        if (waiting && chat.pendingCancel != null) {
            s.append("\nWaiting for the player's answer to cancelling booking ")
                    .append(chat.pendingCancel)
                    .append(". If they agree in any words, call cancel_booking with it.");
        }
        if (waiting && chat.pending != null) {
            s.append("\nWaiting for the player's answer to: \"")
                    .append(chat.pending.question())
                    .append("\" If they agree in any words, call confirm_action.");
        }
        List<VenueNames.Name> names = calendar.names();
        s.append('\n');
        if (names.isEmpty()) {
            s.append(NONE_YET);
        } else if (names.size() <= MOST_NAMES) {
            s.append("Venues that can be booked here: ")
                    .append(names.stream().map(VenueNames.Name::name).collect(Collectors.joining("; ")))
                    .append('.');
        } else {
            s.append(names.size()).append(" venues can be booked here; find_venue finds them by name.");
        }
        s.append("\nVenue in this chat: ")
                .append(venue.map(v -> json.writeValueAsString(describe(chat, v)))
                        .orElse("none yet"));
        if (games != null) {
            s.append('\n').append(games.context(chat, session.account));
        }
        return s.toString();
    }

    /** The names the player may say, so that they are written down right. */
    List<String> venueNames(Session session) {
        return session.calendar.names().stream()
                .limit(MOST_NAMES)
                .map(VenueNames.Name::name)
                .toList();
    }

    private Map<String, Object> describe(Chat chat, Venue v) {
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("venue_id", v.id().toString());
        d.put("name", v.name());
        List<Map<String, String>> sports = new ArrayList<>();
        for (String sport : v.sportIds()) {
            sports.add(Map.of("id", sport, "name", texts.sport(chat, sport)));
        }
        d.put("sports", sports);
        d.put("lengths_minutes", v.rules().lengthsMinutes());
        d.put("days_ahead", v.rules().maxDaysAhead());
        d.put("confirmation", v.rules().confirmation());
        return d;
    }

    ToolAnswer run(Session session, ToolCall call) {
        try {
            String answer = switch (call.name()) {
                case "find_venue" -> findVenue(session, call.input());
                case "free_times" -> freeTimes(session, call.input());
                case "venue_info" -> venueInfo(session, call.input());
                case "book" -> book(session, call.input());
                case "move_booking" -> move(session, call.input());
                case "my_bookings" -> myBookings(session);
                case "propose_cancel" -> proposeCancel(session, call.input());
                case "cancel_booking" -> cancelBooking(session, call.input());
                case "set_reminders" -> {
                    if (!(call.input().get("on") instanceof Boolean on)) {
                        throw new Refused("on must be true or false.");
                    }
                    session.proposal = new Result(on ? Kind.REMINDERS_ON : Kind.REMINDERS_OFF, null, null);
                    yield "Done. The bot tells the player. Write nothing.";
                }
                case OFF_TOPIC -> offTopic(session);
                case "set_language" -> setLanguage(session, call.input());
                default -> {
                    if (session.account.isEmpty() || !games.has(call.name())) {
                        throw new Refused("There is no tool called " + call.name() + ".");
                    }
                    UUID account = session.account.get();
                    if (GameTools.CONFIRM.equals(call.name())) {
                        if (session.chat.pending == null) {
                            throw new Refused("Nothing waits for an answer.");
                        }
                        notInterrupted(session.chat);
                        session.proposal = new Result(Kind.AGREED, null, null);
                        yield "Done. The bot tells the player. Write nothing.";
                    }
                    if (GameTools.askedFirst(call.name())) {
                        String question = games.question(account, session.chat, call.name(), call.input());
                        session.proposal = new Result(Kind.PROPOSED_ACTION, question, null);
                        yield "Proposed. The bot asks the player to confirm. Write nothing.";
                    }
                    yield games.run(account, session.chat, call.name(), call.input());
                }
            };
            if (!OFF_TOPIC.equals(call.name())) {
                session.chat.offTopic = 0;
            }
            return new ToolAnswer(call.id(), answer, false);
        } catch (Refused e) {
            return new ToolAnswer(call.id(), e.getMessage(), true);
        }
    }

    /** Whether the model is left out for now, after too many messages about other things. */
    static boolean paused(Chat chat, Clock clock) {
        return chat.pausedUntil != null && clock.instant().isBefore(chat.pausedUntil);
    }

    /**
     * The message is not about Courtal (decision D36). The answer is written here, not by the model, so nothing it was
     * talked into reaches the player; and after {@link Assistant#MAX_OFF_TOPIC} in a row the bot goes to its buttons for a while.
     */
    private String offTopic(Session session) {
        if (!session.onlyOffTopic) {
            return "Do only the part about Courtal and do not mention the rest.";
        }
        Chat chat = session.chat;
        chat.forgetLastFromPlayer();
        chat.offTopic++;
        if (chat.offTopic >= Assistant.MAX_OFF_TOPIC) {
            chat.offTopic = 0;
            chat.pausedUntil = clock.instant().plus(Assistant.PAUSE);
        }
        session.proposal = new Result(Kind.REPLY, offTopicAnswer(chat, paused(chat, clock)), null);
        return "Write nothing.";
    }

    static String offTopicAnswer(Chat chat, boolean paused) {
        if (paused) {
            return Texts.t(
                    chat,
                    "I can only talk about Courtal, so let's take a break. The buttons still work, and you can write to "
                            + "me again in half an hour.",
                    "Pot vorbi doar despre Courtal, așa că luăm o pauză. Butoanele merg în continuare, iar peste o "
                            + "jumătate de oră îmi poți scrie din nou.");
        }
        return chat.offTopic == 1
                ? Texts.t(
                        chat,
                        "I can only help with courts, bookings and games. What would you like to play, and when?",
                        "Te pot ajuta doar cu terenuri, rezervări și jocuri. Ce vrei să joci și când?")
                : Texts.t(
                        chat,
                        "That's not something I can help with here. Tell me a sport, a day and a time, and I'll look for "
                                + "a court or a game.",
                        "Cu asta nu te pot ajuta aici. Spune-mi un sport, o zi și o oră și îți caut un teren.");
    }

    private String findVenue(Session session, Map<String, Object> in) {
        String name = text(in, "name");
        List<Venue> found = new ArrayList<>();
        session.calendar.venueBySlug(Texts.fold(name).replace(' ', '-')).ifPresent(found::add);
        for (Venue v : session.calendar.searchVenues(Texts.fold(name))) {
            if (found.stream().noneMatch(f -> f.id().equals(v.id()))) {
                found.add(v);
            }
        }
        boolean guessed = found.isEmpty();
        if (guessed) {
            List<VenueNames.Name> all = session.calendar.names();
            if (all.isEmpty()) {
                return NONE_YET;
            }
            VenueNames.closest(name, all)
                    .forEach(n -> session.calendar.venue(n.id()).ifPresent(found::add));
            if (found.isEmpty()) {
                return "No venue here is called anything like \"" + name + "\". These can be booked: "
                        + all.stream()
                                .limit(MOST_NAMES)
                                .map(VenueNames.Name::name)
                                .collect(Collectors.joining("; "))
                        + ". Tell the player at most three of them and ask which one they mean. Never ask for the "
                        + "exact name.";
            }
        }
        if (found.size() == 1) {
            session.chat.venueId = found.getFirst().id();
        }
        String venues = json.writeValueAsString(
                found.stream().limit(10).map(v -> describe(session.chat, v)).toList());
        return guessed
                ? "The closest to what they said. Go on with it and say its name, or ask which one if several fit: "
                        + venues
                : venues;
    }

    private String freeTimes(Session session, Map<String, Object> in) {
        Venue venue = venue(session, in);
        String sport = sport(venue, in);
        int length = length(venue, in);
        LocalDate day = day(venue, in);
        List<String> free = session.calendar.availability(venue.id(), day, sport, length).stream()
                .map(s -> Texts.hours(s.startsAt(), s.endsAt()))
                .toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("date", day.toString());
        out.put("day", Texts.day(session.chat, day));
        out.put("free", free);
        return json.writeValueAsString(out);
    }

    private String venueInfo(Session session, Map<String, Object> in) {
        Venue venue = venue(session, in);
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        LocalDate day = today;
        if (in.get("date") != null) {
            try {
                day = LocalDate.parse(text(in, "date"));
            } catch (DateTimeParseException e) {
                throw new Refused("date must be YYYY-MM-DD.");
            }
            if (day.isBefore(today) || day.isAfter(today.plusYears(1))) {
                throw new Refused("Only days from today, " + today + ", to a year ahead are known.");
            }
        }
        Chat chat = session.chat;
        VenueCalendar.Info info = session.calendar.info(venue.id(), day);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("name", venue.name());
        out.put("address", info.address() == null ? "not known" : info.address());
        out.put("in_its_own_words", info.about() == null ? "nothing" : info.about());
        out.put("prices_are_for", Texts.day(chat, day));
        List<Map<String, Object>> courts = new ArrayList<>();
        for (VenueCalendar.CourtInfo c : info.courts()) {
            Map<String, Object> court = new LinkedHashMap<>();
            court.put("name", c.name());
            court.put(
                    "sports",
                    c.sportIds().stream().map(s -> texts.sport(chat, s)).toList());
            court.put("surface", c.surface() == null ? "not known" : c.surface());
            court.put("covered", c.indoor() == null ? "not known" : c.indoor() ? "yes" : "no");
            Map<String, String> open = new LinkedHashMap<>();
            for (VenueCalendar.DayInfo d : c.days()) {
                open.put(
                        Texts.day(chat, d.day()),
                        !d.hours().isEmpty()
                                ? String.join(", ", d.hours())
                                : d.reason() == null ? "closed" : "closed: " + d.reason());
            }
            court.put("open", open);
            List<Map<String, String>> prices = new ArrayList<>();
            for (VenueCalendar.PriceInfo p : c.prices()) {
                Map<String, String> price = new LinkedHashMap<>();
                price.put("hours", p.hours());
                // A price of 0 is one the venue has not set.
                price.put("one_hour", p.perHourRon() == 0 ? "not known" : Texts.lei(chat, p.perHourRon()));
                if (p.memberPerHourRon() != p.perHourRon()) {
                    price.put("one_hour_for_members", Texts.lei(chat, p.memberPerHourRon()));
                }
                prices.add(price);
            }
            court.put("prices", prices);
            courts.add(court);
        }
        out.put("courts", courts);
        out.put("bookable_days_ahead", venue.rules().maxDaysAhead());
        out.put("lengths_minutes", venue.rules().lengthsMinutes());
        out.put("free_to_cancel_until", venue.rules().cancelNoticeMinutes() + " minutes before the start");
        out.put("if_not_here", Texts.call(chat, venue));
        return json.writeValueAsString(out);
    }

    private String book(Session session, Map<String, Object> in) {
        Venue venue = venue(session, in);
        String sport = sport(venue, in);
        int length = length(venue, in);
        LocalDate day = day(venue, in);
        Instant startsAt = day.atTime(start(day, in)).atZone(Texts.ZONE).toInstant();
        boolean already = session.calendar.upcoming(session.chat.e164()).stream()
                .anyMatch(b -> b.venueId().equals(venue.id())
                        && b.startsAt().equals(startsAt)
                        && b.sportId().equals(sport));
        if (already) {
            throw new Refused("The player already has this booking. Tell them it is booked.");
        }
        free(session, venue, sport, day, start(day, in), length);
        Chat chat = session.chat;
        // The booking the bot was waiting on: the same key, so a tap on Rezervă after a "da" books nothing more.
        UUID waiting = chat.step == Chat.Step.CONFIRM
                        && venue.id().equals(chat.venueId)
                        && startsAt.equals(chat.startsAt)
                        && sport.equals(chat.sportId)
                        && Integer.valueOf(length).equals(chat.lengthMinutes)
                ? chat.bookingKey
                : null;
        if (waiting != null) {
            notInterrupted(chat);
        }
        chat.restart(false);
        chat.venueId = venue.id();
        chat.sportId = sport;
        chat.day = day;
        chat.lengthMinutes = length;
        chat.startsAt = startsAt;
        String name = in.get("name") instanceof String n ? n.trim() : "";
        if (!name.isEmpty()) {
            chat.name = Bot.shortened(name);
        } else if (chat.name == null && session.profileName != null) {
            chat.name = session.profileName;
        }
        chat.step = chat.name == null ? Chat.Step.NAME : Chat.Step.CONFIRM;
        // One key per message, so the same message can never book twice.
        chat.bookingKey = waiting != null ? waiting : key("book", session);
        session.proposal = new Result(Kind.BOOK, null, null);
        return "Booking it. The bot tells the player. Write nothing.";
    }

    /** Where a booking is to be moved, checked against the venue's rules but not against its calendar. */
    private record Move(Booking old, Venue venue, LocalDate day, LocalTime start, int length) {

        Instant startsAt() {
            return day.atTime(start).atZone(Texts.ZONE).toInstant();
        }
    }

    private Move moveOf(Session session, Map<String, Object> in) {
        UUID id;
        try {
            id = UUID.fromString(text(in, "booking_id"));
        } catch (IllegalArgumentException e) {
            throw new Refused("booking_id must be an id from my_bookings.");
        }
        Booking old = session.calendar.upcoming(session.chat.e164()).stream()
                .filter(b -> b.id().equals(id))
                .findFirst()
                .orElseThrow(() -> new Refused("That is not one of the player's upcoming bookings. Call my_bookings."));
        Venue venue = session.calendar.venueOf(old).orElseThrow(() -> new Refused("The venue is gone."));
        int length = in.get("length_minutes") == null
                ? (int) Duration.between(old.startsAt(), old.endsAt()).toMinutes()
                : length(venue, in);
        LocalDate day = day(venue, in);
        return new Move(old, venue, day, start(day, in), length);
    }

    /** What the player is asked before a booking is moved, with the new price. Moves nothing. */
    MoveQuestion askToMove(Session session, Map<String, Object> in) {
        Move m = moveOf(session, in);
        VenueCalendar.MovePrice price = session.calendar.movePrice(m.old(), m.startsAt(), m.length());
        if (price.priceRon() == null) {
            throw notMoved(session, m, price.refusal() == null ? "slot-taken" : price.refusal());
        }
        return new MoveQuestion(
                Texts.moveQuestion(
                                session.chat,
                                m.venue().name(),
                                m.old(),
                                m.startsAt(),
                                m.startsAt().plusSeconds(m.length() * 60L),
                                price.priceRon())
                        + Texts.lastChange(session.chat, m.venue(), m.startsAt(), clock.instant()),
                price.priceRon());
    }

    record MoveQuestion(String text, int priceRon) {}

    /** Moves a booking; the old time is given up only when the new one is the player's. */
    private String move(Session session, Map<String, Object> in) {
        return move(session, in, null);
    }

    /** {@code toldRon}: the price the player agreed to, so that another one is refused; {@code null} if none was. */
    String move(Session session, Map<String, Object> in, Integer toldRon) {
        Move m = moveOf(session, in);
        Booking old = m.old();
        Venue venue = m.venue();
        VenueCalendar.Outcome made = session.calendar.move(
                old, m.startsAt(), m.length(), session.chat.e164(), toldRon, key("move", session));
        if (made.booking() == null) {
            throw notMoved(session, m, made.refusal());
        }
        session.proposal = new Result(Kind.REPLY, Texts.moved(session.chat, venue.name(), old, made.booking()), null);
        return "Moved. The bot tells the player. Write nothing.";
    }

    private Refused notMoved(Session session, Move m, String why) {
        if (Set.of("too-late-to-cancel", "booking-past").contains(why)) {
            return new Refused("The old booking cannot be changed any more (" + why
                    + "), so nothing was moved. Tell the player to call the venue.");
        }
        if ("booked-for-a-game".equals(why)) {
            return new Refused("This court is booked for a game, so nothing was moved. Change the game's time instead, "
                    + "with change_game.");
        }
        // Says which times are free, when that is why.
        free(session, m.venue(), m.old().sportId(), m.day(), m.start(), m.length());
        return new Refused("The new time could not be booked (" + why + "), so nothing was moved. Offer other times.");
    }

    private static LocalTime start(LocalDate day, Map<String, Object> in) {
        try {
            return LocalTime.parse(text(in, "start"));
        } catch (DateTimeParseException e) {
            throw new Refused("start must be HH:mm, for example 19:00.");
        }
    }

    /** Refuses with the free times of that day, unless a court is free then for the whole length. */
    private void free(Session session, Venue venue, String sport, LocalDate day, LocalTime start, int length) {
        Instant startsAt = day.atTime(start).atZone(Texts.ZONE).toInstant();
        List<Slot> slots = session.calendar.availability(venue.id(), day, sport, length);
        if (slots.stream().noneMatch(s -> s.startsAt().equals(startsAt))) {
            List<String> free = slots.stream()
                    .map(s -> Texts.hours(s.startsAt(), s.endsAt()))
                    .toList();
            throw new Refused(Texts.time(startsAt) + " on " + day + " is not free for " + length
                    + " minutes. Free that day: " + (free.isEmpty() ? "nothing" : String.join(", ", free)) + ".");
        }
    }

    private static UUID key(String what, Session session) {
        return UUID.nameUUIDFromBytes((what + ":" + session.requestId).getBytes(StandardCharsets.UTF_8));
    }

    private String myBookings(Session session) {
        List<Map<String, Object>> out = new ArrayList<>();
        Map<UUID, String> names = new LinkedHashMap<>();
        for (Booking b : session.calendar.upcoming(session.chat.e164())) {
            Map<String, Object> o = new LinkedHashMap<>();
            o.put("booking_id", b.id().toString());
            o.put(
                    "venue",
                    names.computeIfAbsent(
                            b.venueId(),
                            id -> session.calendar.venueOf(b).map(Venue::name).orElse("")));
            o.put("court", b.courtName());
            o.put("sport", b.sportId());
            o.put("date", Texts.localDay(b.startsAt()).toString());
            o.put("day", Texts.day(session.chat, Texts.localDay(b.startsAt())));
            o.put("hours", Texts.hours(b.startsAt(), b.endsAt()));
            o.put("status", b.status());
            if (b.priceRon() > 0) {
                o.put("price", Texts.lei(session.chat, b.priceRon()));
                o.put("paid", b.paid() ? "yes, the venue has the money" : "no, it is paid at the venue");
            }
            out.add(o);
        }
        return out.isEmpty() ? "The player has no upcoming bookings." : json.writeValueAsString(out);
    }

    private String proposeCancel(Session session, Map<String, Object> in) {
        UUID id;
        try {
            id = UUID.fromString(text(in, "booking_id"));
        } catch (IllegalArgumentException e) {
            throw new Refused("booking_id must be an id from my_bookings.");
        }
        boolean mine = session.calendar.upcoming(session.chat.e164()).stream().anyMatch(b -> b.id().equals(id));
        if (!mine) {
            throw new Refused("That is not one of the player's upcoming bookings. Call my_bookings.");
        }
        session.proposal = new Result(Kind.PROPOSED_CANCEL, null, id);
        return "Proposed. The bot asks the player to confirm. Write nothing.";
    }

    /** A yes after the venue's own message may be about that one (COURTAL-392). */
    private static void notInterrupted(Chat chat) {
        if (chat.interrupted) {
            throw new Refused("The venue wrote to the player after that question, so their yes may be about its "
                    + "message. Ask the question once more, in one short sentence with its details.");
        }
    }

    /** When one of the player's coming bookings starts now; {@code null} when it is not among them. */
    static Instant startOf(Session session, UUID booking) {
        return session.calendar.upcoming(session.chat.e164()).stream()
                .filter(b -> b.id().equals(booking))
                .map(Booking::startsAt)
                .findFirst()
                .orElse(null);
    }

    private String cancelBooking(Session session, Map<String, Object> in) {
        UUID id;
        try {
            id = UUID.fromString(text(in, "booking_id"));
        } catch (IllegalArgumentException e) {
            throw new Refused("booking_id must be an id from my_bookings.");
        }
        if (!id.equals(session.chat.pendingCancel)) {
            throw new Refused("The player has not been asked to confirm cancelling that booking. Call propose_cancel.");
        }
        notInterrupted(session.chat);
        Instant asked = session.chat.pendingCancelStart;
        session.chat.pendingCancel = null;
        session.chat.pendingCancelStart = null;
        Instant now = startOf(session, id);
        if (now != null && !now.equals(asked)) {
            throw new Refused("That booking has another time than when the player was asked, so nothing was cancelled. "
                    + "Tell them its new time and call propose_cancel again.");
        }
        VenueCalendar.Outcome o = session.calendar.cancel(id);
        Chat chat = session.chat;
        String text;
        if (o.booking() != null) {
            Booking b = o.booking();
            String when = Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt());
            text = Texts.t(chat, "Cancelled: " + when + ".", "Am anulat: " + when + ".");
        } else if ("too-late-to-cancel".equals(o.refusal())) {
            text = session.calendar.upcoming(chat.e164()).stream()
                    .filter(b -> b.id().equals(id))
                    .findFirst()
                    .flatMap(b -> session.calendar.venueOf(b).map(v -> Texts.tooLateToCancel(chat, v, b.startsAt())))
                    .orElse(Texts.t(
                            chat,
                            "It's too late to cancel here. Call the venue.",
                            "E prea târziu să anulezi aici. Sună la bază."));
        } else {
            text = Texts.t(
                    chat,
                    "That booking can't be cancelled here. Call the venue.",
                    "Rezervarea asta nu poate fi anulată aici. Sună la bază.");
        }
        session.proposal = new Result(Kind.REPLY, text, null);
        return "Done. The bot tells the player. Write nothing.";
    }

    private String setLanguage(Session session, Map<String, Object> in) {
        String language = text(in, "language");
        if (!language.equals("ro") && !language.equals("en")) {
            throw new Refused("language must be ro or en.");
        }
        session.chat.language = language;
        return "Done. Answer in " + (language.equals("ro") ? "Romanian." : "English.");
    }

    private Venue venue(Session session, Map<String, Object> in) {
        UUID id;
        try {
            id = UUID.fromString(text(in, "venue_id"));
        } catch (IllegalArgumentException e) {
            throw new Refused("venue_id must be an id from the context or from find_venue.");
        }
        return session.calendar
                .venue(id)
                .orElseThrow(() -> new Refused("There is no venue with that id. Call find_venue."));
    }

    private static String sport(Venue venue, Map<String, Object> in) {
        String sport = text(in, "sport");
        if (!venue.sportIds().contains(sport)) {
            throw new Refused(venue.name() + " offers only " + String.join(", ", venue.sportIds()) + ".");
        }
        return sport;
    }

    private static int length(Venue venue, Map<String, Object> in) {
        Object raw = in.get("length_minutes");
        int length = raw instanceof Number n ? n.intValue() : -1;
        if (!venue.rules().lengthsMinutes().contains(length)) {
            throw new Refused(
                    "Lengths at " + venue.name() + " are " + venue.rules().lengthsMinutes() + " minutes.");
        }
        return length;
    }

    private LocalDate day(Venue venue, Map<String, Object> in) {
        LocalDate day;
        try {
            day = LocalDate.parse(text(in, "date"));
        } catch (DateTimeParseException e) {
            throw new Refused("date must be YYYY-MM-DD.");
        }
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        if (day.isBefore(today)) {
            throw new Refused(day + " has passed. Today is " + today + ".");
        }
        if (day.isAfter(today.plusDays(venue.rules().maxDaysAhead()))) {
            throw new Refused(
                    venue.name() + " takes bookings up to " + venue.rules().maxDaysAhead() + " days ahead, until "
                            + today.plusDays(venue.rules().maxDaysAhead()) + ".");
        }
        return day;
    }

    private static String text(Map<String, Object> in, String key) {
        Object v = in.get(key);
        if (!(v instanceof String s) || s.isBlank()) {
            throw new Refused(key + " is missing.");
        }
        return s.trim();
    }
}
