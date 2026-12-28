package app.courtal.whatsapp;

import app.courtal.management.CalendarEventHandler.Answer;
import app.courtal.management.CalendarEventHandler.Result;
import app.courtal.whatsapp.VenueCalendar.Booking;
import app.courtal.whatsapp.WhatsAppSender.Choice;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * What the venue did to a WhatsApp booking, told to the player (decision D30, COURTAL-244): the calendar hands its events
 * over inside the app ({@link BotCalendarEvents}), each once.
 *
 * <p>Meta lets the bot write freely only within 24 hours of the player's last message. Later than that it is an approved
 * template, and without one the staff see that the player was not told (COURTAL-281).
 */
@Component
class CalendarEvents {

    private final VenueCalendar calendar;
    private final WhatsAppChats chats;
    private final WhatsAppSender sender;
    private final WhatsAppTemplates templates;
    private final Clock clock;

    CalendarEvents(
            VenueCalendar calendar,
            WhatsAppChats chats,
            WhatsAppSender sender,
            WhatsAppTemplates templates,
            Clock clock) {
        this.clock = clock;
        this.templates = templates;
        this.calendar = calendar;
        this.chats = chats;
        this.sender = sender;
    }

    /**
     * Tells the player of a WhatsApp booking what the venue did: {@code booking_confirmed}, {@code booking_declined},
     * {@code booking_cancelled}, {@code booking_restored} or {@code booking_moved}, with where and when it was before for a move, and
     * its new price if the move changed it.
     */
    Answer tell(
            String type,
            Booking b,
            String previousCourt,
            Instant previousStartsAt,
            Instant previousEndsAt,
            Integer newPriceRon) {
        String phone = b.customerPhone() == null ? "" : b.customerPhone().replaceAll("\\D", "");
        if (phone.isEmpty()) {
            return new Answer(Result.NOT_POSSIBLE, null);
        }
        String language = chats.languageOf(phone);
        Chat chat = new Chat(phone, language != null ? language : phone.startsWith("40") ? "ro" : "en", false);
        VenueCalendar.Venue place = calendar.venueOf(b).orElse(null);
        String venue = place == null ? "" : place.name();
        String who = venue.isEmpty() ? Texts.t(chat, "The venue", "Baza") : venue;
        String when = Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt());
        String was =
                previousStartsAt == null ? null : Texts.when(chat, previousCourt, previousStartsAt, previousEndsAt);
        if (!chats.mayWriteFreely(phone)) {
            // The approved words have no place for a price of its own: it goes with the new time.
            String at = newPriceRon == null ? when : when + ", " + Texts.lei(chat, newPriceRon);
            return template(type, b, chat, who, at, was);
        }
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
            case "booking_restored" ->
                Texts.t(
                        chat,
                        "Your booking at " + who + " is back: " + when + ".",
                        "Rezervarea ta la " + who + " e din nou valabilă: " + when + ".");
            case "booking_moved" ->
                Texts.t(
                        chat,
                        who + " moved your booking to " + when + (was == null ? "." : ". It was " + was + "."),
                        who + " a mutat rezervarea: acum " + when + (was == null ? "." : ". Înainte era " + was + "."));
            default -> null;
        };
        if (text == null) {
            return new Answer(Result.NOT_POSSIBLE, null);
        }
        if (newPriceRon != null) {
            text += Texts.t(
                    chat,
                    " The price is now " + Texts.lei(chat, newPriceRon) + ".",
                    " Prețul e acum " + Texts.lei(chat, newPriceRon) + ".");
        }
        boolean stays = !type.equals("booking_cancelled") && !type.equals("booking_declined");
        boolean canCancel =
                place == null || Texts.cancelUntil(place, b.startsAt()).isAfter(clock.instant());
        if (stays && !canCancel) {
            text += Texts.t(
                            chat,
                            " It's too close to the start to cancel it here. ",
                            " E prea aproape de începere ca să o poți anula aici. ")
                    + Texts.call(chat, place);
        } else if (place != null && place.phone() != null) {
            text += Texts.t(chat, " Questions? ", " Ai întrebări? ") + Texts.call(chat, place);
        }
        // The next step, one tap away: another booking there, or what the player has now.
        List<Choice> next = new ArrayList<>();
        if (stays && canCancel) {
            next.add(new Choice("c:" + b.id(), Texts.t(chat, "Cancel it", "Anulează")));
        } else if (!stays && calendar.venue(b.venueId()).isPresent()) {
            next.add(new Choice("v:" + b.venueId(), Texts.t(chat, "Pick another time", "Alege altă oră")));
        }
        next.add(new Choice("menu:mine", Texts.t(chat, "My bookings", "Rezervările mele")));
        chats.interrupt(phone, text, b.id());
        return answer(sender.sendButtons(phone, text, next));
    }

    private Answer template(String type, Booking b, Chat chat, String who, String when, String was) {
        boolean moved = type.equals("booking_moved");
        String name = moved ? templates.moved() : type.equals("booking_cancelled") ? templates.cancelled() : "";
        if (name.isEmpty() || moved && was == null) {
            return new Answer(Result.NOT_POSSIBLE, null);
        }
        chats.interrupt(chat.phone, null, b.id());
        return answer(sender.template(
                chat.phone,
                name,
                chat.language,
                moved ? List.of(who, when, was) : List.of(who, when),
                List.of(moved ? "c:" + b.id() : "v:" + b.venueId(), "menu:mine")));
    }

    private static Answer answer(String messageId) {
        return messageId == null
                ? new Answer(Result.FAILED, null)
                : new Answer(Result.TOLD, messageId.isEmpty() ? null : messageId);
    }
}
