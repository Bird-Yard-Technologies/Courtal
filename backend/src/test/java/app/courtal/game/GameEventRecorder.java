package app.courtal.game;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/** Collects the game events the app publishes, from any thread, so tests can check them. */
@Component
class GameEventRecorder {

    private final List<Object> events = new CopyOnWriteArrayList<>();

    @EventListener
    void on(Object event) {
        if (event.getClass().getEnclosingClass() == GameEvents.class) {
            events.add(event);
        }
    }

    <T> List<T> of(Class<T> type) {
        return events.stream().filter(type::isInstance).map(type::cast).toList();
    }

    List<Object> all() {
        return List.copyOf(events);
    }

    void clear() {
        events.clear();
    }
}
