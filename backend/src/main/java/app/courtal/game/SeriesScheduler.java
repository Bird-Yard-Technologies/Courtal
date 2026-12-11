package app.courtal.game;

import java.time.Clock;
import java.time.LocalDate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Creates the next games of repeating series when they are due (D8: 3 days before). */
@Component
class SeriesScheduler {

    private static final Logger log = LoggerFactory.getLogger(SeriesScheduler.class);

    private final GameSeries series;
    private final Clock clock;

    SeriesScheduler(GameSeries series, Clock clock) {
        this.series = series;
        this.clock = clock;
    }

    @Scheduled(
            fixedDelayString = "${courtal.games.series-every:1h}",
            initialDelayString = "${courtal.games.series-every:1h}")
    public void run() {
        try {
            int created = series.createDue(LocalDate.now(clock.withZone(GameService.CLUJ)));
            if (created > 0) {
                log.info("Created {} games of repeating series", created);
            }
        } catch (RuntimeException e) {
            log.warn("Creating the next games of repeating series failed", e);
        }
    }
}
