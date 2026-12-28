package app.courtal.management;

import java.util.Optional;

/**
 * Phone numbers as people type them, saved in the form the WhatsApp bot uses (COURTAL-234, COURTAL-236):
 * {@code 0700 000 124}, {@code +40 700 000 124} and {@code 0040700000124} are all {@code +40700000124}, and so are the
 * two common slips {@code 700 000 124} and {@code +40 0700 000 124} (COURTAL-330).
 */
public final class Phones {

    private Phones() {}

    /** The number in E.164, or empty when the text is not a phone number. */
    public static Optional<String> normalize(String typed) {
        if (typed == null) {
            return Optional.empty();
        }
        String t = typed.strip();
        if (!t.matches("[+0-9 ().\\-/]{6,24}")) {
            return Optional.empty();
        }
        String digits = t.replaceAll("[^0-9]", "");
        String e164;
        if (t.startsWith("+")) {
            e164 = "+" + digits;
        } else if (digits.startsWith("00")) {
            e164 = "+" + digits.substring(2);
        } else if (digits.startsWith("0")) {
            // A Romanian number written without the country code.
            e164 = "+40" + digits.substring(1);
        } else if (digits.matches("7[0-9]{8}")) {
            // A Romanian mobile number without its 0.
            e164 = "+40" + digits;
        } else {
            e164 = "+" + digits;
        }
        // The 0 is not said after the country code, but people write it.
        e164 = e164.replaceFirst("^\\+400([237][0-9]{8})$", "+40$1");
        // One digit missing or too many, as when it is typed in a hurry (COURTAL-413).
        if (e164.startsWith("+40") && !e164.matches("\\+40[2-9][0-9]{8}")) {
            return Optional.empty();
        }
        return e164.matches("\\+[1-9][0-9]{6,14}") ? Optional.of(e164) : Optional.empty();
    }
}
