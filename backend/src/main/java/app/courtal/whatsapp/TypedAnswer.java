package app.courtal.whatsapp;

import java.time.DateTimeException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A day, an hour or a length as people type it to the bot, without the language model (COURTAL-387). Every method takes
 * the message without accents, in lower case, with nothing but letters, digits, spaces and hyphens.
 */
final class TypedAnswer {

    /**
     * The hour that was written.
     *
     * @param early as written
     * @param late twelve hours later, when it can be meant too: "6" but not "06:00", "18" or "6 dimineața"
     * @param lengthMinutes from "18-20"; {@code null} when only the start was written
     * @param orElse twelve hours later, meant only when nothing can start at {@code early}: "7:30" at a venue that
     *     opens at 8
     */
    record Start(LocalTime early, LocalTime late, Integer lengthMinutes, LocalTime orElse) {

        Start(LocalTime early, LocalTime late, Integer lengthMinutes) {
            this(early, late, lengthMinutes, null);
        }

        /** The one time that is meant, once it is known when a booking can start. */
        Start where(Predicate<LocalTime> canStart) {
            return orElse != null && !canStart.test(early) && canStart.test(orElse)
                    ? new Start(orElse, null, lengthMinutes)
                    : this;
        }
    }

    private static final Map<String, Integer> NEAR = Map.ofEntries(
            Map.entry("azi", 0),
            Map.entry("astazi", 0),
            Map.entry("diseara", 0),
            Map.entry("deseara", 0),
            Map.entry("today", 0),
            Map.entry("tonight", 0),
            Map.entry("maine", 1),
            Map.entry("miine", 1),
            Map.entry("tomorrow", 1),
            Map.entry("poimaine", 2),
            Map.entry("poimiine", 2));

    /** Also as the bot writes them: "Mie 30 dec". */
    private static final List<Set<String>> WEEKDAYS = List.of(
            Set.of("luni", "lunea", "lun", "monday", "mon"),
            Set.of("marti", "martea", "mar", "tuesday", "tue"),
            Set.of("miercuri", "miercurea", "mie", "wednesday", "wed"),
            Set.of("joi", "joia", "thursday", "thu"),
            Set.of("vineri", "vinerea", "vin", "friday", "fri"),
            Set.of("sambata", "simbata", "sam", "saturday", "sat"),
            Set.of("duminica", "dum", "sunday", "sun"));

    private static final List<Set<String>> MONTHS = List.of(
            Set.of("ian", "ianuarie", "jan", "january"),
            Set.of("feb", "februarie", "february"),
            Set.of("mar", "martie", "march"),
            Set.of("apr", "aprilie", "april"),
            Set.of("mai", "may"),
            Set.of("iun", "iunie", "jun", "june"),
            Set.of("iul", "iulie", "jul", "july"),
            Set.of("aug", "august"),
            Set.of("sep", "sept", "septembrie", "september"),
            Set.of("oct", "octombrie", "october"),
            Set.of("noi", "noiembrie", "nov", "november"),
            Set.of("dec", "decembrie", "december"));

    private static final List<Set<String>> NUMBERS = List.of(
            Set.of("un", "una", "unu", "one", "an"),
            Set.of("doi", "doua", "two"),
            Set.of("trei", "three"),
            Set.of("patru", "four"),
            Set.of("cinci", "five"),
            Set.of("sase", "six"),
            Set.of("sapte", "seven"),
            Set.of("opt", "eight"),
            Set.of("noua", "nine"),
            Set.of("zece", "ten"),
            Set.of("unsprezece", "unspe", "eleven"),
            Set.of("doisprezece", "douasprezece", "doispe", "douaspe", "twelve"),
            Set.of("treisprezece", "treispe"),
            Set.of("paisprezece", "paispe"),
            Set.of("cincisprezece", "cinsprezece", "cinspe"),
            Set.of("saisprezece", "saispe"),
            Set.of("saptesprezece", "saptespe", "saptispe"),
            Set.of("optsprezece", "optispe", "optspe"),
            Set.of("nouasprezece", "nouaspe"),
            Set.of("douazeci", "douajde"));

    private static final Pattern MORNING = Pattern.compile("\\b(dimineata|dimineati|morning|am|a m)\\b|(?<=\\d)am\\b");
    private static final Pattern LATER =
            Pattern.compile("\\b(seara|diseara|deseara|dupa amiaza|dupa-amiaza|dupa masa|dupamasa|noaptea|evening|"
                    + "afternoon|tonight|pm|p m)\\b|(?<=\\d)pm\\b");

    /** "19", "19 30", "18h30", "18h"; the colon is gone by then. */
    private static final String CLOCK = "(\\d{1,2})(?:(?: |h)(\\d{2})|h)?";

    private static final Pattern TIME = Pattern.compile(CLOCK + "(?: ?(?:-|pana la|la|to|until|till) ?" + CLOCK + ")?");

    private static final Pattern LENGTH = Pattern.compile("(\\d{1,2})( 5| 30)? ?(?:h|ora|ore|hour|hours)( 30)?");
    private static final Pattern MINUTES = Pattern.compile("(\\d{2,3})(?: ?(?:de )?(?:min|minut|minute|minutes))?");

    /** "10 ianuarie", "10 01 2027", "10-01". */
    private static final Pattern DAY_FIRST = Pattern.compile("(\\d{1,2})[ -](\\d{1,2}|[a-z]+)(?:[ -](\\d{4}|\\d{2}))?");

    /** "january 10", "january 10 2027". */
    private static final Pattern MONTH_FIRST = Pattern.compile("([a-z]+) (\\d{1,2})(?: (\\d{4}))?");

    private static final Pattern YEAR_FIRST = Pattern.compile("(\\d{4})[ -](\\d{1,2})[ -](\\d{1,2})");
    private static final Pattern IN_DAYS = Pattern.compile("(?:peste|in) (\\d{1,2}) (?:de )?(?:zile|zi|days|day)");

    /** "lunea viitoare", "next friday", "vineri saptamana viitoare": the one of next week. */
    private static final Pattern OF_NEXT_WEEK =
            Pattern.compile("(?:next ([a-z]+)|([a-z]+) (?:viitoare|(?:din )?saptamana viitoare|next week))");

    /** How long ago a date without its year may be, to be the one that passed and not next year's. */
    private static final int JUST_PASSED_DAYS = 30;

    private static final String MONTH_STARTS =
            "(?:ian|jan|feb|mar|apr|mai|may|iun|jun|iul|jul|aug|sep|oct|noi|nov|dec)";

    private static final String BEFORE_A_DAY = "(pe|la|in|on|the|de|data|ziua|asta|aceasta|this)";

    private TypedAnswer() {}

    /** The start that was written, or {@code null} when this is no hour. */
    static Start start(String said) {
        boolean morning = MORNING.matcher(said).find();
        boolean later = LATER.matcher(said).find();
        String s = LATER.matcher(MORNING.matcher(said).replaceAll(" ")).replaceAll(" ");
        s = bare(digits(s), "(la|ora|orele|at|on|de|pe|in|pe la|de la|around|jurul|jur|from|o clock|fix)");
        String half = s.replaceFirst("^(\\d{1,2}) (?:si jumatate|jumatate|jumate|si jumate)$", "$1 30");
        boolean halfPast = !half.equals(s);
        s = half;
        Matcher m = TIME.matcher(s);
        if (!m.matches() || morning && later) {
            return null;
        }
        int hour = Integer.parseInt(m.group(1));
        int minute = m.group(2) == null ? 0 : Integer.parseInt(m.group(2));
        if (hour > 23 || minute > 59) {
            return null;
        }
        Integer length = null;
        if (m.group(3) != null) {
            int end = Integer.parseInt(m.group(3)) * 60 + (m.group(4) == null ? 0 : Integer.parseInt(m.group(4)));
            length = end - hour * 60 - minute;
            if (length <= 0 && hour <= 12 && end <= 12 * 60) {
                // "11-1"
                length += 12 * 60;
            }
            if (length <= 0) {
                return null;
            }
        }
        // "7:30" is the morning, unless nothing can start then.
        boolean shortHour = m.group(2) != null && !halfPast && m.group(1).length() == 1 && hour > 0 && !morning;
        boolean exact =
                m.group(2) != null && !halfPast || m.group(1).startsWith("0") || hour == 0 || hour >= 12 || morning;
        LocalTime early = LocalTime.of(hour, minute);
        if (later && hour >= 1 && hour < 12) {
            return new Start(early.plusHours(12), null, length);
        }
        return new Start(early, exact ? null : early.plusHours(12), length, shortHour ? early.plusHours(12) : null);
    }

    /** How many minutes were written, or {@code null} when this is no length. */
    static Integer length(String said) {
        String s = said.replaceAll("\\bo ora\\b", "1 ora").replaceAll("^(o )?ora ", "1 ora ");
        s = bare(digits(s), "(timp de|pentru|pt|for|vreau|cam)");
        if (s.matches("(o )?jumatate de ora|half 1 hour")) {
            return 30;
        }
        s = s.replaceFirst(" ?(?:si jumatate|si jumate|jumatate|jumate|and a half)$", " 30")
                .replaceFirst("^(\\d{1,2}) and a half (hours?)$", "$1 30 $2")
                .replaceFirst("^(\\d{1,2} ?h)(30)$", "$1 $2");
        Matcher hours = LENGTH.matcher(s);
        if (hours.matches()) {
            int whole = Integer.parseInt(hours.group(1)) * 60;
            return whole + (hours.group(2) != null || hours.group(3) != null ? 30 : 0);
        }
        Matcher minutes = MINUTES.matcher(s);
        return minutes.matches() ? Integer.valueOf(minutes.group(1)) : null;
    }

    /**
     * The day that was written, or {@code null} when this is no day. The next such date from today on; a date before
     * today only when it was written with its year, or when it passed less than a month ago.
     */
    static LocalDate day(String said, LocalDate today) {
        // "31dec", as phones write it.
        String s = bare(said.replaceAll("\\b(\\d{1,2})(?=" + MONTH_STARTS + ")", "$1 "), BEFORE_A_DAY);
        Integer near = NEAR.get(s);
        if (near != null) {
            return today.plusDays(near);
        }
        if (s.equals("day after tomorrow")) {
            return today.plusDays(2);
        }
        Matcher in = IN_DAYS.matcher(digits(said));
        if (in.matches()) {
            return today.plusDays(Integer.parseInt(in.group(1)));
        }
        Matcher next = OF_NEXT_WEEK.matcher(s);
        if (next.matches()) {
            int named = index(WEEKDAYS, next.group(1) != null ? next.group(1) : next.group(2));
            return named < 0
                    ? null
                    : today.with(TemporalAdjusters.next(DayOfWeek.MONDAY)).plusDays(named);
        }
        int weekday = index(WEEKDAYS, s);
        if (weekday >= 0) {
            return today.with(TemporalAdjusters.nextOrSame(DayOfWeek.of(weekday + 1)));
        }
        String first = s.split(" ")[0];
        String rest = s.substring(first.length()).trim();
        int named = index(WEEKDAYS, first);
        if (named >= 0) {
            if (rest.matches("\\d{1,2}")) {
                // "mar 10" is a date in March; "joi 31" the next Thursday that is a 31st.
                LocalDate inMonth = date(s, today);
                return inMonth != null ? inMonth : next(Integer.parseInt(rest), DayOfWeek.of(named + 1), today);
            }
            LocalDate date = date(rest, today);
            if (date != null) {
                return date;
            }
        }
        if (s.matches("\\d{1,2}")) {
            return next(Integer.parseInt(s), null, today);
        }
        return date(s, today);
    }

    /** Two numbers that are no hour with its minutes: "17 19" is the 17th at 19. */
    private static final Pattern DAY_THEN_HOUR = Pattern.compile("\\d{1,2} (?!00|30)\\d{2}");

    /**
     * Whether an hour was written where a day was asked for (COURTAL-426): "17:00", which comes here as "17 00", "ora 17"
     * or "7 seara". A number alone is a day.
     */
    static boolean isHour(String said) {
        return start(said) != null
                && !said.matches("(?:(?:pe|la|in|on|the|de|at) )?\\d{1,2}")
                && !DAY_THEN_HOUR.matcher(said).matches();
    }

    /** A day and the hour written with it, as words for {@link #start}. */
    record DayAndTime(LocalDate day, String time) {}

    /** "maine la 7 seara", "7pm tomorrow", or {@code null} when it is not a day with an hour. */
    static DayAndTime dayAndTime(String said, LocalDate today) {
        if (isHour(said)) {
            return null;
        }
        String[] words = said.split(" ");
        for (int i = words.length - 1; i > 0; i--) {
            String first = String.join(" ", Arrays.copyOfRange(words, 0, i));
            String rest = String.join(" ", Arrays.copyOfRange(words, i, words.length));
            for (String[] both : new String[][] {{first, rest}, {rest, first}}) {
                LocalDate day = day(both[0], today);
                if (day != null && !day.isBefore(today) && start(both[1]) != null) {
                    boolean evening = LATER.matcher(both[0]).find();
                    return new DayAndTime(day, evening ? both[1] + " seara" : both[1]);
                }
            }
        }
        return null;
    }

    /** Whether a day of next week was written: which one is meant is worth saying back. */
    static boolean saysNextWeek(String said) {
        return said.matches(".*\\b(next|viitoare)\\b.*");
    }

    /** The day named somewhere in a question, "cat costa pe 1 ianuarie", or {@code null}. A number alone is none. */
    static LocalDate dayIn(String said, LocalDate today) {
        String[] words = said.split(" ");
        for (int size = Math.min(4, words.length); size > 0; size--) {
            for (int i = 0; i + size <= words.length; i++) {
                String part = String.join(" ", Arrays.copyOfRange(words, i, i + size));
                String day = bare(part, BEFORE_A_DAY);
                boolean told = day.contains(" ") || day.contains("-") || isDayWord(day);
                LocalDate date = told ? day(part, today) : null;
                if (date != null) {
                    return date;
                }
            }
        }
        return null;
    }

    /** Whether this is only a day's name, such as "maine" or "joi", and so no person's; "Sam" can be one. */
    static boolean isDayWord(String said) {
        return NEAR.containsKey(said) || (said.length() > 3 || said.equals("joi")) && index(WEEKDAYS, said) >= 0;
    }

    /** The weekday written before a date, or {@code null}: "miercuri 5 ianuarie" may be a Tuesday. */
    static DayOfWeek weekdayBeforeADate(String said) {
        String s = bare(said, "(pe|la|in|on|the)");
        String[] words = s.split("[ -]");
        int named = index(WEEKDAYS, words[0]);
        // "mar 10" is March, not a Tuesday.
        return named < 0 || words.length < 3 ? null : DayOfWeek.of(named + 1);
    }

    private static LocalDate next(int dayOfMonth, DayOfWeek weekday, LocalDate today) {
        for (LocalDate d = today; d.isBefore(today.plusYears(1)); d = d.plusDays(1)) {
            if (d.getDayOfMonth() == dayOfMonth && (weekday == null || d.getDayOfWeek() == weekday)) {
                return d;
            }
        }
        return null;
    }

    private static LocalDate date(String s, LocalDate today) {
        Matcher year = YEAR_FIRST.matcher(s);
        if (year.matches()) {
            return of(Integer.valueOf(year.group(1)), number(year.group(2)), number(year.group(3)), today);
        }
        Matcher day = DAY_FIRST.matcher(s);
        if (day.matches()) {
            return of(yearOf(day.group(3)), month(day.group(2)), number(day.group(1)), today);
        }
        Matcher month = MONTH_FIRST.matcher(s);
        if (month.matches()) {
            return of(yearOf(month.group(3)), month(month.group(1)), number(month.group(2)), today);
        }
        return null;
    }

    private static LocalDate of(Integer year, int month, int day, LocalDate today) {
        if (month < 1) {
            return null;
        }
        try {
            if (year != null) {
                return LocalDate.of(year, month, day);
            }
            LocalDate date = LocalDate.of(today.getYear(), month, day);
            LocalDate passed = date.isBefore(today) ? date : date.minusYears(1);
            if (!passed.isBefore(today.minusDays(JUST_PASSED_DAYS))) {
                return passed;
            }
            return date.isBefore(today) ? date.plusYears(1) : date;
        } catch (DateTimeException e) {
            return null;
        }
    }

    private static Integer yearOf(String s) {
        return s == null ? null : Integer.valueOf(s.length() == 2 ? "20" + s : s);
    }

    private static int month(String s) {
        return Character.isDigit(s.charAt(0)) ? number(s) : index(MONTHS, s) + 1;
    }

    private static int number(String s) {
        return Integer.parseInt(s);
    }

    private static int index(List<Set<String>> all, String word) {
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).contains(word)) {
                return i;
            }
        }
        return -1;
    }

    /** Without these words at the start and at the end. */
    private static String bare(String s, String words) {
        String t = s.replaceAll("\\s+", " ").trim();
        String before;
        do {
            before = t;
            t = t.replaceFirst("^" + words + " ", "").replaceFirst(" " + words + "$", "");
        } while (!t.equals(before));
        return t;
    }

    /** Numbers written as words, as digits: "sase" is 6, "douazeci si unu" 21. */
    private static String digits(String s) {
        List<String> out = new ArrayList<>();
        for (String w : Arrays.asList(s.trim().split("\\s+"))) {
            int n = index(NUMBERS, w) + 1;
            int size = out.size();
            if (n > 0
                    && n < 4
                    && size > 1
                    && out.get(size - 1).equals("si")
                    && out.get(size - 2).equals("20")) {
                out.subList(size - 2, size).clear();
                n += 20;
            }
            out.add(n > 0 ? String.valueOf(n) : w);
        }
        return String.join(" ", out);
    }
}
