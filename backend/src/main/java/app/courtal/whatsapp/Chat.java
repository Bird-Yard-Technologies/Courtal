package app.courtal.whatsapp;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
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

    /** Without the plus, as WhatsApp writes it; {@code null} in the app. */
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

    /** The price in the summary just shown, until the player writes about something else; a typed yes answers it. */
    Integer toldRon;

    /** The court in the last summary shown. */
    String toldCourt;

    /** A booking the player was asked to confirm cancelling, until they answer. */
    UUID pendingCancel;

    /** When that booking started as the player was asked: a yes is only for that time (COURTAL-404). */
    Instant pendingCancelStart;

    /** Messages in a row that were not about Courtal, and until when the model is left out after too many. */
    int offTopic;

    Instant pausedUntil;

    /**
     * Something about a game the player was asked to confirm, until they answer (COURTAL-285).
     *
     * @param key what its buttons carry, so an old question's buttons do nothing
     */
    record Pending(UUID key, String tool, Map<String, Object> input, String question) {}

    Pending pending;

    /**
     * The venue's message or a reminder came after the bot's last question, so a typed yes may be about that one
     * (COURTAL-392). Until the player's next message is answered.
     */
    boolean interrupted;

    /**
     * The bot's last question when its rows can be typed too, until the player's next message (COURTAL-397).
     *
     * @param booking the booking being moved, or null
     * @param day the day chosen for it, once it is
     * @param rows each row as {@link Bot} compares words, with the choice a tap on it sends
     */
    record Listed(UUID booking, LocalDate day, Map<String, String> rows) {}

    Listed listed;

    /**
     * The booking last made, moved or written about by its venue, until a new one is started: "another time" right after
     * is about that one (COURTAL-414).
     */
    UUID spokenOf;

    /** What was being moved when this message came, with the hour once one was proposed; never stored. */
    Listed moving;

    Instant movingTo;

    /** Another question waited for a yes or a no when this message came; never stored. */
    boolean unanswered;

    /** The hour written together with the day, until the length is known: "mâine la 7 seara". */
    String wantedTime;

    /** The venues offered in the bot's last question, "v:" and the id, when this message came; never stored. */
    List<String> offered = List.of();

    final boolean isNew;

    /** The start the player asked for, when the next list of times should begin close to it; never stored. */
    Instant near;

    /** A greeting for the start of the next question, for a player who just opened a venue's link; never stored. */
    String hello = "";

    /** The last messages, for the language model (decision D34); at most {@link #HISTORY} turns of 500 characters. */
    final List<LanguageModel.Turn> history = new ArrayList<>();

    static final int HISTORY = 12;

    Chat(String phone, String language, boolean isNew) {
        this.phone = phone;
        this.language = language;
        this.isNew = isNew;
    }

    /**
     * A conversation of a signed-in player in the app, which has no number (COURTAL-302).
     *
     * @param name the player's name, for their bookings
     */
    static Chat ofAccount(String language, String name) {
        Chat chat = new Chat(null, language, false);
        chat.name = name;
        return chat;
    }

    /** The number as the calendar keeps it, or {@code null} in the app. */
    String e164() {
        return phone == null ? null : "+" + phone;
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

    /**
     * What a button or list row under a question is about, added to its id: the venue, sport, day, length, time and
     * booking the question was asked for. People tap buttons far up in the chat, so a tap must not depend on what the
     * chat has moved on to since (COURTAL-309).
     */
    String about(String choice) {
        return choice + "@"
                + java.util.stream.Stream.of(
                                venueId,
                                sportId,
                                day,
                                lengthMinutes,
                                startsAt == null ? null : startsAt.getEpochSecond(),
                                bookingKey)
                        .map(v -> v == null ? "" : v.toString())
                        .collect(java.util.stream.Collectors.joining("|"));
    }

    /** What {@link #about} wrote, or nothing for an id without it. */
    record About(
            UUID venueId, String sportId, LocalDate day, Integer lengthMinutes, Instant startsAt, UUID bookingKey) {

        static About of(String choice) {
            int mark = choice.indexOf('@');
            String[] p = mark < 0 ? new String[0] : choice.substring(mark + 1).split("\\|", -1);
            if (p.length != 6) {
                return new About(null, null, null, null, null, null);
            }
            return new About(
                    p[0].isEmpty() ? null : UUID.fromString(p[0]),
                    p[1].isEmpty() ? null : p[1],
                    p[2].isEmpty() ? null : LocalDate.parse(p[2]),
                    p[3].isEmpty() ? null : Integer.valueOf(p[3]),
                    p[4].isEmpty() ? null : Instant.ofEpochSecond(Long.parseLong(p[4])),
                    p[5].isEmpty() ? null : UUID.fromString(p[5]));
        }
    }

    /** Goes back to the question a button belongs to: a booking not made yet, for what that question was about. */
    void backTo(About about, Step next) {
        venueId = about.venueId();
        sportId = about.sportId();
        day = about.day();
        lengthMinutes = about.lengthMinutes();
        startsAt = null;
        page = 0;
        bookingKey = null;
        step = next;
    }

    /** A booking has been started and not made yet: more than the venue is chosen. */
    boolean bookingStarted() {
        return switch (step) {
            case DAY, LENGTH, TIME, NAME, CONFIRM -> true;
            default -> false;
        };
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
        toldRon = null;
        toldCourt = null;
        pendingCancel = null;
        pendingCancelStart = null;
        pending = null;
        listed = null;
        wantedTime = null;
        spokenOf = null;
        step = venueId == null ? Step.VENUE : Step.SPORT;
    }
}
