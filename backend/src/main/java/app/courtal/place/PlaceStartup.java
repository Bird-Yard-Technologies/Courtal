package app.courtal.place;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/** Loads the places every time the backend starts, right after the reference data, whose cities they extend. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
class PlaceStartup implements ApplicationRunner {

    private final PlaceLoader loader;

    PlaceStartup(PlaceLoader loader) {
        this.loader = loader;
    }

    @Override
    public void run(ApplicationArguments args) {
        loader.load();
    }
}
