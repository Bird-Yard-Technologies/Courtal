package app.courtal.common.text;

import java.text.Normalizer;
import java.util.Locale;

/**
 * Text compared without accents or capitals, the same way here and in the database (COURTAL-325): "Kovács", "Müller"
 * and "Mureșan" are found by "kovacs", "muller" and "muresan", and the other way round.
 */
public final class Accents {

    private Accents() {}

    /** The text without accents, in lower case. */
    public static String fold(String text) {
        return Normalizer.normalize(text.strip(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replace("ß", "ss");
    }

    /** {@link #fold} in PostgreSQL, for a column. */
    public static String sql(String column) {
        return "replace(lower(regexp_replace(normalize(coalesce(" + column
                + ", ''), NFD), '[\\u0300-\\u036f]', '', 'g')), 'ß', 'ss')";
    }

    /** What to give {@code LIKE} to find the text anywhere: a typed "%" or "_" is only itself. */
    public static String anywhere(String text) {
        return "%" + fold(text).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    }
}
