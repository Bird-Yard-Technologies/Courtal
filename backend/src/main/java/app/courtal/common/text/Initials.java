package app.courtal.common.text;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The letter in a person's round picture. */
public final class Initials {

    /** What people see as one character: an emoji is often several (COURTAL-368). */
    private static final Pattern FIRST = Pattern.compile("\\X");

    private Initials() {}

    /** The first character of a name, in capitals; "?" for no name. */
    public static String of(String name) {
        Matcher m = FIRST.matcher(name == null ? "" : name.strip());
        return m.find() ? m.group().toUpperCase(Locale.ROOT) : "?";
    }
}
