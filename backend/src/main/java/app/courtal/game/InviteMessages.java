package app.courtal.game;

import java.io.IOException;
import java.io.InputStream;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The ready-made invite message, in Romanian or English, built from {@code INVITE_TEMPLATES} in the build kit's seed
 * (spec section 4.7), never from hard-coded text, so the website and the apps produce the same words.
 */
@Component
public class InviteMessages {

    /** Everything a message needs, independent of the database. */
    public record Input(
            String sportId,
            String formatId,
            boolean positionsEnabled,
            String levelId,
            String venueName,
            boolean later,
            String when, // "today", "tomorrow" or a weekday id ("sat"); fixed games only
            String repeat, // "once", "weekly", "biweekly"
            String time, // "19:00"; fixed games only
            List<String> dayIds, // weekday ids; "Find one later" only
            List<String> windowIds, // time window ids; "Find one later" only
            Map<String, Integer> filled, // accepted spots per position id ("" when positions are off)
            String link) {}

    private final JsonNode seed;

    InviteMessages(JsonMapper json, @Value("${courtal.reference-data.seed}") Resource seedFile) {
        try (InputStream in = seedFile.getInputStream()) {
            this.seed = json.readTree(in);
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read the invite templates", e);
        }
    }

    public String render(Input in, String lang) {
        JsonNode t = seed.get("INVITE_TEMPLATES").get(lang);
        JsonNode format = format(in.sportId(), in.formatId());
        String name = format.get(lang.equals("ro") ? "r" : "t").asString();
        JsonNode level = level(in.levelId());
        String need = need(t, format, in, lang);
        String link = in.link().replaceFirst("^https?://", "");
        if (in.later()) {
            List<String> days = in.dayIds().stream()
                    .map(d -> weekday(d).get(lang.equals("ro") ? "ro" : "en").asString())
                    .toList();
            List<String> windows = in.windowIds().stream()
                    .map(w -> window(w).get(lang.equals("ro") ? "ro" : "ph").asString())
                    .toList();
            String lvl = lang.equals("ro")
                    ? level.get("ro").asString()
                    : level.get("en").asString();
            return t.get("later")
                    .asString()
                    .replace("{format}", name)
                    .replace("{days}", join(days, t.get("and").asString()))
                    .replace("{windows}", join(windows, t.get("or").asString()))
                    .replace("{level}", lvl)
                    .replace("{Level}", lvl)
                    .replace("{need}", need)
                    .replace("{link}", link);
        }
        String when;
        if (!"once".equals(in.repeat())) {
            when = t.get("when").get(in.repeat()).asString();
        } else if (in.when().equals("today") || in.when().equals("tomorrow")) {
            when = t.get("when").get(in.when()).asString();
        } else {
            when = t.get("when").get("day").asString();
        }
        if (when.contains("{weekday}")) {
            when = when.replace(
                    "{weekday}",
                    weekday(in.when()).get(lang.equals("ro") ? "ro" : "en").asString());
        }
        String lvl = lang.equals("ro")
                ? level.get("ro").asString()
                : level.get("en").asString().toLowerCase(Locale.ROOT);
        return t.get("fixed")
                .asString()
                .replace("{format}", name)
                .replace("{when}", when)
                .replace("{time}", in.time())
                .replace("{venue}", in.venueName())
                .replace("{level}", lvl)
                .replace("{need}", need)
                .replace("{link}", link);
    }

    /** "today", "tomorrow" or the weekday id of a day, seen from today. */
    public static String whenOf(LocalDate day, LocalDate today) {
        if (day.equals(today)) {
            return "today";
        }
        if (day.equals(today.plusDays(1))) {
            return "tomorrow";
        }
        return weekdayId(day.getDayOfWeek());
    }

    public static String weekdayId(DayOfWeek d) {
        return d.name().substring(0, 3).toLowerCase(Locale.ROOT);
    }

    /** "Lipsesc 1 portar, 3 fundași ..." with named positions; otherwise how many spots are left; or "Complet". */
    private String need(JsonNode t, JsonNode format, Input in, String lang) {
        JsonNode positions = seed.get("POSITIONS");
        JsonNode rows = format.get("p");
        int total = 0;
        int open = 0;
        for (JsonNode row : rows) {
            total += row.get(1).asInt();
        }
        boolean generic = !in.positionsEnabled()
                || positions.get(rows.get(0).get(0).asString()).path("g").asInt(0) == 1;
        if (generic) {
            int filled =
                    in.filled().values().stream().mapToInt(Integer::intValue).sum();
            open = total - filled;
            if (open <= 0) {
                return t.get("need").get("full").asString();
            }
            return open == 1
                    ? t.get("need").get("one_spot").asString()
                    : t.get("need").get("spots").asString().replace("{n}", String.valueOf(open));
        }
        List<String> items = new java.util.ArrayList<>();
        for (JsonNode row : rows) {
            String id = row.get(0).asString();
            int left = row.get(1).asInt() - in.filled().getOrDefault(id, 0);
            if (left <= 0) {
                continue;
            }
            open += left;
            JsonNode p = positions.get(id);
            String item = t.get("position_item")
                    .get(left == 1 ? "one" : "many")
                    .asString()
                    .replace("{n}", String.valueOf(left))
                    .replace("{singular}", p.get(lang.equals("ro") ? "ro" : "s").asString())
                    .replace("{plural}", p.get(lang.equals("ro") ? "rp" : "pl").asString());
            items.add(item);
        }
        if (open == 0) {
            return t.get("need").get("full").asString();
        }
        return t.get("need")
                .get("positions")
                .asString()
                .replace("{list}", join(items, t.get("and").asString()));
    }

    /** "a", "a and b", "a, b and c". */
    static String join(List<String> items, String word) {
        if (items.size() == 1) {
            return items.getFirst();
        }
        return String.join(", ", items.subList(0, items.size() - 1)) + " " + word + " " + items.getLast();
    }

    private JsonNode format(String sportId, String formatId) {
        for (JsonNode sport : seed.get("SPORTS")) {
            if (sport.get("id").asString().equals(sportId)) {
                for (JsonNode f : sport.get("fm")) {
                    if (f.get("id").asString().equals(formatId)) {
                        return f;
                    }
                }
            }
        }
        throw new IllegalArgumentException("Unknown format " + sportId + "/" + formatId);
    }

    private JsonNode level(String id) {
        return byId("LEVELS", id);
    }

    private JsonNode weekday(String id) {
        return byId("WEEKDAYS", id);
    }

    private JsonNode window(String id) {
        return byId("TIME_WINDOWS", id);
    }

    private JsonNode byId(String key, String id) {
        for (JsonNode n : seed.get(key)) {
            if (n.get("id").asString().equals(id)) {
                return n;
            }
        }
        throw new IllegalArgumentException("Unknown " + key + " " + id);
    }
}
