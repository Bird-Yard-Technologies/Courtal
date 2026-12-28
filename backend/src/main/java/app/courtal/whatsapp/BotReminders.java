package app.courtal.whatsapp;

import app.courtal.management.BookingReminderMessages;
import app.courtal.management.CalendarStore.Booking;
import app.courtal.whatsapp.WhatsAppSender.Choice;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * The reminder of a booking on WhatsApp (COURTAL-280). Within 24 hours of the player's last message the bot writes freely;
 * later, Meta only takes a template it has approved ({@code infra/whatsapp-templates.md}), and without one there is no
 * reminder here.
 */
@Component
class BotReminders implements BookingReminderMessages {

    private final WhatsAppSettings settings;
    private final WhatsAppTemplates templates;
    private final WhatsAppChats chats;
    private final WhatsAppSender sender;
    private final Assistant assistant;

    BotReminders(
            WhatsAppSettings settings,
            WhatsAppTemplates templates,
            WhatsAppChats chats,
            WhatsAppSender sender,
            Assistant assistant) {
        this.settings = settings;
        this.templates = templates;
        this.chats = chats;
        this.sender = sender;
        this.assistant = assistant;
    }

    @Override
    public Outcome remind(String e164, Reminder r) {
        String phone = e164.replaceAll("\\D", "");
        if (!settings.on() || phone.isEmpty() || chats.remindersOff(phone)) {
            return Outcome.NOT_POSSIBLE;
        }
        String spoken = chats.languageOf(phone);
        String language =
                spoken != null ? spoken : r.language() != null ? r.language() : phone.startsWith("40") ? "ro" : "en";
        Chat chat = new Chat(phone, language, false);
        Booking b = r.booking();
        String venue = r.venue().name();
        String when = Texts.when(chat, b.courtName(), b.startsAt(), b.endsAt());

        boolean freely = chats.mayWriteFreely(phone);
        if (freely) {
            String text = Texts.t(chat, "Reminder: you have a booking at ", "Reamintire: ai o rezervare la ") + venue
                    + ". " + when + ".";
            if (r.canChange() && assistant.on()) {
                text += Texts.t(chat, " To move it, write me the new time.", " Ca să o muți, scrie-mi noua oră.");
            }
            List<Choice> choices = new ArrayList<>();
            if (r.canChange()) {
                choices.add(new Choice("c:" + b.id(), Texts.t(chat, "Cancel it", "Anulează")));
            }
            choices.add(new Choice("menu:mine", Texts.t(chat, "My bookings", "Rezervările mele")));
            choices.add(new Choice("roff", Texts.t(chat, "Stop reminders", "Fără reamintiri")));
            chats.interrupt(phone, text, b.id());
            if (sender.buttons(phone, text, choices)) {
                return Outcome.SENT;
            }
        }
        String template = templates.reminder();
        if (template.isEmpty()) {
            return freely ? Outcome.FAILED : Outcome.NOT_POSSIBLE;
        }
        chats.interrupt(phone, null, b.id());
        // Its buttons are fixed. A cancel that comes too late gets the venue's number as its answer.
        return sender.template(
                                phone,
                                template,
                                language,
                                List.of(venue, when),
                                List.of("c:" + b.id(), "menu:mine", "roff"))
                        != null
                ? Outcome.SENT
                : Outcome.FAILED;
    }
}
