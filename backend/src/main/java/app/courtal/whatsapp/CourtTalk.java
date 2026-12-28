package app.courtal.whatsapp;

import app.courtal.whatsapp.AssistantTools.Session;
import app.courtal.whatsapp.LanguageModel.ToolSpec;
import app.courtal.whatsapp.SpokenTime.Part;
import app.courtal.whatsapp.VenueCalendar.City;
import app.courtal.whatsapp.VenueCalendar.Listed;
import app.courtal.whatsapp.VenueCalendar.Venue;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Booking a court by voice, one detail at a time (COURTAL-341). What the player has said so far is kept here, not in the
 * model, which only passes on what it has just heard. Here is also decided what is asked next, in one short sentence.
 */
final class CourtTalk {

    static final String BOOK = "book";
    static final String INFO = "venue_info";
    static final String VENUES = "which_venues";

    static final List<ToolSpec> TOOLS = List.of(
            new ToolSpec(
                    BOOK,
                    "Book a court, or hear which times are free. Call it as soon as the player wants a court, and again "
                            + "with every detail they add or change. Pass only what they have just said: the assistant "
                            + "remembers the rest, asks for what is missing, and reads the booking out before it is "
                            + "made. Say nothing before or after it. When the player agrees to a booking that was read "
                            + "out, call confirm instead.",
                    Map.of(
                            "city",
                            Map.of("type", "string", "description", "The city or village, as they said it"),
                            "venue",
                            Map.of(
                                    "type",
                                    "string",
                                    "description",
                                    "The venue, as they said it; \"any\" when they do not mind which one, or want the "
                                            + "one the assistant can book"),
                            "sport",
                            Map.of(
                                    "type",
                                    "string",
                                    "enum",
                                    List.of("tennis", "padel", "football", "basketball", "volleyball")),
                            "day",
                            Map.of("type", "string", "description", "YYYY-MM-DD, from the list of days in the context"),
                            "hour",
                            Map.of(
                                    "type",
                                    "string",
                                    "description",
                                    "The start as they said it: 8 for \"la opt\", 8:30, 20 for \"la douăzeci\". Never "
                                            + "turn 8 into 20 yourself"),
                            "part",
                            Map.of(
                                    "type",
                                    "string",
                                    "enum",
                                    List.of("morning", "afternoon", "evening"),
                                    "description",
                                    "Only if they said it"),
                            "length_minutes",
                            Map.of("type", "integer", "description", "Only if they said it, or until when")),
                    List.of()),
            new ToolSpec(
                    INFO,
                    "What is known about any venue in Courtal: address, sports, prices, opening hours, how to book.",
                    Map.of(
                            "venue",
                            Map.of("type", "string", "description", "As they said it; the last one when left out"),
                            "date",
                            Map.of("type", "string", "description", "YYYY-MM-DD; today when left out")),
                    List.of()),
            new ToolSpec(
                    VENUES,
                    "The player asks at which venue it is, which venues there are, or for other ones. The assistant names "
                            + "them; say nothing.",
                    Map.of(
                            "city",
                            Map.of("type", "string", "description", "Only if they have just said it"),
                            "sport",
                            Map.of(
                                    "type",
                                    "string",
                                    "enum",
                                    List.of("tennis", "padel", "football", "basketball", "volleyball")),
                            "more",
                            Map.of("type", "boolean", "description", "They want others than those just named")),
                    List.of()));

    private static final Map<String, String> SPORTS =
            Map.of("tenis", "tennis", "fotbal", "football", "baschet", "basketball", "volei", "volleyball");

    private static final Pattern HOUR = Pattern.compile("(\\d{1,2})(?:[:.h](\\d{2}))?.*");

    /** How many venues are looked at when the player named none. */
    private static final int MOST = 60;

    /** How many venues are named in one sentence. */
    private static final int NAMED = 3;

    /** A venue's own page for booking, for the screen. */
    record Link(String venue, String url) {}

    /** Either what to ask or tell next, with a link when there is one, or everything needed to prepare the booking. */
    record Step(String say, Link link, Map<String, Object> booking) {

        static Step say(String text) {
            return new Step(text, null, null);
        }
    }

    private final Texts texts;
    private final Clock clock;

    /** From the player's location, or as they said it. */
    private City city;

    /** How many of the venues there the player has heard. */
    private int named;
    /** Whether the player knows which venue the hours are of. */
    private boolean venueTold;
    /** Where to book what was just named, when it is not here. */
    private Link link;

    private UUID venue;
    private boolean venueSaid;
    private String sport;
    private LocalDate day;
    private Part part;
    private Integer hour;
    private int minute;
    private Integer length;
    /** The times named last: "da" or "prima" means one of these. */
    private List<LocalTime> offered = List.of();

    /** @param city the player's, from their location; {@code null} when it is not known */
    CourtTalk(Texts texts, Clock clock, City city) {
        this.texts = texts;
        this.clock = clock;
        this.city = city;
    }

    /** It is booked: the next one is for another time, most likely at the same place. */
    void booked() {
        day = null;
        part = null;
        length = null;
        notThatTime();
    }

    void notThatTime() {
        hour = null;
        offered = List.of();
    }

    /**
     * @param in what the model has just heard
     * @param said the player's own words since the last time, the newest last; empty when they are not known
     */
    Step next(Session session, Map<String, Object> in, List<String> said) {
        Chat chat = session.chat;
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        hearSport(in);
        hearDay(in, said, today);
        hearTime(in, said);
        if (in.get("length_minutes") instanceof Number n && n.intValue() > 0) {
            length = n.intValue();
        }

        String where = hearCity(session, in);
        if (where != null) {
            return Step.say(where);
        }
        if (text(in, "venue") != null) {
            link = null;
            String tell = hearVenue(session, text(in, "venue"));
            if (tell != null) {
                return new Step(tell, link, null);
            }
        }
        if (venue == null || !venueSaid) {
            String tell = pickVenue(session, false);
            if (tell != null) {
                return Step.say(tell);
            }
        }
        Venue v = session.calendar.venue(venue).orElse(null);
        if (v == null) {
            venue = null;
            return Step.say(Texts.t(chat, "Which venue would you like?", "La ce bază vrei?"));
        }
        chat.venueId = v.id();
        if (sport != null && !v.sportIds().contains(sport)) {
            String wanted = sport(chat, sport);
            sport = null;
            return Step.say(Texts.t(
                            chat,
                            "There is no " + wanted + " at " + v.name() + "; ",
                            "La " + v.name() + " nu e " + wanted + "; ")
                    + either(
                            chat, v.sportIds().stream().map(s -> sport(chat, s)).toList()) + "?");
        }
        if (sport == null) {
            if (v.sportIds().size() != 1) {
                return Step.say(Texts.capital(either(
                                chat,
                                v.sportIds().stream().map(s -> sport(chat, s)).toList()))
                        + "?");
            }
            sport = v.sportIds().getFirst();
        }
        if (day == null) {
            return Step.say(Texts.t(chat, "For which day?", "Pentru ce zi?"));
        }
        LocalDate last = today.plusDays(v.rules().maxDaysAhead());
        if (day.isBefore(today) || day.isAfter(last)) {
            boolean past = day.isBefore(today);
            day = null;
            return Step.say(
                    past
                            ? Texts.t(chat, "That day has passed; which day?", "Ziua aceea a trecut; ce zi vrei?")
                            : Texts.t(
                                    chat,
                                    "You can book until " + Texts.date(chat, last) + "; which day?",
                                    "Poți rezerva până pe " + Texts.date(chat, last) + "; ce zi vrei?"));
        }
        List<Integer> lengths = v.rules().lengthsMinutes();
        if (length != null && !lengths.contains(length)) {
            length = null;
            return Step.say(either(chat, lengths.stream().map(String::valueOf).toList())
                    + Texts.t(chat, " minutes?", " de minute?"));
        }
        int minutes = length != null ? length : lengths.contains(60) ? 60 : lengths.getFirst();
        return atATime(session, v, minutes);
    }

    /** Takes the city that was named. Returns what to say when there is none like it. */
    private String hearCity(Session session, Map<String, Object> in) {
        if (text(in, "city") == null) {
            return null;
        }
        City heard = session.calendar.city(text(in, "city")).orElse(null);
        if (heard != null) {
            if (city == null || !city.id().equals(heard.id())) {
                forgetVenue();
            }
            city = heard;
            return null;
        }
        if (city != null) {
            // Written down wrong, most likely: the one that is known stays.
            return null;
        }
        List<City> cities = session.calendar.cities();
        if (cities.size() != 1) {
            return Texts.t(session.chat, "I don't know that city; which one?", "Nu găsesc orașul ăsta; care e?");
        }
        // A yes goes on with it, and it is never asked for a third time.
        city = cities.getFirst();
        return Texts.t(
                session.chat,
                "I don't know that city; shall I look in " + city.nameEn() + "?",
                "Nu găsesc orașul ăsta; caut în " + city.nameRo() + "?");
    }

    private void forgetVenue() {
        venue = null;
        venueSaid = false;
        venueTold = false;
        named = 0;
    }

    /**
     * The city for a question about games, the same one as for courts. Puts its id in {@code in}; returns what to say
     * when it is not known.
     */
    String cityFor(Session session, Map<String, Object> in) {
        String say = hearCity(session, in);
        if (say == null && city == null) {
            say = Texts.t(session.chat, "In which city?", "În ce oraș?");
        }
        if (say == null) {
            in.put("city", city.id());
        }
        return say;
    }

    /** Nobody has an open game there, in {@link #cityFor}'s city. */
    String noGames(Chat chat) {
        return Texts.t(
                chat,
                "There are no such games in " + city.nameEn() + " this week; shall I tell you when one appears?",
                "Nu e niciun astfel de meci în " + city.nameRo() + " săptămâna asta; te anunț când apare unul?");
    }

    /** Which venue is spoken of, or which ones there are. */
    String venues(Session session, Map<String, Object> in) {
        Chat chat = session.chat;
        hearSport(in);
        String where = hearCity(session, in);
        if (where != null) {
            return where;
        }
        boolean more = Boolean.TRUE.equals(in.get("more"));
        Venue v = venue == null || more ? null : session.calendar.venue(venue).orElse(null);
        if (v != null) {
            venueTold = true;
            return Texts.t(chat, "At ", "La ")
                    + v.name()
                    + (day != null && hour == null
                            ? Texts.t(chat, "; at what time?", "; la ce oră vrei?")
                            : Texts.t(chat, "; is that all right?", "; e bine acolo?"));
        }
        // Asked again, they want to hear others.
        String ask = pickVenue(session, true);
        return ask != null
                ? ask
                : Texts.t(chat, "Only at ", "Doar la ")
                        + session.calendar.venue(venue).map(Venue::name).orElse("")
                        + (day == null
                                ? Texts.t(chat, "; for which day?", "; pentru ce zi?")
                                : Texts.t(chat, "; at what time?", "; la ce oră vrei?"));
    }

    /** What is known so far, for the model: it understands a short answer better. */
    String known(Chat chat, Session session) {
        List<String> k = new ArrayList<>();
        k.add("city " + (city == null ? "not known, the assistant asks" : city.nameRo()));
        k.add("sport " + (sport == null ? "not known" : sport));
        k.add("venue "
                + (venue == null
                        ? "not chosen"
                        : session.calendar.venue(venue).map(Venue::name).orElse("not chosen")));
        k.add("day " + (day == null ? "not known" : day));
        k.add("hour " + (hour == null ? "not known" : LocalTime.of(hour, minute)));
        if (!offered.isEmpty()) {
            k.add("hours just offered " + times(chat, offered));
        }
        return String.join(", ", k);
    }

    private Step atATime(Session session, Venue v, int minutes) {
        Chat chat = session.chat;
        List<LocalTime> free = session.calendar.availability(v.id(), day, sport, minutes).stream()
                .map(s -> s.startsAt().atZone(Texts.ZONE).toLocalTime())
                .toList();
        if (free.isEmpty()) {
            String on = when(chat, null);
            day = null;
            return Step.say(Texts.t(
                    chat,
                    "Nothing is free " + on + " at " + v.name() + "; which other day?",
                    Texts.capital(on) + " nu e nimic liber la " + v.name() + "; în ce altă zi?"));
        }
        if (hour == null) {
            List<LocalTime> then = free.stream()
                    .filter(t -> part == null || Part.of(t.getHour()) == part)
                    .toList();
            if (then.isEmpty()) {
                offered = few(free);
                String on = when(chat, part);
                part = null;
                return Step.say(Texts.t(
                        chat,
                        "Nothing is free " + on + ", only at " + times(chat, offered) + "; which one?",
                        Texts.capital(on) + " nu e liber, doar la " + times(chat, offered) + "; ce oră vrei?"));
            }
            String times = ranges(chat, then, minutes);
            // With a range nothing was named: "la opt" can still be both.
            offered = times == null ? few(then) : List.of();
            if (times == null) {
                times = Texts.t(chat, "at ", "la ") + times(chat, offered);
            }
            String on = when(chat, part);
            // Hours without a place mean nothing.
            String at = venueTold ? "" : Texts.t(chat, "At ", "La ") + v.name() + ", ";
            venueTold = true;
            return Step.say(Texts.capital(Texts.t(
                    chat,
                    at + on + " it's free " + times + "; at what time?",
                    at + on + " e liber " + times + "; la ce oră vrei?")));
        }
        LocalTime start = start(session, v, minutes);
        if (start == null) {
            return Step.say(Texts.t(chat, "Morning or evening?", "Dimineața sau seara?"));
        }
        if (!free.contains(start)) {
            offered = free.stream()
                    .sorted(Comparator.comparingLong(
                            t -> Math.abs(Duration.between(start, t).toMinutes())))
                    .limit(2)
                    .sorted()
                    .toList();
            part = Part.of(start.getHour());
            hour = null;
            return Step.say(Texts.t(
                    chat,
                    start + " isn't free, but " + times(chat, offered) + (offered.size() == 1 ? " is" : " are")
                            + "; which one?",
                    "La " + start + " nu e liber, dar e la " + times(chat, offered) + "; ce oră vrei?"));
        }
        hour = start.getHour();
        minute = start.getMinute();
        part = Part.of(hour);
        offered = List.of();
        return new Step(
                null,
                null,
                Map.of(
                        "venue_id",
                        v.id().toString(),
                        "date",
                        day.toString(),
                        "start",
                        start.toString(),
                        "sport",
                        sport,
                        "length_minutes",
                        minutes));
    }

    /** The start that was meant, or {@code null} when it can be morning and evening. */
    private LocalTime start(Session session, Venue v, int minutes) {
        LocalTime early = LocalTime.of(hour, minute);
        if (hour == 0 || hour >= 12) {
            return early;
        }
        LocalTime late = early.plusHours(12);
        boolean named = offered.contains(early);
        if (part == null && named != offered.contains(late)) {
            return named ? early : late;
        }
        List<String> open = session.calendar.info(v.id(), day).courts().stream()
                .filter(c -> c.sportIds().contains(sport) && !c.days().isEmpty())
                .flatMap(c -> c.days().getFirst().hours().stream())
                .toList();
        Instant now = clock.instant();
        Predicate<LocalTime> can =
                t -> day.atTime(t).atZone(Texts.ZONE).toInstant().isAfter(now)
                        && open.stream().anyMatch(h -> within(h, t, minutes));
        boolean morning = can.test(early);
        boolean evening = can.test(late);
        if (morning != evening) {
            // Also when the other half of the day was spoken of: nobody plays at three in the morning.
            return morning ? early : late;
        }
        return part == null ? morning ? null : late : part == Part.MORNING ? early : late;
    }

    /** {@code hours}: "08:00-22:00", which can end with 24:00. */
    private static boolean within(String hours, LocalTime start, int minutes) {
        String[] h = hours.split("-");
        int from = start.getHour() * 60 + start.getMinute();
        return minutes(h[0]) <= from && from + minutes <= minutes(h[1]);
    }

    private static int minutes(String time) {
        String[] t = time.split(":");
        return Integer.parseInt(t[0]) * 60 + Integer.parseInt(t[1]);
    }

    // ---------------------------------------------------------------- what was said

    private void hearSport(Map<String, Object> in) {
        String s = text(in, "sport");
        if (s != null) {
            String plain = Texts.fold(s);
            String heard = SPORTS.getOrDefault(plain, plain);
            if (!heard.equals(sport)) {
                named = 0;
            }
            sport = heard;
        }
    }

    private void hearDay(Map<String, Object> in, List<String> said, LocalDate today) {
        LocalDate guess = null;
        try {
            guess = text(in, "day") == null ? null : LocalDate.parse(text(in, "day"));
        } catch (DateTimeParseException e) {
            // Then only the words count.
        }
        for (String words : said.reversed()) {
            LocalDate d = SpokenTime.day(words, today, guess);
            if (d != null) {
                changeDay(d);
                return;
            }
        }
        // A day nobody spoke of does not replace the one they did.
        if (guess != null && (day == null || said.isEmpty() || said.stream().anyMatch(SpokenTime::namesDay))) {
            changeDay(guess);
        }
    }

    private void changeDay(LocalDate d) {
        if (!d.equals(day)) {
            offered = List.of();
        }
        day = d;
    }

    private void hearTime(Map<String, Object> in, List<String> said) {
        Part heard = said.reversed().stream()
                .map(SpokenTime::part)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);
        if (heard == null && said.isEmpty() && text(in, "part") != null) {
            heard = Stream.of(Part.values())
                    .filter(p -> p.name().equalsIgnoreCase(text(in, "part")))
                    .findFirst()
                    .orElse(null);
        }
        LocalTime time = time(in.get("hour"));
        if (time != null
                && !said.isEmpty()
                && said.stream().noneMatch(SpokenTime::namesHour)
                && !offered.contains(time)) {
            // Made up: nobody said a number.
            time = null;
        }
        if (heard != null) {
            if (time == null && hour != null && heard != part) {
                // "Mai bine seara": the same hour, the other half of the day.
                hour = hour > 12 ? hour - 12 : hour;
            }
            part = heard;
        }
        if (time == null) {
            return;
        }
        hour = time.getHour();
        minute = time.getMinute();
        if (hour <= 12) {
            return;
        }
        boolean sure = said.isEmpty() || said.stream().anyMatch(SpokenTime::namesLateHour) || offered.contains(time);
        if (sure) {
            part = Part.of(hour);
        } else {
            // The model turned "opt" into 20 by itself.
            hour -= 12;
        }
    }

    private static LocalTime time(Object raw) {
        Matcher m = HOUR.matcher(raw == null ? "" : raw.toString().trim());
        if (!m.matches()) {
            return null;
        }
        int h = Integer.parseInt(m.group(1));
        int min = m.group(2) == null ? 0 : Integer.parseInt(m.group(2));
        return h > 23 || min > 59 ? null : LocalTime.of(h, min);
    }

    // ---------------------------------------------------------------- the venue

    /** A venue anywhere in Courtal: {@code venue} when this player can book it here, else {@code listed}. */
    private record Known(VenueNames.Name name, Venue venue, Listed listed) {

        List<String> sportIds() {
            return venue == null ? listed.sportIds() : venue.sportIds();
        }
    }

    private static List<Known> find(Session session, String said) {
        List<Known> all = new ArrayList<>();
        for (VenueNames.Name n : session.calendar.names()) {
            all.add(new Known(n, null, null));
        }
        for (Listed l : session.calendar.listed()) {
            all.add(new Known(new VenueNames.Name(UUID.nameUUIDFromBytes(l.id().getBytes()), l.name()), null, l));
        }
        Map<UUID, Known> byId =
                all.stream().collect(Collectors.toMap(k -> k.name().id(), k -> k, (a, b) -> a));
        String plain = Texts.fold(said);
        List<VenueNames.Name> exact = all.stream()
                .filter(k -> Texts.fold(k.name().name()).equals(plain)
                        || k.listed() != null
                                && Texts.fold(k.listed().shortName()).equals(plain))
                .map(Known::name)
                .toList();
        List<VenueNames.Name> names = exact.size() == 1
                ? exact
                : VenueNames.closest(said, all.stream().map(Known::name).toList());
        return names.stream()
                .map(n -> byId.get(n.id()))
                .map(k -> k.listed() != null
                        ? k
                        : new Known(
                                k.name(), session.calendar.venue(k.name().id()).orElse(null), null))
                .filter(k -> k.listed() != null || k.venue() != null)
                .toList();
    }

    /** Takes the venue that was named. Returns what to say when it is not clear, or not booked here. */
    private String hearVenue(Session session, String said) {
        Chat chat = session.chat;
        if (Texts.fold(said).equals("any")) {
            here(session).stream().findFirst().ifPresent(v -> {
                venue = v.id();
                venueSaid = true;
            });
            return null;
        }
        List<Known> found = find(session, said);
        List<Known> fitting = found.stream()
                .filter(k -> sport == null || k.sportIds().contains(sport))
                .toList();
        if (!fitting.isEmpty()) {
            found = fitting;
        }
        List<Known> near = found.stream()
                .filter(k -> city == null
                        || k.listed() == null
                        || city.id().equals(k.listed().cityId()))
                .toList();
        if (!near.isEmpty()) {
            found = near;
        }
        if (found.isEmpty()) {
            // It may have been no venue at all, such as "la terenul acela": go on with what is known.
            return null;
        }
        if (found.size() > 1) {
            return Texts.t(chat, "Which one: ", "Care: ")
                    + either(
                            chat,
                            found.stream().limit(3).map(k -> k.name().name()).toList()) + "?";
        }
        Known k = found.getFirst();
        if (k.venue() == null) {
            Listed l = k.listed();
            link = l.bookingUrl() == null ? null : new Link(l.shortName(), l.bookingUrl());
            return elsewhere(chat, l);
        }
        venueTold &= k.venue().id().equals(venue);
        venue = k.venue().id();
        venueSaid = true;
        return null;
    }

    /** The first venues in their city, with their sport, that can be booked here: at most {@link #MOST}. */
    private List<Venue> here(Session session) {
        Map<UUID, String> cities = session.calendar.cityIds();
        return session.calendar.names().stream()
                .filter(n ->
                        city == null || cities.getOrDefault(n.id(), city.id()).equals(city.id()))
                .flatMap(n -> session.calendar.venue(n.id()).stream())
                .filter(v -> sport == null || v.sportIds().contains(sport))
                .limit(MOST)
                // The ones that really take bookings first (D38).
                .sorted(Comparator.comparing(v -> v.name().endsWith(VoiceConversation.TRIAL)))
                .toList();
    }

    /**
     * The city first, then the venue in it (COURTAL-374). Takes the venue when there is only one; returns what to ask
     * otherwise, with those that can be booked here first.
     */
    private String pickVenue(Session session, boolean asked) {
        Chat chat = session.chat;
        venue = null;
        venueTold = false;
        List<City> cities = session.calendar.cities();
        if (city == null && !cities.isEmpty()) {
            return Texts.t(chat, "In which city?", "În ce oraș?");
        }
        if (city != null && cities.stream().noneMatch(c -> c.id().equals(city.id()))) {
            String none = city.name(chat.romanian());
            // The next answer is about the only one there is.
            city = cities.size() == 1 ? cities.getFirst() : null;
            return city == null
                    ? Texts.t(
                            chat,
                            "I know no venues in " + none + " yet; in which other city?",
                            "În " + none + " nu știu încă nicio bază; în ce alt oraș?")
                    : Texts.t(
                            chat,
                            "I know no venues in " + none + " yet, only in " + city.nameEn() + "; shall I look there?",
                            "În " + none + " nu știu încă nicio bază, doar în " + city.nameRo() + "; caut acolo?");
        }
        List<Venue> here = here(session);
        List<String> others = session.calendar.listed().stream()
                .filter(l -> city == null || city.id().equals(l.cityId()))
                .filter(l -> sport == null || l.sportIds().contains(sport))
                .sorted(Comparator.comparing(l -> l.bookingUrl() == null))
                .map(Listed::shortName)
                .toList();
        if (here.size() == 1 && others.isEmpty()) {
            venue = here.getFirst().id();
            return null;
        }
        if (here.isEmpty() && others.isEmpty()) {
            if (sport == null) {
                return Texts.t(chat, "Which sport?", "Ce sport?");
            }
            String wanted = sport(chat, sport);
            sport = null;
            return Texts.t(
                    chat,
                    "I know no place for " + wanted + " there; another sport?",
                    "Nu știu niciun loc de " + wanted + " acolo; alt sport?");
        }
        String in = city == null ? "" : Texts.t(chat, " in ", " din ") + city.name(chat.romanian());
        if (here.isEmpty()) {
            return Texts.t(
                    chat,
                    "At which venue" + in + "? I can't book there yet, but I'll tell you how, such as at "
                            + either(chat, others.stream().limit(2).toList()) + ".",
                    "La ce bază" + in + "? Încă nu pot rezerva eu, dar îți spun cum, de exemplu la "
                            + either(chat, others.stream().limit(2).toList()) + ".");
        }
        List<String> all = Stream.concat(here.stream().map(Venue::name), others.stream())
                .distinct()
                .toList();
        if (named > 0 && !asked) {
            return Texts.t(chat, "At which venue?", "La ce bază?");
        }
        if (named >= all.size()) {
            named = 0;
            return Texts.t(chat, "Those are all I know; at which one?", "Atâtea știu; la care vrei?");
        }
        List<String> now = all.stream().skip(named).limit(NAMED).toList();
        boolean first = named == 0;
        named += now.size();
        if (!first) {
            return Texts.t(chat, "There is also ", "Mai sunt ")
                    + either(chat, now)
                    + Texts.t(chat, "; at which one?", "; la care vrei?");
        }
        return Texts.t(chat, "At which venue", "La ce bază") + in
                + (all.size() > NAMED ? Texts.t(chat, ", such as ", ", de exemplu ") : ": ") + either(chat, now) + "?";
    }

    /** A venue whose calendar is not in Courtal: how people book there. */
    private static String elsewhere(Chat chat, Listed l) {
        String how = l.how(chat.romanian());
        how = how.isEmpty() ? how : how.substring(0, 1).toLowerCase() + how.substring(1);
        String phone = l.phone() == null || l.phone().isBlank() ? "" : ", " + l.phone();
        if (l.bookingUrl() != null) {
            return Texts.t(
                    chat,
                    "I can't book at " + l.shortName() + " yet; the link to book there is on your screen.",
                    "La " + l.shortName() + " nu pot rezerva încă; linkul de rezervare e pe ecran.");
        }
        return Texts.t(
                chat,
                "I can't book at " + l.shortName() + " yet; you can book there " + how + phone + ".",
                "La " + l.shortName() + " nu pot rezerva încă; se rezervă " + how + phone + ".");
    }

    /**
     * The venue a question is about, for {@link AssistantTools}, or what Courtal knows about one it cannot book.
     */
    Object about(Session session, Map<String, Object> in) {
        String said = text(in, "venue");
        List<Known> found = said == null ? List.of() : find(session, said);
        if (found.size() > 1) {
            return "Several fit; ask which one: "
                    + found.stream().map(k -> k.name().name()).collect(Collectors.joining("; "));
        }
        if (found.isEmpty()) {
            if (said == null && session.chat.venueId != null) {
                return session.chat.venueId;
            }
            throw new Assistant.Refused("Courtal knows no such venue. Ask which one they mean.");
        }
        if (found.getFirst().venue() != null) {
            venue = found.getFirst().venue().id();
            venueSaid = true;
            session.chat.venueId = venue;
            return venue;
        }
        Listed l = found.getFirst().listed();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("name", l.name());
        out.put("address", l.address() == null ? "not known" : l.address());
        out.put("sports", l.sportIds().stream().map(s -> sport(session.chat, s)).toList());
        out.put("how_to_book", l.how(session.chat.romanian()));
        out.put("phone", l.phone() == null ? "not known" : l.phone());
        out.put("prices_and_hours", "not known");
        return out;
    }

    // ---------------------------------------------------------------- words

    private static String text(Map<String, Object> in, String key) {
        return in.get(key) instanceof String s && !s.isBlank() ? s.trim() : null;
    }

    private String sport(Chat chat, String id) {
        return texts.sport(chat, id).toLowerCase();
    }

    /** "18:00, 19:00 sau 20:00". */
    private static String either(Chat chat, List<String> list) {
        return list.size() < 2
                ? String.join("", list)
                : String.join(", ", list.subList(0, list.size() - 1)) + Texts.t(chat, " or ", " sau ") + list.getLast();
    }

    private static String times(Chat chat, List<LocalTime> times) {
        return either(chat, times.stream().map(LocalTime::toString).toList());
    }

    /** "între 08:00 și 12:00 sau 14:00 și 22:00", or {@code null} when it is in more pieces than one can listen to. */
    private static String ranges(Chat chat, List<LocalTime> free, int minutes) {
        List<String> ranges = new ArrayList<>();
        LocalTime from = free.getFirst();
        LocalTime last = from;
        for (int i = 1; i <= free.size(); i++) {
            LocalTime t = i < free.size() ? free.get(i) : null;
            if (t != null && Duration.between(last, t).toMinutes() <= 30) {
                last = t;
                continue;
            }
            ranges.add(from + Texts.t(chat, " and ", " și ") + last.plusMinutes(minutes));
            from = t;
            last = t;
        }
        return ranges.size() > 2 ? null : Texts.t(chat, "between ", "între ") + either(chat, ranges);
    }

    /** At most three, from early to late, on the full hour if there are any. */
    private static List<LocalTime> few(List<LocalTime> free) {
        List<LocalTime> full = free.stream().filter(t -> t.getMinute() == 0).toList();
        List<LocalTime> from = full.isEmpty() ? free : full;
        return from.size() <= 3 ? from : List.of(from.getFirst(), from.get(from.size() / 2), from.getLast());
    }

    /** "mâine seară", "marți 29 decembrie dimineața". */
    private String when(Chat chat, Part p) {
        LocalDate today = LocalDate.now(clock.withZone(Texts.ZONE));
        boolean near = !day.isAfter(today.plusDays(1));
        String on = Texts.dayNear(chat, day, today);
        if (p == null) {
            return on;
        }
        if (!chat.romanian()) {
            return day.equals(today)
                    ? p == Part.EVENING ? "tonight" : "this " + p.name().toLowerCase()
                    : on + " " + p.name().toLowerCase();
        }
        if (day.equals(today) && p == Part.EVENING) {
            return "diseară";
        }
        return on + " "
                + switch (p) {
                    case MORNING -> near ? "dimineață" : "dimineața";
                    case AFTERNOON -> near ? "după-amiază" : "după-amiaza";
                    case EVENING -> near ? "seară" : "seara";
                };
    }
}
