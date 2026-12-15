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
    /** The evening before a game and 2 hours before it (COURTAL-175, {@link GameReminders}). */
    game_reminder,
    /** To confirm a spot in a repeating game, or to its organiser how many have not (COURTAL-175). */
    confirm_reminder
}
