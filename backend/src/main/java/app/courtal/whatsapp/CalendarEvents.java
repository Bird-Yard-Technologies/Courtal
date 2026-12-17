package app.courtal.whatsapp;

import app.courtal.whatsapp.VenueCalendar.Booking;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * The venue calendar's booking events (decision D30): when the venue confirms, declines, cancels or moves a WhatsApp
 * booking, the player hears it on WhatsApp. Each event id is handled once.
 *
 * <p>Meta lets the bot write freely only within 24 hours of the player's last message; later than that, the message
 * is refused by Meta and only logged, until an approved template is added.
 */
@Component
class CalendarEvents {

    private final JdbcTemplate jdbc;
    private final VenueCalendar calendar;
    private final WhatsAppChats chats;
    private final WhatsAppSender sender;

    CalendarEvents(JdbcTemplate jdbc, VenueCalendar calendar, WhatsAppChats chats, WhatsAppSender sender) {
        this.jdbc = jdbc;
        this.calendar = calendar;
        this.chats = chats;
        this.sender = sender;
    }

    void accept(JsonNode event) {
        String id = event.path("id").asString("");
        if (id.isEmpty() || event.path("booking").isMissingNode()) {
            return;
        }
        boolean first = jdbc.update(
                        "INSERT INTO whatsapp_seen_messages (message_id) VALUES (?) ON CONFLICT DO NOTHING",
                        "calendar-event:" + id)
                == 1;
        if (!first) {
            return;
        }
        Booking b = booking(event.path("booking"));
        JsonNode before = event.path("previous");
        tell(
                event.path("type").asString(""),
                b,
                before.isObject() ? before.path("court").path("name").asString("") : null,
                before.isObject() ? Instant.parse(before.path("startsAt").asString()) : null,
                before.isObject() ? Instant.parse(before.path("endsAt").asString()) : null);
    }

    /**
     * Tells the player of a WhatsApp booking what the venue did: {@code booking_confirmed}, {@code booking_declined},
     * {@code booking_cancelled} or {@code booking_moved}, with where and when it was before for a move.
     */
    void tell(String type, Booking b, String previousCourt, Instant previousStartsAt, Instant previousEndsAt) {
        String phone = b.customerPhone() == null ? "" : b.customerPhone().replaceAll("\\D", "");
        if (phone.isEmpty()) {
            return;
        }
        String language = chats.languageOf(phone);
        Chat chat = new Chat(phone, language != null ? language : phone.startsWith("40") ? "ro" : "en", false);
        String venue =
                calendar.venue(b.venueId()).map(VenueCalendar.Venue::name).orElse("");
        String who = venue.isEmpty() ? Texts.t(chat, "The venue", "Baza") : venue;
        String when = Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt());
        String text = switch (type) {
            case "booking_confirmed" ->
                Texts.t(
                        chat,
                        who + " confirmed your booking: " + when + ".",
                        who + " a confirmat rezervarea: " + when + ".");
            case "booking_declined" ->
                Texts.t(
                        chat,
                        who + " can't take your booking for " + when + ". Write book to pick another time.",
                        who + " nu poate primi rezervarea pentru " + when
                                + ". Scrie „rezervare” ca să alegi altă oră.");
            case "booking_cancelled" ->
                Texts.t(
                        chat,
                        who + " cancelled your booking for " + when + ".",
                        who + " a anulat rezervarea pentru " + when + ".");
            case "booking_moved" -> {
                String was = previousStartsAt == null
                        ? null
                        : Texts.when(chat, previousCourt, previousStartsAt, previousEndsAt);
                yield Texts.t(
                        chat,
                        who + " moved your booking to " + when + (was == null ? "." : ". It was " + was + "."),
                        who + " a mutat rezervarea: acum " + when + (was == null ? "." : ". Înainte era " + was + "."));
            }
            default -> null;
        };
        if (text != null) {
            sender.text(phone, text);
        }
    }

    /** A booking in the event's JSON, as the bot reads it. */
    private static Booking booking(JsonNode b) {
        return new Booking(
                UUID.fromString(b.path("id").asString()),
                UUID.fromString(b.path("venueId").asString()),
                b.path("court").path("name").asString(""),
                b.path("sportId").asString(""),
                Instant.parse(b.path("startsAt").asString()),
                Instant.parse(b.path("endsAt").asString()),
                b.path("status").asString(""),
                b.path("customer").path("name").asString(""),
                b.path("customer").path("phone").asString(""));
    }
}
