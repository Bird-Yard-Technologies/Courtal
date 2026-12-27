package app.courtal.whatsapp;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Where a player's chat with the bot is up to. Changed by {@link Bot}, kept by {@link WhatsAppChats}. */
final class Chat {

    enum Step {
        VENUE,
        SPORT,
        DAY,
        LENGTH,
        TIME,
        NAME,
        CONFIRM,
        DONE
    }

    final String phone;
    String language;
    String name;
    Step step = Step.VENUE;
    UUID venueId;
    String sportId;
    LocalDate day;
    Integer lengthMinutes;
    Instant startsAt;
    int page;
    UUID bookingKey;

    /** A booking the player was asked to confirm cancelling, until they answer. */
    UUID pendingCancel;

    /** Messages in a row that were not about Courtal, and until when the model is left out after too many. */
    int offTopic;

    Instant pausedUntil;

    final boolean isNew;

    /** The last messages, for the language model (decision D34); at most {@link #HISTORY} turns of 500 characters. */
    final List<LanguageModel.Turn> history = new ArrayList<>();

    static final int HISTORY = 12;

    Chat(String phone, String language, boolean isNew) {
        this.phone = phone;
        this.language = language;
        this.isNew = isNew;
    }

    /** Adds a message to the history, dropping the oldest past {@link #HISTORY}. */
    void remember(boolean fromPlayer, String text) {
        if (text == null || text.isBlank()) {
            return;
        }
        String t = text.length() > 500 ? text.substring(0, 500) : text;
        history.add(new LanguageModel.Turn(fromPlayer, t));
        while (history.size() > HISTORY) {
            history.removeFirst();
        }
    }

    /** Takes the player's last message out of what the model reads next, so it cannot steer the chat later. */
    void forgetLastFromPlayer() {
        for (int i = history.size() - 1; i >= 0; i--) {
            if (history.get(i).fromPlayer()) {
                history.set(i, new LanguageModel.Turn(true, "(not about Courtal)"));
                return;
            }
        }
    }

    boolean romanian() {
        return "ro".equals(language);
    }

    /** Starts a new booking, keeping the language, the name and, if asked, the venue. */
    void restart(boolean keepVenue) {
        if (!keepVenue) {
            venueId = null;
        }
        sportId = null;
        day = null;
        lengthMinutes = null;
        startsAt = null;
        page = 0;
        bookingKey = null;
        step = venueId == null ? Step.VENUE : Step.SPORT;
    }
}
