package app.courtal.notification;

/** What a notification is about; who receives each is listed in the contract's {@code NotificationType}. */
public enum NotificationType {
    join_request,
    request_accepted,
    request_declined,
    game_changed,
    game_cancelled,
    chat_message,
    match_found,
    payment_request,
    payment_reminder,
    next_occurrence,
    player_left,
    player_joined,
    removed_from_game,
    /** To someone the organiser put into a game, from "people you played with" (COURTAL-366). */
    added_to_game,
    /** The evening before a game and 2 hours before it (COURTAL-175, {@link GameReminders}). */
    game_reminder,
    /** To confirm a spot in a repeating game, or to its organiser how many have not (COURTAL-175). */
    confirm_reminder,
    /** To a group's organiser, when someone asks to join through the group's link. */
    group_join_request,
    /** To someone the organiser invited from "people you played with". */
    group_invitation,
    /** To the person whose request to join a group the organiser accepted. */
    group_request_accepted,
    /** To a group's members, when sign-up for one of its games opens (COURTAL-156). */
    sign_up_open,
    /** To every member who signed up, when the list is decided: in, or a reserve and their place. */
    sign_up_result,
    /** To everyone in the current wave of a replacement: a free spot is offered (COURTAL-158). */
    spot_offer,
    /** To the others offered a spot when someone took it, and to the organiser: filled, or nobody took it. */
    spot_filled,
    /** To a group game's organiser, when sign-up closed below the group's minimum (COURTAL-190). */
    not_enough_players,
    /** To a group's members who have not answered, 3 hours before sign-up closes (COURTAL-190). */
    sign_up_reminder,
    /** To the player, when the venue moved or cancelled a court they booked in the app (COURTAL-274). */
    court_booking_moved,
    court_booking_cancelled,
    /** A court they booked, 24 hours and 3 hours before (COURTAL-280). */
    court_booking_reminder,
    /** To a player who booked a court in the app, or moved it there (COURTAL-373). */
    court_booking_made,
    /** To a player who asked to be told when a taken hour can be booked again (COURTAL-399). */
    court_free
}
