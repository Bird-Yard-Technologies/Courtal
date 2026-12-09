package app.courtal.chat;

/** Refuses a STOMP frame; the client gets an ERROR frame whose {@code message} header is {@link #code()}. */
final class LiveChatDenied extends RuntimeException {

    LiveChatDenied(String code) {
        super(code, null, false, false);
    }

    String code() {
        return getMessage();
    }
}
