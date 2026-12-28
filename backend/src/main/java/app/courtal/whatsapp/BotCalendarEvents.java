package app.courtal.whatsapp;

import app.courtal.management.CalendarEventHandler;
import org.springframework.stereotype.Component;

/** The bot's side of the calendar's events (COURTAL-244): the player hears on WhatsApp what the venue did. */
@Component
class BotCalendarEvents implements CalendarEventHandler {

    private final CalendarEvents events;

    BotCalendarEvents(CalendarEvents events) {
        this.events = events;
    }

    @Override
    public Answer handle(CalendarEvent e) {
        return events.tell(
                e.type(),
                InAppCalendar.booking(e.booking()),
                e.previousCourtName(),
                e.previousStartsAt(),
                e.previousEndsAt(),
                e.newPriceRon());
    }
}
