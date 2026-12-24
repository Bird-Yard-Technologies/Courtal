package app.courtal.game;

/**
 * How a spot came to be: the organiser, added by them, from the invite link, asked for from the public list, or a
 * member's sign-up for a game of their group.
 */
public enum MembershipSource {
    organiser,
    added_by_organiser,
    invite_link,
    public_list,
    group_sign_up
}
