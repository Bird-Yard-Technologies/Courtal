package app.courtal.whatsapp;

import app.courtal.management.PlayersToCall;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * Takes Meta's webhook bodies: skips messages already seen and hands the rest to the bot, in the background so Meta gets
 * its answer at once. Message ids are forgotten after a week.
 */
@Component
class Inbox {

    private static final Logger log = LoggerFactory.getLogger(Inbox.class);
    private static final Duration REMEMBER = Duration.ofDays(7);

    private final JdbcTemplate jdbc;
    private final MessageHandler handler;
    private final WhatsAppSettings settings;
    private final PlayersToCall toCall;
    private final Clock clock;
    private final ExecutorService background = Executors.newVirtualThreadPerTaskExecutor();

    Inbox(JdbcTemplate jdbc, MessageHandler handler, WhatsAppSettings settings, PlayersToCall toCall, Clock clock) {
        this.toCall = toCall;
        this.jdbc = jdbc;
        this.handler = handler;
        this.settings = settings;
        this.clock = clock;
    }

    void accept(JsonNode body) {
        WebhookBody.notDelivered(body).forEach(toCall::notDelivered);
        List<IncomingMessage> messages = WebhookBody.messages(body);
        for (IncomingMessage m : messages) {
            if (!firstTime(m.id())) {
                continue;
            }
            if (settings.inBackground()) {
                background.submit(() -> handle(m));
            } else {
                handle(m);
            }
        }
    }

    private boolean firstTime(String messageId) {
        return jdbc.update(
                        "INSERT INTO whatsapp_seen_messages (message_id) VALUES (?) ON CONFLICT DO NOTHING", messageId)
                == 1;
    }

    private void handle(IncomingMessage m) {
        try {
            handler.handle(m);
        } catch (RuntimeException e) {
            // The message id, never the number or the text.
            log.error("WhatsApp message {} could not be handled", m.id(), e);
        }
    }

    @Scheduled(fixedDelayString = "${courtal.whatsapp.forget-every:1h}")
    void forgetOldIds() {
        jdbc.update(
                "DELETE FROM whatsapp_seen_messages WHERE seen_at < ?",
                java.sql.Timestamp.from(clock.instant().minus(REMEMBER)));
    }
}
