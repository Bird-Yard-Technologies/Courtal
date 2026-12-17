package app.courtal.game;

/**
 * Where a person stands in a game. A game of a group adds sign-up (COURTAL-156): {@code signed_up} waits for the list,
 * {@code reserve} waits for a free spot, and {@code declined_week} is "Not this week", also after signing up.
 */
public enum MembershipStatus {
    requested,
    accepted,
    declined,
    removed,
    left,
    signed_up,
    reserve,
    declined_week;

    /** A member's sign-up for a game of a group that holds no spot. */
    public boolean isSignUp() {
        return this == signed_up || this == reserve || this == declined_week;
    }
}
