package app.courtal.reference;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/** Loads the reference data every time the backend starts, before anything else runs. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class ReferenceDataStartup implements ApplicationRunner {

    private final ReferenceDataLoader loader;

    ReferenceDataStartup(ReferenceDataLoader loader) {
        this.loader = loader;
    }

    @Override
    public void run(ApplicationArguments args) {
        loader.load();
    }
}
