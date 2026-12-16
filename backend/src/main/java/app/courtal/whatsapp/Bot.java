package app.courtal.whatsapp;

import org.springframework.stereotype.Component;

/**
 * The bot's answers. For now every message gets a short note that booking is coming; the booking conversation comes in
 * COURTAL-224.
 */
@Component
class Bot implements MessageHandler {

    private final WhatsAppSender sender;

    Bot(WhatsAppSender sender) {
        this.sender = sender;
    }

    @Override
    public void handle(IncomingMessage message) {
        String text = "ro".equals(message.language())
                ? "Salut. În curând vei putea rezerva un teren aici."
                : "Hi. You'll soon be able to book a court here.";
        sender.text(message.from(), text);
    }
}
