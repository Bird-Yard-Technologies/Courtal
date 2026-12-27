package app.courtal.whatsapp;

import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Finds the venue somebody means when the name is not quite right (COURTAL-340): only a part of it, a typing mistake, or
 * written as it sounded ("en joy", "engioi" for "Enjoy").
 */
final class VenueNames {

    record Name(UUID id, String name) {}

    /** Words that many venues have in their name, so they say little about which one is meant. */
    private static final Set<String> COMMON = Set.of(
            "club",
            "clubul",
            "tenis",
            "tenisul",
            "tennis",
            "padel",
            "fotbal",
            "football",
            "volei",
            "baschet",
            "teren",
            "terenul",
            "terenuri",
            "terenurile",
            "baza",
            "sportiv",
            "sportiva",
            "sport",
            "sports",
            "sala",
            "arena",
            "de",
            "la",
            "the",
            "at",
            "in",
            "din",
            "si",
            "and",
            "cel",
            "cluj",
            "napoca",
            "cea",
            "ala",
            "aia");

    /** Below this, two names have too little in common. */
    private static final double LIKE = 0.65;

    private static final int MOST = 5;

    private VenueNames() {}

    /** The ones that come closest, the closest first: more than one only when they are about as close. */
    static List<Name> closest(String said, List<Name> all) {
        List<String> words = words(said);
        // Only common words, such as "Arena Padel": then those of the names count too.
        boolean common = COMMON.containsAll(words);
        List<String> telling = common ? sounds(words) : telling(words);
        if (words.isEmpty()) {
            return List.of();
        }
        Map<Name, Double> scores = new HashMap<>();
        all.forEach(n -> scores.put(n, alike(telling, common ? sounds(words(n.name())) : telling(words(n.name())))));
        double best = scores.values().stream().mapToDouble(d -> d).max().orElse(0);
        if (best < LIKE) {
            return List.of();
        }
        return all.stream()
                .filter(n -> scores.get(n) >= Math.max(LIKE, best - 0.1))
                .sorted(Comparator.comparingDouble(n -> -scores.get(n)))
                .limit(MOST)
                .toList();
    }

    private static List<String> words(String name) {
        return Arrays.stream(Texts.fold(name).split("[^a-z0-9]+"))
                .filter(w -> !w.isEmpty())
                .toList();
    }

    /** The words that tell a name from others, as they sound; all of them when it has no such word. */
    private static List<String> telling(List<String> words) {
        List<String> own = words.stream().filter(w -> !COMMON.contains(w)).toList();
        return sounds(own.isEmpty() ? words : own);
    }

    private static List<String> sounds(List<String> words) {
        return words.stream().map(VenueNames::sound).toList();
    }

    private static double alike(List<String> said, List<String> name) {
        double together = alike(String.join("", said), String.join("", name));
        // A part of the name, or the name among other words.
        return Math.max(together, Math.max(covered(said, name), covered(name, said)));
    }

    /** How well each of these words is found among the others. */
    private static double covered(List<String> words, List<String> among) {
        return words.stream()
                .mapToDouble(
                        w -> among.stream().mapToDouble(a -> alike(w, a)).max().orElse(0))
                .average()
                .orElse(0);
    }

    private static double alike(String a, String b) {
        if (a.equals(b)) {
            return 1;
        }
        int longer = Math.max(a.length(), b.length());
        int shorter = Math.min(a.length(), b.length());
        if (shorter < 3 || Character.isDigit(a.charAt(0)) || Character.isDigit(b.charAt(0))) {
            return 0;
        }
        if (shorter >= 4 && (a.startsWith(b) || b.startsWith(a))) {
            return 0.9;
        }
        return 1 - (double) distance(a, b) / longer;
    }

    /** As it sounds, roughly, to somebody who writes Romanian or English. */
    private static String sound(String word) {
        return word.replace("ph", "f")
                .replace("th", "t")
                .replace("sh", "s")
                .replaceAll("ch|ck|k|q", "c")
                .replace("dj", "j")
                .replaceAll("g[ie](?=[aou])", "j")
                .replace("gh", "g")
                .replace('w', 'v')
                .replace('y', 'i')
                .replace('z', 's')
                .replace("x", "cs")
                .replaceAll("([a-z])\\1", "$1");
    }

    /** How many letters to add, remove or change to get from one to the other. */
    private static int distance(String a, String b) {
        int[] row = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) {
            row[j] = j;
        }
        for (int i = 1; i <= a.length(); i++) {
            int corner = row[0];
            row[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int change = corner + (a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1);
                corner = row[j];
                row[j] = Math.min(change, Math.min(row[j], row[j - 1]) + 1);
            }
        }
        return row[b.length()];
    }
}
