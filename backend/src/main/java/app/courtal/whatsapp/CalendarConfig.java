package app.courtal.whatsapp;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

/** Picks the venue calendar the bot books into: the real one in {@code remote} mode, otherwise the demo one. */
@Configuration(proxyBeanMethods = false)
class CalendarConfig {

    @Bean
    VenueCalendar venueCalendar(WhatsAppSettings settings, JsonMapper json, Clock clock) {
        if (settings.remoteCalendar()) {
            if (settings.calendarBaseUrl().isEmpty()
                    || settings.calendarApiKey().isEmpty()) {
                throw new IllegalStateException("CALENDAR_MODE=remote needs CALENDAR_BASE_URL and CALENDAR_API_KEY");
            }
            return new RemoteCalendar(settings.calendarBaseUrl(), settings.calendarApiKey(), json);
        }
        return new DemoCalendar(clock);
    }
}
