package app.courtal.common.text;

import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import java.text.Normalizer;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Phone numbers, email addresses and links in what people type. None of them appear to other people anywhere in Courtal
 * (AGENTS.md section 4), so notes and names with one are refused (decision D29 Q8, COURTAL-318).
 */
public final class ContactDetails {

    /** Days and times are taken out first, so "07.12.2026 19:30" is not read as a phone number. */
    private static final Pattern DAYS_AND_TIMES =
            Pattern.compile("\\b\\d{1,2}[./-]\\d{1,2}[./-]20\\d\\d\\b|\\b\\d{1,2}:\\d{2}\\b");

    /** What people put between the digits of a phone number. */
    private static final String GAP = "[\\s.()/_-]*";

    private static final List<Pattern> CONTACT_DETAILS = List.of(
            // An email address, also with the sign spelled "(at)".
            Pattern.compile("[\\p{L}\\d._%+-]+\\s*(?:@|\\(at\\)|\\[at\\])\\s*[\\p{L}\\d-]+(?:\\.[\\p{L}\\d-]+)+"),
            // A link: an address that starts like one, or a name that ends like one ("wa.me/40722", "example.ro").
            Pattern.compile("https?:|\\bwww\\."),
            Pattern.compile("(?<![\\p{L}\\d])[\\p{L}\\d-]+(?:\\.[\\p{L}\\d-]+)*"
                    + "\\.(?:ro|com|net|org|eu|md|me|app|io|link|page|site|online|shop|info|biz|gl|gd|ly|gg|tv|be)"
                    + "(?![\\p{L}\\d])"),
            // A Romanian phone number, with or without the country's prefix or the first 0, or one from elsewhere.
            Pattern.compile(
                    "(?<!\\d)(?:(?:\\+|00)" + GAP + "4" + GAP + ")?0" + GAP + "[237](?:" + GAP + "\\d){8}(?!\\d)"),
            Pattern.compile("(?<!\\d)7\\d{2}[\\s.-]?\\d{3}[\\s.-]?\\d{3}(?!\\d)"),
            Pattern.compile("(?:\\+|(?<!\\d)00)(?:" + GAP + "\\d){8,15}"),
            Pattern.compile("\\d{9,}"));

    private ContactDetails() {}

    /** Refuses a name other people see when it has contact details. {@code field} is where the API says so. */
    public static void refuseInName(String field, String name) {
        if (in(name)) {
            throw refused(field);
        }
    }

    private static ApiException refused(String field) {
        return ProblemHandler.fieldProblem(field, "Leave out phone numbers, email addresses and links.");
    }

    /** Whether the text looks like it has a phone number, an email address or a link. */
    public static boolean in(String typed) {
        // Other ways to write the same letters and digits count as them, and invisible characters do not hide them.
        String text = Normalizer.normalize(typed, Normalizer.Form.NFKC)
                .replaceAll("\\p{Cf}", "")
                .toLowerCase(java.util.Locale.ROOT);
        String withoutTimes = DAYS_AND_TIMES.matcher(text).replaceAll(" | ");
        return CONTACT_DETAILS.stream().anyMatch(p -> p.matcher(withoutTimes).find());
    }
}
