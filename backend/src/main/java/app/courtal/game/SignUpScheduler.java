package app.courtal.game;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Opens sign-up and decides the lists of group games when their times come (COURTAL-156), every minute. */
@Component
class SignUpScheduler {

    private static final Logger log = LoggerFactory.getLogger(SignUpScheduler.class);

    private final SignUps signUps;

    SignUpScheduler(SignUps signUps) {
        this.signUps = signUps;
    }

    @Scheduled(
            fixedDelayString = "${courtal.games.sign-up-every:1m}",
            initialDelayString = "${courtal.games.sign-up-every:1m}")
    public void run() {
        try {
            int moved = signUps.advanceDue();
            if (moved > 0) {
                log.info("Took the sign-up steps of {} group games", moved);
            }
        } catch (RuntimeException e) {
            log.warn("Taking the sign-up steps of group games failed", e);
        }
    }
}
