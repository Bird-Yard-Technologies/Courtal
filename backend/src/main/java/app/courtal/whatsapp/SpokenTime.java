package app.courtal.whatsapp;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * What a player's own words say about the day and the hour (COURTAL-341), in Romanian and English. A small model mixes
 * these up, so what it passes on is held against the words.
 */
final class SpokenTime {

    enum Part {
        MORNING,
        AFTERNOON,
        EVENING;

        static Part of(int hour) {
            return hour < 12 ? MORNING : hour < 17 ? AFTERNOON : EVENING;
        }
    }

    private static final Pattern GREETING =
            Pattern.compile("\\b(buna|good) (dimineata|seara|ziua|morning|evening|afternoon)\\b");

    private static final Map<String, Part> PARTS = Map.ofEntries(
            Map.entry("dimineata", Part.MORNING),
            Map.entry("dimineti", Part.MORNING),
            Map.entry("morning", Part.MORNING),
            Map.entry("amiaza", Part.AFTERNOON),
            Map.entry("dupamasa", Part.AFTERNOON),
            Map.entry("pranz", Part.AFTERNOON),
            Map.entry("afternoon", Part.AFTERNOON),
            Map.entry("noon", Part.AFTERNOON),
            Map.entry("seara", Part.EVENING),
            Map.entry("serii", Part.EVENING),
            Map.entry("diseara", Part.EVENING),
            Map.entry("deseara", Part.EVENING),
            Map.entry("noaptea", Part.EVENING),
            Map.entry("evening", Part.EVENING),
            Map.entry("tonight", Part.EVENING),
            Map.entry("night", Part.EVENING),
            Map.entry("pm", Part.EVENING));

    private static final Map<String, Integer> NEAR = Map.of(
            "azi",
            0,
            "astazi",
            0,
            "diseara",
            0,
            "deseara",
            0,
            "today",
            0,
            "tonight",
            0,
            "maine",
            1,
            "tomorrow",
            1,
            "poimaine",
            2);

    private static final Map<String, DayOfWeek> WEEKDAYS = weekdays();

    /** Words with which a day can be said in other ways, such as "peste trei zile" or "pe 5 ianuarie". */
    private static final Pattern OTHER_DAY =
            Pattern.compile("\\b(peste|zile|zilele|data|weekend|weekendul|saptamana|days|"
                    + "date|week|craciun\\w*|revelion\\w*|christmas|ianuarie|februarie|martie|aprilie|\\d+ mai|iunie|iulie|august|"
                    + "septembrie|octombrie|noiembrie|decembrie|january|february|march|april|may \\d+|june|july|september|"
                    + "october|november|december|pe \\d+|pe intai)\\b");

    private static final Set<String> SMALL_HOURS = Set.of(
            "unu",
            "una",
            "doi",
            "doua",
            "trei",
            "patru",
            "cinci",
            "sase",
            "sapte",
            "opt",
            "noua",
            "zece",
            "unsprezece",
            "unspe",
            "doisprezece",
            "douasprezece",
            "doispe",
            "douaspe",
            "one",
            "two",
            "three",
            "four",
            "five",
            "six",
            "seven",
            "eight",
            "nine",
            "ten",
            "eleven",
            "twelve",
            "amiaza",
            "pranz",
            "noon");

    /** From one in the afternoon on, said the 24-hour way. */
    private static final Pattern LATE_HOUR =
            Pattern.compile("\\b(1[3-9]|2[0-3])\\b|\\b(trei|pai|cinci?|sai|sapte|sapti|opt|"
                    + "noua)s(prezece|pe)\\b|\\b(douazeci|doujde|douaj|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|"
                    + "nineteen|twenty)\\b");

    private SpokenTime() {}

    private static Map<String, DayOfWeek> weekdays() {
        Map<String, DayOfWeek> days = new LinkedHashMap<>();
        List<List<String>> names = List.of(
                List.of("luni", "lunea", "monday"),
                List.of("marti", "martea", "tuesday"),
                List.of("miercuri", "miercurea", "wednesday"),
                List.of("joi", "joia", "thursday"),
                List.of("vineri", "vinerea", "friday"),
                List.of("sambata", "saturday"),
                List.of("duminica", "sunday"));
        for (int i = 0; i < 7; i++) {
            for (String name : names.get(i)) {
                days.put(name, DayOfWeek.of(i + 1));
            }
        }
        return days;
    }

    private static String plain(String words) {
        String s = Texts.fold(words).replaceAll("[^a-z0-9]+", " ").trim();
        return GREETING.matcher(s)
                .replaceAll(" ")
                .replace("dupa masa", "dupamasa")
                .replace(" p m ", " pm ");
    }

    private static List<String> tokens(String words) {
        return Arrays.stream(plain(words).split(" ")).filter(w -> !w.isEmpty()).toList();
    }

    /** The part of the day these words name, or {@code null} when none or several. */
    static Part part(String words) {
        Set<Part> found = new HashSet<>();
        tokens(words).stream().map(PARTS::get).filter(p -> p != null).forEach(found::add);
        return found.size() == 1 ? found.iterator().next() : null;
    }

    /**
     * The day these words name, or {@code null}. {@code guess} is what the model made of them: for a weekday it may mean
     * the one after next, so it stays when it is that weekday.
     */
    static LocalDate day(String words, LocalDate today, LocalDate guess) {
        Set<LocalDate> found = new HashSet<>();
        String plain = plain(words).replace("day after tomorrow", "poimaine");
        for (String w : plain.split(" ")) {
            if (NEAR.containsKey(w)) {
                found.add(today.plusDays(NEAR.get(w)));
            } else if (WEEKDAYS.containsKey(w)) {
                DayOfWeek d = WEEKDAYS.get(w);
                found.add(
                        guess != null && guess.getDayOfWeek() == d
                                ? guess
                                : today.with(TemporalAdjusters.nextOrSame(d)));
            }
        }
        return found.size() == 1 ? found.iterator().next() : null;
    }

    /** Whether they say anything about a day at all. */
    static boolean namesDay(String words) {
        String plain = plain(words);
        return OTHER_DAY.matcher(plain).find()
                || tokens(words).stream().anyMatch(w -> NEAR.containsKey(w) || WEEKDAYS.containsKey(w));
    }

    /** Whether they can hold an hour: a number. */
    static boolean namesHour(String words) {
        String plain = plain(words);
        return plain.matches(".*\\d.*")
                || LATE_HOUR.matcher(plain).find()
                || tokens(words).stream().anyMatch(SMALL_HOURS::contains);
    }

    /** Whether an hour after noon was said the 24-hour way, such as "20" or "douăzeci". */
    static boolean namesLateHour(String words) {
        return LATE_HOUR.matcher(plain(words)).find();
    }
}
