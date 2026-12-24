package app.courtal.game;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every minute: opens sign-up and decides the lists of group games when their times come (COURTAL-156), reminds the
 * members who have not answered 3 hours before sign-up closes (COURTAL-190), and sends the next wave of replacements
 * that are due (COURTAL-158).
 */
@Component
class SignUpScheduler {

    private static final Logger log = LoggerFactory.getLogger(SignUpScheduler.class);

    private final SignUps signUps;
    private final Replacements replacements;

    SignUpScheduler(SignUps signUps, Replacements replacements) {
        this.signUps = signUps;
        this.replacements = replacements;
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
        try {
            int reminded = signUps.remindDue();
            if (reminded > 0) {
                log.info("Reminded the members of {} group games to answer", reminded);
            }
        } catch (RuntimeException e) {
            log.warn("Sending sign-up reminders failed", e);
        }
        try {
            int waves = replacements.advanceDue();
            if (waves > 0) {
                log.info("Sent the next wave of {} replacements", waves);
            }
        } catch (RuntimeException e) {
            log.warn("Sending the next waves of replacements failed", e);
        }
    }
}
