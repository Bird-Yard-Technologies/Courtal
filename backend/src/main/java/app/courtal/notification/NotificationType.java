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
    next_occurrence
}
