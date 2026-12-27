package app.courtal.whatsapp;

import app.courtal.whatsapp.VenueCalendar.Booking;
import app.courtal.whatsapp.WhatsAppSender.Choice;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * What the venue did to a WhatsApp booking, told to the player (decision D30, COURTAL-244): the calendar hands its events
 * over inside the app ({@link BotCalendarEvents}), each once.
 *
 * <p>Meta lets the bot write freely only within 24 hours of the player's last message; later than that, the message
 * is refused by Meta and only logged, until an approved template is added.
 */
@Component
class CalendarEvents {

    private final VenueCalendar calendar;
    private final WhatsAppChats chats;
    private final WhatsAppSender sender;

    CalendarEvents(VenueCalendar calendar, WhatsAppChats chats, WhatsAppSender sender) {
        this.calendar = calendar;
        this.chats = chats;
        this.sender = sender;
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
        VenueCalendar.Venue place = calendar.venue(b.venueId()).orElse(null);
        String venue = place == null ? "" : place.name();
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
        if (text == null) {
            return;
        }
        if (place != null && place.phone() != null) {
            text += Texts.t(chat, " Questions? ", " Ai întrebări? ") + Texts.call(chat, place);
        }
        // The next step, one tap away: another booking there, or what the player has now.
        List<Choice> next = new ArrayList<>();
        if (type.equals("booking_moved") || type.equals("booking_confirmed")) {
            next.add(new Choice("c:" + b.id(), Texts.t(chat, "Cancel it", "Anulează")));
        } else if (place != null) {
            next.add(new Choice("v:" + place.id(), Texts.t(chat, "Pick another time", "Alege altă oră")));
        }
        next.add(new Choice("menu:mine", Texts.t(chat, "My bookings", "Rezervările mele")));
        sender.buttons(phone, text, next);
    }
}
