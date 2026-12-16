package app.courtal.whatsapp;

/** What the bot does with a message from a player. */
interface MessageHandler {

    void handle(IncomingMessage message);
}
