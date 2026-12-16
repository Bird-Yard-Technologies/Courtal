package app.courtal.group;

import app.courtal.game.GameService;
import java.time.Instant;

/**
 * The three times of sign-up for one game of a group (P12-S4), in order: sign-up opens, it closes and the list is
 * decided, then cancelling becomes late. Each is days before the game's day at a local time in Cluj, so it stays at the
 * same local time across clock changes. Sign-up never opens before the game exists: a game created after a time takes
 * that step at once.
 */
public record SignUpTimes(Instant opensAt, Instant closesAt, Instant lateAfter) {

    /** The times of a game that starts at {@code startsAt} and exists from {@code createdAt}. */
    static SignUpTimes of(SignUpRules.Settings settings, Instant startsAt, Instant createdAt) {
        Instant opens = at(settings.opensAt(), startsAt);
        Instant closes = at(settings.closesAt(), startsAt);
        Instant late = at(settings.lateAfter(), startsAt);
        if (createdAt != null && opens.isBefore(createdAt)) {
            opens = createdAt.isAfter(closes) ? closes : createdAt;
        }
        return new SignUpTimes(opens, closes, late);
    }

    /** {@code time.daysBefore} days before the game's day in Cluj, at {@code time.time} local time. */
    static Instant at(SignUpRules.Time time, Instant startsAt) {
        return startsAt.atZone(GameService.CLUJ)
                .toLocalDate()
                .minusDays(time.daysBefore())
                .atTime(time.time())
                .atZone(GameService.CLUJ)
                .toInstant();
    }
}
