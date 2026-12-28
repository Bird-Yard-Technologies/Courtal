package app.courtal.common.text;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * What other players see of a name somebody typed: its first word, with an initial or a number that tells two people
 * apart ("Andrei P.", "Ștefan 2"). People type "Dan Marinescu" where a first name is asked for, and nobody's last name
 * is shown to other players (COURTAL-400). "Ana-Maria" stays whole. {@code web/src/lib/public-name.ts} does the same.
 */
public final class PublicName {

    private static final Pattern GAP = Pattern.compile("[\\s\\p{Z}]+");
    private static final Pattern SHOWN = Pattern.compile("^\\S+(?: (?:\\p{L}\\.?|\\d{1,3})(?!\\S))?");

    private PublicName() {}

    public static String of(String typed) {
        String name = tidy(typed);
        Matcher shown = SHOWN.matcher(name);
        return shown.find() ? shown.group() : name;
    }

    /** What was typed after that, or {@code null}: kept as the last name, which other players never see. */
    public static String rest(String typed) {
        String rest = tidy(typed).substring(of(typed).length()).strip();
        return rest.isEmpty() ? null : rest;
    }

    private static String tidy(String typed) {
        return GAP.matcher(typed).replaceAll(" ").strip();
    }
}
