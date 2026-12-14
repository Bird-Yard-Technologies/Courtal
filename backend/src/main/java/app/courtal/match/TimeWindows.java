package app.courtal.match;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The start hours each time window of Find a match covers, from the seed's {@code WINDOW_HOURS}: 19 means a game
 * starting between 19:00 and 19:59. Read once from the same {@code seed.json} the reference data is loaded from.
 */
@Component
class TimeWindows {

    private final Map<String, Set<Integer>> hours;

    TimeWindows(JsonMapper json, @Value("${courtal.reference-data.seed}") Resource seed) {
        Map<String, Set<Integer>> read = new HashMap<>();
        try (InputStream in = seed.getInputStream()) {
            JsonNode windows = json.readTree(in).get("WINDOW_HOURS");
            if (windows == null || !windows.isObject() || windows.isEmpty()) {
                throw new IllegalStateException("The seed has no WINDOW_HOURS in " + seed);
            }
            for (Map.Entry<String, JsonNode> window : windows.properties()) {
                Set<Integer> covered = new LinkedHashSet<>();
                window.getValue().forEach(hour -> covered.add(hour.asInt()));
                read.put(window.getKey(), Set.copyOf(covered));
            }
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read the time windows from " + seed, e);
        }
        this.hours = Map.copyOf(read);
    }

    /** Window id to the start hours it covers. */
    Map<String, Set<Integer>> hours() {
        return hours;
    }

    boolean exists(String windowId) {
        return hours.containsKey(windowId);
    }
}
